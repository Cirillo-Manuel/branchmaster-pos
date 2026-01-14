import { NextRequest, NextResponse } from 'next/server';
import { collection, doc, getDocs, query, where, updateDoc, Timestamp, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { processBuniPaymentCallback } from '@/lib/services/buni';

/**
 * KCB Buni Payment Callback Handler
 * Receives payment status updates from KCB
 */
export async function POST(request: NextRequest) {
  try {
    // TODO: Implement IP whitelisting when KCB provides IP ranges
    // const clientIP = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip');
    // const allowedIPs = process.env.KCB_BUNI_IP_WHITELIST?.split(',') || [];
    // if (allowedIPs.length > 0 && !allowedIPs.includes(clientIP)) {
    //   console.warn('Callback from unauthorized IP:', clientIP);
    //   return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    // }

    const body = await request.json();
    
    // Log callback received for monitoring
    console.log('BUNI Callback received:', {
      checkoutRequestID: body.Body?.stkCallback?.CheckoutRequestID,
      resultCode: body.Body?.stkCallback?.ResultCode,
      timestamp: new Date().toISOString(),
    });
    
    // Process the callback
    const paymentStatus = processBuniPaymentCallback(body);
    
    if (!paymentStatus) {
      console.error('Invalid callback data:', body);
      return NextResponse.json(
        { error: 'Invalid callback data' },
        { status: 400 }
      );
    }

    // Find transaction by checkout request ID
    // Store checkoutRequestID in paymentDetails when initiating STK push
    const transactionsRef = collection(db, 'transactions');
    const q = query(
      transactionsRef,
      where('paymentDetails.buniCheckoutRequestID', '==', paymentStatus.checkoutRequestID)
    );

    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      console.error('Transaction not found for checkout request:', paymentStatus.checkoutRequestID);
      return NextResponse.json(
        { error: 'Transaction not found' },
        { status: 404 }
      );
    }

    const transactionDoc = snapshot.docs[0];
    const transaction = { id: transactionDoc.id, ...transactionDoc.data() } as any;
    const transactionId = transactionDoc.id;

    // Duplicate callback detection - check if already processed
    const currentStatus = transaction.paymentDetails?.buniStatus;
    if (currentStatus === 'completed' && paymentStatus.resultCode === 0) {
      console.warn('Duplicate callback received for completed transaction:', paymentStatus.checkoutRequestID);
      // Return success to KCB but don't process again
      return NextResponse.json({
        ResultCode: 0,
        ResultDesc: 'Callback already processed',
      });
    }

    // Amount mismatch validation - compare callback amount with transaction amount
    if (paymentStatus.resultCode === 0 && paymentStatus.amount) {
      const transactionAmount = transaction.total || 0;
      const callbackAmount = paymentStatus.amount;
      if (Math.abs(transactionAmount - callbackAmount) > 0.01) {
        console.error('Amount mismatch detected:', {
          transactionId,
          transactionAmount,
          callbackAmount,
          difference: Math.abs(transactionAmount - callbackAmount),
        });
        // Log for audit but still process (amount might be rounded)
        // TODO: Flag for manual review in reconciliation report
      }
    }

    // Update transaction based on payment status
    if (paymentStatus.resultCode === 0) {
      // Payment successful
      await updateDoc(doc(db, 'transactions', transactionId), {
        'paymentDetails.buniReceiptNumber': paymentStatus.receiptNumber,
        'paymentDetails.buniTransactionDate': paymentStatus.transactionDate,
        'paymentDetails.buniPhoneNumber': paymentStatus.phoneNumber,
        'paymentDetails.buniAmount': paymentStatus.amount,
        'paymentDetails.buniStatus': 'completed',
        'paymentDetails.buniCheckoutRequestID': paymentStatus.checkoutRequestID,
        'paymentDetails.buniMerchantRequestID': paymentStatus.merchantRequestID,
        updatedAt: Timestamp.now(),
      });

      // Log successful payment for monitoring
      console.log('BUNI Payment completed:', {
        transactionId,
        checkoutRequestID: paymentStatus.checkoutRequestID,
        receiptNumber: paymentStatus.receiptNumber,
        amount: paymentStatus.amount,
        timestamp: new Date().toISOString(),
      });

      // Send SMS notification for payment received (non-blocking)
      setTimeout(async () => {
        try {
          const transactionDoc = await getDoc(doc(db, 'transactions', transactionId));
          if (transactionDoc.exists()) {
            const transaction = { id: transactionDoc.id, ...transactionDoc.data() } as any;
            const { sendPaymentReceivedSMS } = await import('@/lib/services/sms-notifications');
            await sendPaymentReceivedSMS(
              transaction.companyId,
              transaction,
              paymentStatus.amount || 0
            );
          }
        } catch (error) {
          // Silently handle SMS errors - payment processing should not be blocked
          console.error('SMS notification error (non-critical):', error);
        }
      }, 100);
    } else {
      // Payment failed
      await updateDoc(doc(db, 'transactions', transactionId), {
        'paymentDetails.buniStatus': 'failed',
        'paymentDetails.buniError': paymentStatus.resultDesc,
        'paymentDetails.buniCheckoutRequestID': paymentStatus.checkoutRequestID,
        'paymentDetails.buniMerchantRequestID': paymentStatus.merchantRequestID,
        updatedAt: Timestamp.now(),
      });

      // Log failed payment for monitoring
      console.error('BUNI Payment failed:', {
        transactionId,
        checkoutRequestID: paymentStatus.checkoutRequestID,
        error: paymentStatus.resultDesc,
        resultCode: paymentStatus.resultCode,
        timestamp: new Date().toISOString(),
      });
    }

    // Return success response to KCB
    return NextResponse.json({
      ResultCode: 0,
      ResultDesc: 'Callback processed successfully',
    });
  } catch (error: any) {
    console.error('Error processing Buni callback:', error);
    return NextResponse.json(
      { 
        ResultCode: 1,
        ResultDesc: error.message || 'Error processing callback' 
      },
      { status: 500 }
    );
  }
}

