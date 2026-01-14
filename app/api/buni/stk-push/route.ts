import { NextRequest, NextResponse } from 'next/server';
import { initiateBuniSTKPush } from '@/lib/services/buni';
import { BuniConfiguration } from '@/types';

/**
 * Server-side API route to initiate KCB Buni STK Push
 * This avoids CORS issues by making the API call from the server
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { config, phoneNumber, amount, accountReference, transactionDesc, callbackUrl } = body;

    if (!config) {
      return NextResponse.json(
        { success: false, errorCode: 'CONFIG_ERROR', errorMessage: 'Buni configuration is required' },
        { status: 400 }
      );
    }

    if (!phoneNumber || !amount) {
      return NextResponse.json(
        { success: false, errorCode: 'VALIDATION_ERROR', errorMessage: 'Phone number and amount are required' },
        { status: 400 }
      );
    }

    // Build callback URL - must be publicly accessible
    let finalCallbackUrl = callbackUrl || config.callbackUrl;
    
    // If no callback URL is provided, try to construct one from environment
    if (!finalCallbackUrl) {
      // Check for production URL first
      const productionUrl = process.env.NEXT_PUBLIC_APP_URL;
      // Fallback to Vercel URL if available
      const vercelUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null;
      const baseUrl = productionUrl || vercelUrl;
      
      if (baseUrl) {
        finalCallbackUrl = `${baseUrl}/api/buni/callback`;
      } else {
        // For local development, provide helpful error
        return NextResponse.json(
          { 
            success: false, 
            errorCode: 'CALLBACK_URL_ERROR', 
            errorMessage: 'Callback URL is required. Please configure it in Buni settings or use a publicly accessible URL (e.g., ngrok for local testing). Localhost URLs are not accessible from KCB servers.' 
          },
          { status: 400 }
        );
      }
    }

    // Validate callback URL format
    try {
      const url = new URL(finalCallbackUrl);
      // Must use HTTPS in production
      if (config.environment === 'production' && url.protocol !== 'https:') {
        return NextResponse.json(
          { 
            success: false, 
            errorCode: 'CALLBACK_URL_ERROR', 
            errorMessage: 'Production callback URL must use HTTPS. Please use a secure URL.' 
          },
          { status: 400 }
        );
      }
      // Validate callback URL is not localhost (unless it's a proper tunnel)
      if (url.hostname === 'localhost' && !url.hostname.includes('ngrok') && !url.hostname.includes('tunnel')) {
        return NextResponse.json(
          { 
            success: false, 
            errorCode: 'CALLBACK_URL_ERROR', 
            errorMessage: 'Callback URL cannot be localhost. Please use a publicly accessible URL. For local testing, use ngrok or similar tunneling service.' 
          },
          { status: 400 }
        );
      }
    } catch (error) {
      return NextResponse.json(
        { 
          success: false, 
          errorCode: 'CALLBACK_URL_ERROR', 
          errorMessage: 'Invalid callback URL format. Please provide a valid URL.' 
        },
        { status: 400 }
      );
    }

    // Initiate STK Push (this runs server-side, so no CORS issues)
    const result = await initiateBuniSTKPush(config, {
      phoneNumber,
      amount,
      accountReference: accountReference || config.accountReference || `POS-${Date.now()}`,
      transactionDesc: transactionDesc || config.transactionDesc || 'POS Payment',
      callbackUrl: finalCallbackUrl,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Error initiating Buni STK Push:', error);
    return NextResponse.json(
      {
        success: false,
        errorCode: 'STK_PUSH_FAILED',
        errorMessage: error.message || 'Failed to initiate STK Push',
      },
      { status: 500 }
    );
  }
}

