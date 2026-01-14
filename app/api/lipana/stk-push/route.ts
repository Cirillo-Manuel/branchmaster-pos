import { NextRequest, NextResponse } from 'next/server';
import { getCompany } from '@/lib/services/companies';
import { initiateLipanaSTKPush, getLipanaConfigForBranch, decryptLipanaCredential } from '@/lib/services/lipana';

/**
 * Lipana STK Push API Endpoint
 * POST /api/lipana/stk-push
 * 
 * Initiates an M-Pesa STK push payment via Lipana API
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phone, amount, companyId, branchId } = body;

    if (!phone || !amount || !companyId) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: phone, amount, companyId' },
        { status: 400 }
      );
    }

    // Validate amount (minimum 10 KES)
    if (amount < 10) {
      return NextResponse.json(
        { success: false, error: 'Minimum transaction amount is Ksh 10' },
        { status: 400 }
      );
    }

    // Get company configuration
    const company = await getCompany(companyId);
    if (!company) {
      return NextResponse.json(
        { success: false, error: 'Company not found' },
        { status: 404 }
      );
    }

    // Get Lipana config for branch (currently company-wide only)
    const lipanaConfig = getLipanaConfigForBranch(company.settings.lipana, branchId);

    if (!lipanaConfig || !lipanaConfig.isActive) {
      return NextResponse.json(
        { success: false, error: 'Lipana M-Pesa Send Money is not enabled. Please enable it in Admin > Lipana settings.' },
        { status: 400 }
      );
    }

    // Validate configuration
    const apiKey = decryptLipanaCredential(lipanaConfig.apiKey);
    if (!apiKey || !apiKey.startsWith('lip_sk_')) {
      return NextResponse.json(
        { success: false, error: 'Invalid Lipana API key configuration' },
        { status: 400 }
      );
    }

    // Initiate STK push
    const stkResponse = await initiateLipanaSTKPush(lipanaConfig, {
      phone,
      amount,
    });

    if (!stkResponse.success) {
      return NextResponse.json(
        {
          success: false,
          error: stkResponse.message || 'Failed to initiate STK push',
          errorCode: stkResponse.error,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: stkResponse.message,
      transactionId: stkResponse.data?.transactionId,
      checkoutRequestID: stkResponse.data?.checkoutRequestID,
      status: stkResponse.data?.status || 'pending',
    });
  } catch (error: any) {
    console.error('Error initiating Lipana STK push:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to initiate STK push',
      },
      { status: 500 }
    );
  }
}

