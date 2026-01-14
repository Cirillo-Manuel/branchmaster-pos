import { NextRequest, NextResponse } from 'next/server';
import { getPlatformConfig } from '@/lib/services/platform';
import { getSubscription } from '@/lib/services/subscription';
import { initiateLipanaSTKPush, decryptLipanaCredential } from '@/lib/services/lipana';
import { doc, setDoc, collection, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

/**
 * Lipana Subscription Payment API Endpoint
 * POST /api/lipana/subscription-payment
 * 
 * Initiates an M-Pesa STK push payment via Lipana API for subscription payments
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phoneNumber, companyId, amount } = body;

    if (!phoneNumber || !companyId) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: phoneNumber, companyId' },
        { status: 400 }
      );
    }

    // Get platform configuration (platform owner's Lipana credentials)
    const platformConfig = await getPlatformConfig();
    if (!platformConfig || !platformConfig.paymentMethods.lipana.enabled) {
      return NextResponse.json(
        { success: false, error: 'Lipana payment is not enabled on the platform' },
        { status: 400 }
      );
    }

    const lipanaConfig = platformConfig.paymentMethods.lipana;
    
    if (!lipanaConfig.apiKey) {
      return NextResponse.json(
        { success: false, error: 'Lipana API key is not configured. Please configure it in Platform Owner settings.' },
        { status: 400 }
      );
    }

    // Validate API key format
    const apiKey = decryptLipanaCredential(lipanaConfig.apiKey);
    if (!apiKey || !apiKey.startsWith('lip_sk_')) {
      return NextResponse.json(
        { success: false, error: 'Invalid Lipana API key configuration' },
        { status: 400 }
      );
    }

    // Get subscription to determine payment amount if not provided
    let paymentAmount = amount;
    if (!paymentAmount) {
      const subscription = await getSubscription(companyId);
      if (!subscription) {
        return NextResponse.json(
          { success: false, error: 'Subscription not found for this company' },
          { status: 404 }
        );
      }
      paymentAmount = subscription.billing.mrr;
    }

    // Validate amount (minimum 10 KES)
    if (paymentAmount < 10) {
      return NextResponse.json(
        { success: false, error: 'Minimum transaction amount is Ksh 10' },
        { status: 400 }
      );
    }

    // Create Lipana config object
    const lipanaPaymentConfig = {
      apiKey: lipanaConfig.apiKey,
      environment: lipanaConfig.environment || 'sandbox',
      isActive: true,
      webhookSecret: lipanaConfig.webhookSecret,
      webhookUrl: lipanaConfig.webhookUrl || `${process.env.NEXT_PUBLIC_APP_URL || 'https://branchmaster-pos.vercel.app'}/api/lipana/subscription-callback`,
    };

    // Initiate STK push
    const stkResponse = await initiateLipanaSTKPush(lipanaPaymentConfig, {
      phone: phoneNumber,
      amount: paymentAmount,
    });

    if (!stkResponse.success || !stkResponse.data) {
      return NextResponse.json(
        {
          success: false,
          error: stkResponse.message || 'Failed to initiate STK push',
          errorCode: stkResponse.error,
        },
        { status: 400 }
      );
    }

    // Save subscription payment record
    await setDoc(doc(collection(db, 'subscriptionPayments'), stkResponse.data.checkoutRequestID), {
      companyId,
      phoneNumber,
      amount: paymentAmount,
      checkoutRequestID: stkResponse.data.checkoutRequestID,
      transactionId: stkResponse.data.transactionId,
      status: 'pending',
      paymentMethod: 'lipana',
      createdAt: Timestamp.now(),
    });

    return NextResponse.json({
      success: true,
      message: stkResponse.message || 'STK push initiated successfully',
      transactionId: stkResponse.data.transactionId,
      checkoutRequestID: stkResponse.data.checkoutRequestID,
      status: stkResponse.data.status || 'pending',
    });
  } catch (error: any) {
    console.error('Error initiating Lipana subscription payment:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to initiate payment',
      },
      { status: 500 }
    );
  }
}

