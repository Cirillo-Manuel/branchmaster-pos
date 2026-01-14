import { NextRequest, NextResponse } from 'next/server';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

/**
 * Payment Status Polling API
 * GET /api/payments/status/{invoiceNo}
 * 
 * Returns the current payment status for a transaction by invoice number
 * Used by POS to poll for payment updates
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ invoiceNo: string }> }
) {
  try {
    const { invoiceNo } = await params;

    if (!invoiceNo) {
      return NextResponse.json(
        { success: false, error: 'Invoice number is required' },
        { status: 400 }
      );
    }

    // Find transaction by invoice number (transactionNumber or receiptNumber)
    const transactionsRef = collection(db, 'transactions');
    const q = query(
      transactionsRef,
      where('transactionNumber', '==', invoiceNo),
      orderBy('createdAt', 'desc'),
      limit(1)
    );

    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      // Try searching by receiptNumber as fallback
      const q2 = query(
        transactionsRef,
        where('receiptNumber', '==', invoiceNo),
        orderBy('createdAt', 'desc'),
        limit(1)
      );
      const snapshot2 = await getDocs(q2);
      
      if (snapshot2.empty) {
        return NextResponse.json(
          { success: false, error: 'Transaction not found' },
          { status: 404 }
        );
      }
      
      const transactionDoc = snapshot2.docs[0];
      const transaction = { id: transactionDoc.id, ...transactionDoc.data() } as any;
      
      return NextResponse.json({
        success: true,
        status: transaction.paymentDetails?.buniStatus || 'pending',
        receiptNumber: transaction.paymentDetails?.buniReceiptNumber || null,
        transactionDate: transaction.paymentDetails?.buniTransactionDate || null,
        phoneNumber: transaction.paymentDetails?.buniPhoneNumber || null,
        amount: transaction.total || null,
        checkoutRequestID: transaction.paymentDetails?.buniCheckoutRequestID || null,
        merchantRequestID: transaction.paymentDetails?.buniMerchantRequestID || null,
        error: transaction.paymentDetails?.buniError || null,
      });
    }

    const transactionDoc = snapshot.docs[0];
    const transaction = { id: transactionDoc.id, ...transactionDoc.data() } as any;

    return NextResponse.json({
      success: true,
      status: transaction.paymentDetails?.buniStatus || 'pending',
      receiptNumber: transaction.paymentDetails?.buniReceiptNumber || null,
      transactionDate: transaction.paymentDetails?.buniTransactionDate || null,
      phoneNumber: transaction.paymentDetails?.buniPhoneNumber || null,
      amount: transaction.total || null,
      checkoutRequestID: transaction.paymentDetails?.buniCheckoutRequestID || null,
      merchantRequestID: transaction.paymentDetails?.buniMerchantRequestID || null,
      error: transaction.paymentDetails?.buniError || null,
    });
  } catch (error: any) {
    console.error('Error fetching payment status:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to fetch payment status',
      },
      { status: 500 }
    );
  }
}

