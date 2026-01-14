import { NextRequest, NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, Timestamp, query, collection, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { processLipanaPaymentCallback, verifyLipanaWebhookSignature, decryptLipanaCredential } from '@/lib/services/lipana';
import { getPlatformConfig } from '@/lib/services/platform';
import { getSubscription, updateSubscriptionStatus } from '@/lib/services/subscription';
import { SubscriptionStatus } from '@/types';

/**
 * Lipana Subscription Payment Callback Handler
 * POST /api/lipana/subscription-callback
 * 
 * Receives payment status updates from Lipana via webhook for subscription payments
 */
export async function POST(request: NextRequest) {
  try {
    // Get raw body for signature verification
    const rawBody = await request.text();
    const signature = request.headers.get('x-lipana-signature');

    // Parse JSON body
    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON payload' },
        { status: 400 }
      );
    }

    // Log callback received for monitoring
    console.log('Lipana Subscription Callback received:', {
      event: body.event,
      transactionId: body.data?.transactionId,
      status: body.data?.status,
      timestamp: new Date().toISOString(),
    });

    const paymentStatus = processLipanaPaymentCallback(body);

    if (!paymentStatus) {
      console.error('Invalid callback data:', body);
      return NextResponse.json(
        { error: 'Invalid callback data' },
        { status: 400 }
      );
    }

    // Verify webhook signature if configured
    if (signature) {
      const platformConfig = await getPlatformConfig();
      if (platformConfig?.paymentMethods.lipana.webhookSecret) {
        const webhookSecret = decryptLipanaCredential(platformConfig.paymentMethods.lipana.webhookSecret);
        if (webhookSecret) {
          const isValid = verifyLipanaWebhookSignature(rawBody, signature, webhookSecret);
          if (!isValid) {
            console.warn('Invalid webhook signature for subscription payment');
            return NextResponse.json(
              { error: 'Invalid signature' },
              { status: 401 }
            );
          }
        }
      }
    }

    // Find subscription payment by checkoutRequestID or transactionId
    const subscriptionPaymentsRef = collection(db, 'subscriptionPayments');
    let q = query(
      subscriptionPaymentsRef,
      where('checkoutRequestID', '==', paymentStatus.checkoutRequestID)
    );

    let snapshot = await getDocs(q);

    // If not found by checkoutRequestID, try transactionId
    if (snapshot.empty && paymentStatus.transactionId) {
      q = query(
        subscriptionPaymentsRef,
        where('transactionId', '==', paymentStatus.transactionId)
      );
      snapshot = await getDocs(q);
    }

    if (snapshot.empty) {
      console.error('Subscription payment not found for Lipana payment:', {
        checkoutRequestID: paymentStatus.checkoutRequestID,
        transactionId: paymentStatus.transactionId,
      });
      return NextResponse.json(
        { error: 'Subscription payment not found' },
        { status: 404 }
      );
    }

    const paymentDoc = snapshot.docs[0];
    const paymentId = paymentDoc.id;
    const paymentData = paymentDoc.data() as any;
    const companyId = paymentData.companyId;

    // Duplicate callback detection
    const currentStatus = paymentData.status;
    if (currentStatus === 'completed' && paymentStatus.status === 'success') {
      console.warn(`Duplicate Lipana subscription callback received for payment ${paymentId}. Already completed.`);
      return NextResponse.json({
        received: true,
        message: 'Callback already processed',
      });
    }

    // Update payment record
    const updateData: any = {
      updatedAt: Timestamp.now(),
    };

    if (paymentStatus.status === 'success') {
      updateData.status = 'completed';
      updateData.receiptNumber = paymentStatus.receiptNumber;
      updateData.transactionDate = paymentStatus.transactionDate;
      updateData.amount = paymentStatus.amount || paymentData.amount;
    } else if (paymentStatus.status === 'failed') {
      updateData.status = 'failed';
      updateData.error = paymentStatus.error || 'Payment failed';
    } else {
      updateData.status = 'pending';
    }

    await updateDoc(doc(db, 'subscriptionPayments', paymentId), updateData);

    // If payment successful, update subscription status
    if (paymentStatus.status === 'success') {
      const subscription = await getSubscription(companyId);
      if (subscription) {
        const now = Timestamp.now();
        const periodEnd = new Timestamp(
          now.seconds + 30 * 24 * 60 * 60, // 30 days from now
          now.nanoseconds
        );

        // Update subscription to ACTIVE and extend period
        await updateSubscriptionStatus(companyId, {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          billing: {
            ...subscription.billing,
            nextBillingDate: periodEnd,
            lastPaymentDate: now,
            lastPaymentAmount: paymentStatus.amount || subscription.billing.mrr,
            paymentMethod: 'lipana',
          },
        });

        // Create billing history entry
        try {
          const { createBillingHistory } = await import('@/lib/services/billing');
          await createBillingHistory({
            companyId,
            invoiceNumber: `INV-${now.toMillis()}-${companyId.slice(0, 8)}`,
            amount: paymentStatus.amount || subscription.billing.mrr,
            currency: 'KES',
            plan: subscription.plan,
            periodStart: subscription.currentPeriodStart,
            periodEnd: periodEnd,
            paymentMethod: 'lipana',
            paymentStatus: 'completed',
            paymentDate: now,
            transactionId: paymentStatus.receiptNumber,
            notes: `Subscription payment via Lipana for ${subscription.plan} plan`,
          });
        } catch (error) {
          console.error('Error creating billing history:', error);
          // Don't fail the callback if billing history creation fails
        }

        console.log(`Lipana Subscription Payment completed for company ${companyId}. Receipt: ${paymentStatus.receiptNumber}`);
      }
    }

    // Return success response to Lipana
    return NextResponse.json({
      received: true,
      message: 'Callback processed successfully',
    });
  } catch (error: any) {
    console.error('Error processing Lipana subscription callback:', error);
    return NextResponse.json(
      {
        error: error.message || 'Error processing callback',
      },
      { status: 500 }
    );
  }
}

