import { NextRequest, NextResponse } from 'next/server';

/**
 * Server-side API route to send SMS via UMSComms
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

    if (!config.apiKey || !config.appId) {
      return NextResponse.json(
        { success: false, errorCode: 'VALIDATION_ERROR', errorMessage: 'API Key and App ID are required' },
        { status: 400 }
      );
    }

    if (!options.to || !options.message) {
      return NextResponse.json(
        { success: false, errorCode: 'VALIDATION_ERROR', errorMessage: 'Recipient and message are required' },
        { status: 400 }
      );
    }

    // Format phone numbers - UMSComms expects international format (254712345678)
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

    const phoneNumbers = Array.isArray(options.to) 
      ? options.to.map(formatPhoneNumber).join(',')
      : formatPhoneNumber(options.to);
    
    const senderId = options.from || config.senderId || 'UMS_SMS';
    
    // UMSComms API endpoint
    const baseUrl = config.apiUrl?.trim() || 'https://comms.umeskiasoftwares.com';
    const apiUrl = `${baseUrl}/api/v1/sms/send`;
    
    // UMSComms API request body
    const requestBody = {
      api_key: config.apiKey,
      app_id: config.appId,
      sender_id: senderId,
      message: options.message,
      phone: phoneNumbers,
    };

    console.log('[SMS API] Calling UMSComms API:', apiUrl);
    console.log('[SMS API] Request body:', { 
      ...requestBody, 
      api_key: '***' + (config.apiKey?.slice(-4) || ''), 
      app_id: requestBody.app_id,
      sender_id: requestBody.sender_id,
      phone: phoneNumbers,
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

    console.log('[SMS API] Response status:', response.status, response.statusText);
    console.log('[SMS API] Response headers:', Object.fromEntries(response.headers.entries()));

    // Get response text first to handle both JSON and text responses
    const responseText = await response.text();
    console.log('[SMS API] Raw response body:', responseText);

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      let errorData: any = null;
      
      // Try to parse error response as JSON
      try {
        errorData = JSON.parse(responseText);
        console.error('[SMS API] Error response data:', errorData);
        if (errorData.message) {
          errorMessage = errorData.message;
        } else if (errorData.error) {
          errorMessage = errorData.error;
        }
      } catch (e) {
        // If not JSON, use the text response
        console.error('[SMS API] Error response (text):', responseText);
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
      
      console.error('[SMS API] Final error message:', errorMessage);
      
      return NextResponse.json({
        success: false,
        errorCode: errorData?.error_code?.toString() || `HTTP_${response.status}`,
        errorMessage: errorMessage,
        rawResponse: responseText, // Include raw response for debugging
      });
    }

    // Parse JSON response
    let data: any;
    try {
      data = JSON.parse(responseText);
      console.log('[SMS API] Parsed response data:', JSON.stringify(data, null, 2));
    } catch (e) {
      console.error('[SMS API] Failed to parse JSON response:', e);
      return NextResponse.json({
        success: false,
        errorCode: 'INVALID_RESPONSE',
        errorMessage: 'UMSComms API returned invalid JSON response',
        rawResponse: responseText,
      });
    }
    
    // Handle UMSComms response format
    if (data.status === 'error') {
      console.error('[SMS API] UMSComms returned error status:', data);
      return NextResponse.json({
        success: false,
        errorCode: data.error_code?.toString() || 'API_ERROR',
        errorMessage: data.message || 'SMS sending failed',
        rawResponse: responseText,
      });
    }

    if (data.status === 'complete') {
      // Process response data
      const recipients = Array.isArray(data.data) ? data.data : [];
      const totalCost = recipients.reduce((sum: number, item: any) => sum + (item.sms_cost || 0), 0);
      
      console.log('[SMS API] Success - Recipients:', recipients.length, 'Total cost:', totalCost);
      
      // Check if any recipients failed
      const failedRecipients = recipients.filter((r: any) => r.status !== 'success');
      if (failedRecipients.length > 0) {
        console.warn('[SMS API] Some recipients failed:', failedRecipients);
      }
      
      return NextResponse.json({
        success: true,
        messageId: recipients[0]?.message_id || `batch_${Date.now()}`,
        transactionId: recipients[0]?.message_id,
        cost: totalCost,
        recipients: recipients.map((item: any) => ({
          phone: item.phone,
          status: item.status,
          messageId: item.message_id,
          cost: item.sms_cost,
        })),
        rawResponse: data, // Include full response for debugging
      });
    }

    console.error('[SMS API] Unexpected response format:', data);
    return NextResponse.json({
      success: false,
      errorCode: 'UNKNOWN_RESPONSE',
      errorMessage: `Unexpected response format from UMSComms API. Status: ${data.status || 'unknown'}`,
      rawResponse: data,
    });
  } catch (error: any) {
    console.error('[SMS API] Exception caught:', error);
    console.error('[SMS API] Error stack:', error.stack);
    console.error('[SMS API] Error details:', {
      name: error.name,
      message: error.message,
      cause: error.cause,
    });
    
    return NextResponse.json(
      {
        success: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: error.message || 'Failed to send SMS. Please check your internet connection.',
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
