import { NextRequest, NextResponse } from 'next/server';

/**
 * Server-side API route to test SMS connection via UMSComms
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { config } = body;

    if (!config) {
      return NextResponse.json(
        { success: false, message: 'Config is required' },
        { status: 400 }
      );
    }

    if (!config.apiKey || !config.appId) {
      return NextResponse.json(
        { success: false, message: 'API Key and App ID are required' },
        { status: 400 }
      );
    }

    // Format phone number - UMSComms expects international format (254712345678)
    const formatPhoneNumber = (phone: string): string => {
      let phoneNumber = phone.trim();
      phoneNumber = phoneNumber.replace(/[\s\-\(\)]/g, '');
      
      if (phoneNumber.startsWith('+')) {
        phoneNumber = phoneNumber.substring(1);
      }
      
      if (phoneNumber.startsWith('0')) {
        return '254' + phoneNumber.substring(1);
      } else if (phoneNumber.startsWith('254')) {
        return phoneNumber;
      } else if (phoneNumber.length === 9) {
        return '254' + phoneNumber;
      }
      
      return phoneNumber;
    };

    // Use a test phone number (you can change this)
    const testPhone = formatPhoneNumber('254712345678'); // Replace with actual test number
    const senderId = config.senderId || 'UMS_SMS';
    
    // UMSComms API endpoint
    const baseUrl = config.apiUrl?.trim() || 'https://comms.umeskiasoftwares.com';
    const apiUrl = `${baseUrl}/api/v1/sms/send`;
    
    // UMSComms API request body
    const requestBody = {
      api_key: config.apiKey,
      app_id: config.appId,
      sender_id: senderId,
      message: 'Test message from BranchMaster POS',
      phone: testPhone,
    };

    console.log('[SMS Test] Testing UMSComms API:', apiUrl);
    console.log('[SMS Test] Request body:', { 
      ...requestBody, 
      api_key: '***' + (config.apiKey?.slice(-4) || ''), 
      app_id: requestBody.app_id,
      sender_id: requestBody.sender_id,
      phone: testPhone,
    });
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    console.log('[SMS Test] Response status:', response.status, response.statusText);
    console.log('[SMS Test] Response headers:', Object.fromEntries(response.headers.entries()));

    // Get response text first
    const responseText = await response.text();
    console.log('[SMS Test] Raw response body:', responseText);

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      let errorData: any = null;
      
      // Try to parse error response as JSON
      try {
        errorData = JSON.parse(responseText);
        console.error('[SMS Test] Error response data:', errorData);
        if (errorData.message) {
          errorMessage = errorData.message;
        } else if (errorData.error) {
          errorMessage = errorData.error;
        }
      } catch (e) {
        console.error('[SMS Test] Error response (text):', responseText);
        if (responseText) {
          errorMessage = responseText;
        }
      }
      
      if (response.status === 401) {
        errorMessage = 'Invalid API Key or App ID. Please check your UMSComms credentials.';
      } else if (response.status === 403) {
        errorMessage = 'Access denied. Please check your API permissions.';
      } else if (response.status === 400) {
        errorMessage = errorData?.message || errorMessage || 'Invalid request. Please check your configuration.';
      }
      
      return NextResponse.json({
        success: false,
        message: errorMessage,
        rawResponse: responseText,
      });
    }

    // Parse JSON response
    let data: any;

    try {
      data = JSON.parse(responseText);
      console.log('[SMS Test] Parsed response data:', JSON.stringify(data, null, 2));
    } catch (e) {
      console.error('[SMS Test] Failed to parse JSON response:', e);
      return NextResponse.json({
        success: false,
        message: `Invalid JSON response from UMSComms API. Response: ${responseText.substring(0, 200)}`,
        rawResponse: responseText,
      });
    }

    // Handle UMSComms response format
    if (data.status === 'error') {
      return NextResponse.json({
        success: false,
        message: data.message || `Error: ${data.error_code || 'Unknown error'}`,
      });
    }
    
    if (data.status === 'complete') {
      return NextResponse.json({
        success: true,
        message: 'SMS test successful! Connection to UMSComms API is working.',
        details: data,
      });
    }

    return NextResponse.json({
      success: false,
      message: `Unexpected response format from UMSComms API. Status: ${data.status}`,
    });
  } catch (error: any) {
    console.error('Error testing SMS connection:', error);
    return NextResponse.json(
      {
        success: false,
        message: error.message || 'Failed to test SMS connection. Please check your internet connection.',
      },
      { status: 500 }
    );
  }
}
