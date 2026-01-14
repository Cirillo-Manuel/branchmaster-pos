import { NextRequest, NextResponse } from 'next/server';

/**
 * Server-side API route to send WhatsApp messages via UMSComms
 * This avoids CORS issues by making the API call from the server
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { config, options } = body;

    if (!config || !options) {
      return NextResponse.json(
        { success: false, errorCode: 'VALIDATION_ERROR', errorMessage: 'Config and options are required' },
        { status: 400 }
      );
    }

    if (!config.apiKey || !config.appId || !config.deviceId) {
      return NextResponse.json(
        { success: false, errorCode: 'VALIDATION_ERROR', errorMessage: 'API Key, App ID, and Device ID are required' },
        { status: 400 }
      );
    }

    if (!options.to || !options.message) {
      return NextResponse.json(
        { success: false, errorCode: 'VALIDATION_ERROR', errorMessage: 'Recipient and message are required' },
        { status: 400 }
      );
    }

    // Validate message length (WhatsApp limit is 4096 characters)
    if (options.message.length > 4096) {
      return NextResponse.json(
        { success: false, errorCode: 'VALIDATION_ERROR', errorMessage: 'Message exceeds WhatsApp limit of 4096 characters' },
        { status: 400 }
      );
    }

    // Format phone number - UMSComms expects international format (254712345678)
    const formatPhoneNumber = (phone: string): string => {
      let phoneNumber = phone.trim();
      phoneNumber = phoneNumber.replace(/[\s\-\(\)]/g, '');
      
      // Remove + if present
      if (phoneNumber.startsWith('+')) {
        phoneNumber = phoneNumber.substring(1);
      }
      
      // Handle Kenyan numbers
      if (phoneNumber.startsWith('0')) {
        return '254' + phoneNumber.substring(1);
      } else if (phoneNumber.startsWith('254')) {
        return phoneNumber;
      } else if (phoneNumber.length === 9) {
        return '254' + phoneNumber;
      }
      
      return phoneNumber;
    };

    const formattedPhone = formatPhoneNumber(options.to);
    
    // UMSComms WhatsApp API endpoint
    const baseUrl = config.apiUrl?.trim() || 'https://comms.umeskiasoftwares.com';
    const apiUrl = `${baseUrl}/api/v1/whatsapp/send`;
    
    // UMSComms WhatsApp API request body
    const requestBody = {
      api_key: config.apiKey,
      app_id: config.appId,
      device_id: config.deviceId,
      phone: formattedPhone,
      message: options.message,
    };

    console.log('[WhatsApp API] Calling UMSComms API:', apiUrl);
    console.log('[WhatsApp API] Request body:', { 
      ...requestBody, 
      api_key: '***' + (config.apiKey?.slice(-4) || ''), 
      app_id: requestBody.app_id,
      device_id: requestBody.device_id,
      phone: formattedPhone,
      message_length: options.message?.length || 0,
    });
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    console.log('[WhatsApp API] Response status:', response.status, response.statusText);

    // Get response text first to handle both JSON and text responses
    const responseText = await response.text();
    console.log('[WhatsApp API] Raw response body:', responseText);

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      let errorData: any = null;
      
      // Try to parse error response as JSON
      try {
        errorData = JSON.parse(responseText);
        console.error('[WhatsApp API] Error response data:', errorData);
        if (errorData.message) {
          errorMessage = errorData.message;
        } else if (errorData.error) {
          errorMessage = errorData.error;
        }
      } catch (e) {
        // If not JSON, use the text response
        console.error('[WhatsApp API] Error response (text):', responseText);
        if (responseText) {
          errorMessage = responseText;
        }
      }
      
      if (response.status === 401) {
        errorMessage = 'Invalid API Key or App ID. Please check your UMSComms credentials.';
      } else if (response.status === 403) {
        errorMessage = 'Access denied. Please check your API permissions.';
      } else if (response.status === 400) {
        errorMessage = errorData?.message || errorMessage || 'Invalid request. Please check phone number format and message content.';
      }
      
      console.error('[WhatsApp API] Final error message:', errorMessage);
      
      return NextResponse.json({
        success: false,
        errorCode: errorData?.error_code?.toString() || `HTTP_${response.status}`,
        errorMessage: errorMessage,
        rawResponse: responseText,
      });
    }

    // Parse JSON response
    let data: any;
    try {
      data = JSON.parse(responseText);
      console.log('[WhatsApp API] Parsed response data:', JSON.stringify(data, null, 2));
    } catch (e) {
      console.error('[WhatsApp API] Failed to parse JSON response:', e);
      return NextResponse.json({
        success: false,
        errorCode: 'INVALID_RESPONSE',
        errorMessage: 'UMSComms API returned invalid JSON response',
        rawResponse: responseText,
      });
    }
    
    // Handle UMSComms response format
    if (data.status === 'error') {
      console.error('[WhatsApp API] UMSComms returned error status:', data);
      return NextResponse.json({
        success: false,
        errorCode: data.error_code?.toString() || 'API_ERROR',
        errorMessage: data.message || 'WhatsApp message sending failed',
        rawResponse: responseText,
      });
    }

    if (data.status === 'complete' || data.status === 'success') {
      // Process response data
      const messageId = data.message_id || data.transaction_id || `whatsapp_${Date.now()}`;
      const cost = data.cost || 0;
      
      console.log('[WhatsApp API] Success - Message ID:', messageId, 'Cost:', cost);
      
      return NextResponse.json({
        success: true,
        messageId: messageId,
        transactionId: data.transaction_id || messageId,
        cost: cost,
        rawResponse: data,
      });
    }

    console.error('[WhatsApp API] Unexpected response format:', data);
    return NextResponse.json({
      success: false,
      errorCode: 'UNKNOWN_RESPONSE',
      errorMessage: `Unexpected response format from UMSComms API. Status: ${data.status || 'unknown'}`,
      rawResponse: data,
    });
  } catch (error: any) {
    console.error('[WhatsApp API] Exception caught:', error);
    console.error('[WhatsApp API] Error stack:', error.stack);
    console.error('[WhatsApp API] Error details:', {
      name: error.name,
      message: error.message,
      cause: error.cause,
    });
    
    return NextResponse.json(
      {
        success: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: error.message || 'Failed to send WhatsApp message. Please check your internet connection.',
        errorDetails: process.env.NODE_ENV === 'development' ? {
          name: error.name,
          message: error.message,
          stack: error.stack,
        } : undefined,
      },
      { status: 500 }
    );
  }
}

