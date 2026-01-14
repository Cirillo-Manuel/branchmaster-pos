import { NextRequest, NextResponse } from 'next/server';
import { collection, query, where, getDocs, updateDoc, doc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { processLipanaPaymentCallback, verifyLipanaWebhookSignature, decryptLipanaCredential, getLipanaConfigForBranch } from '@/lib/services/lipana';
import { getCompany } from '@/lib/services/companies';

/**
 * Lipana Payment Callback Handler
 * POST /api/lipana/callback
 * 
 * Receives payment status updates from Lipana via webhook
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
    console.log('Lipana Callback received:', {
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

    // Find transaction by checkoutRequestID or transactionId
    const transactionsRef = collection(db, 'transactions');
    let q = query(
      transactionsRef,
      where('paymentDetails.lipanaCheckoutRequestID', '==', paymentStatus.checkoutRequestID)
    );

    let snapshot = await getDocs(q);

    // If not found by checkoutRequestID, try transactionId
    if (snapshot.empty && paymentStatus.transactionId) {
      q = query(
        transactionsRef,
        where('paymentDetails.lipanaTransactionId', '==', paymentStatus.transactionId)
      );
      snapshot = await getDocs(q);
    }

    if (snapshot.empty) {
      console.error('Transaction not found for Lipana payment:', {
        checkoutRequestID: paymentStatus.checkoutRequestID,
        transactionId: paymentStatus.transactionId,
      });
      return NextResponse.json(
        { error: 'Transaction not found' },
        { status: 404 }
      );
    }

    const transactionDoc = snapshot.docs[0];
    const transactionId = transactionDoc.id;
    const transaction = transactionDoc.data() as any;

    // Verify webhook signature if webhook secret is configured
    if (signature && transaction.companyId) {
      const company = await getCompany(transaction.companyId);
      if (company?.settings.lipana?.webhookSecret) {
        const webhookSecret = decryptLipanaCredential(company.settings.lipana.webhookSecret);
        if (webhookSecret) {
          const isValid = verifyLipanaWebhookSignature(rawBody, signature, webhookSecret);
          if (!isValid) {
            console.warn('Invalid webhook signature for transaction:', transactionId);
            return NextResponse.json(
              { error: 'Invalid signature' },
              { status: 401 }
            );
          }
        }
      }
    }

    // Duplicate callback detection - check if already processed
    const currentStatus = transaction.paymentDetails?.lipanaStatus;
    if (currentStatus === 'completed' && paymentStatus.status === 'success') {
      console.warn(`Duplicate Lipana callback received for transaction ${transactionId}. Already completed.`);
      return NextResponse.json({
        received: true,
        message: 'Callback already processed',
      });
    }

    // Amount mismatch validation
    if (paymentStatus.amount && transaction.total && Math.abs(paymentStatus.amount - transaction.total) > 0.01) {
      console.warn(`Lipana Callback amount mismatch for transaction ${transactionId}. Expected: ${transaction.total}, Received: ${paymentStatus.amount}`);
      // Proceed with warning
    }

    // Update transaction based on payment status
    if (paymentStatus.status === 'success') {
      // Payment successful
      await updateDoc(doc(db, 'transactions', transactionId), {
        'paymentDetails.lipanaTransactionId': paymentStatus.transactionId,
        'paymentDetails.lipanaReceiptNumber': paymentStatus.receiptNumber,
        'paymentDetails.lipanaTransactionDate': paymentStatus.transactionDate,
        'paymentDetails.lipanaPhoneNumber': paymentStatus.phone,
        'paymentDetails.lipanaAmount': paymentStatus.amount,
        'paymentDetails.lipanaStatus': 'completed',
        'paymentDetails.lipanaCheckoutRequestID': paymentStatus.checkoutRequestID,
        updatedAt: Timestamp.now(),
      });
      console.log(`Lipana Payment completed for transaction ${transactionId}. Receipt: ${paymentStatus.receiptNumber}`);

      // Send SMS notification for payment received (non-blocking)
      setTimeout(async () => {
        try {
          const updatedTransactionDoc = await getDocs(query(
            collection(db, 'transactions'),
            where('__name__', '==', transactionId)
          ));
          if (!updatedTransactionDoc.empty) {
            const updatedTransaction = { id: updatedTransactionDoc.docs[0].id, ...updatedTransactionDoc.docs[0].data() } as any;
            const { sendPaymentReceivedSMS } = await import('@/lib/services/sms-notifications');
            await sendPaymentReceivedSMS(
              transaction.companyId,
              updatedTransaction,
              paymentStatus.amount || 0
            );
          }
        } catch (error) {
          // Silently handle SMS errors - payment processing should not be blocked
          console.error('SMS notification error (non-critical):', error);
        }
      }, 100);
    } else if (paymentStatus.status === 'failed') {
      // Payment failed
      await updateDoc(doc(db, 'transactions', transactionId), {
        'paymentDetails.lipanaStatus': 'failed',
        'paymentDetails.lipanaError': paymentStatus.error || 'Payment failed',
        'paymentDetails.lipanaCheckoutRequestID': paymentStatus.checkoutRequestID,
        'paymentDetails.lipanaTransactionId': paymentStatus.transactionId,
        updatedAt: Timestamp.now(),
      });
      console.warn(`Lipana Payment failed for transaction ${transactionId}. Reason: ${paymentStatus.error}`);
    } else {
      // Payment pending
      await updateDoc(doc(db, 'transactions', transactionId), {
        'paymentDetails.lipanaStatus': 'pending',
        'paymentDetails.lipanaCheckoutRequestID': paymentStatus.checkoutRequestID,
        'paymentDetails.lipanaTransactionId': paymentStatus.transactionId,
        updatedAt: Timestamp.now(),
      });
    }

    // Return success response to Lipana
    return NextResponse.json({
      received: true,
      message: 'Callback processed successfully',
    });
  } catch (error: any) {
    console.error('Error processing Lipana callback:', error);
    return NextResponse.json(
      {
        error: error.message || 'Error processing callback',
      },
      { status: 500 }
    );
  }
}

