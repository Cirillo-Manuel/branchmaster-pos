import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/services/email';

interface EmailRequest {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  tags?: string[];
}

/**
 * Email sending API route
 * This route can be called from client-side code or external services
 * For server-side code, use the sendEmail function directly from @/lib/services/email
 */
export async function POST(req: NextRequest) {
  try {
    // ✅ CRITICAL: Check if RESEND_API_KEY is configured
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.error('[EMAIL API] RESEND_API_KEY not configured in environment variables');
      return NextResponse.json(
        { 
          error: 'Email service not configured. RESEND_API_KEY environment variable is missing.',
          code: 'EMAIL_SERVICE_NOT_CONFIGURED',
          hint: 'Please add RESEND_API_KEY to your Vercel environment variables',
        },
        { status: 500 }
      );
    }

    const body: EmailRequest = await req.json();
    const { to, subject, html, text, replyTo, tags } = body;

    // Validate required fields
    if (!to || !subject || !html) {
      return NextResponse.json(
        { error: 'Missing required fields: to, subject, or html' },
        { status: 400 }
      );
    }

    // Use shared email service
    const result = await sendEmail({
      to,
      subject,
      html,
      text,
      replyTo,
      tags,
    });

    if (!result.success) {
      // Return appropriate status code based on error type
      const statusCode = result.error?.includes('not configured') ? 500 : 500;
      
      return NextResponse.json(
        { 
          error: result.error || 'Failed to send email',
          code: result.error?.includes('not configured') ? 'EMAIL_SERVICE_NOT_CONFIGURED' : 'EMAIL_SEND_FAILED',
          details: result.details,
        },
        { status: statusCode }
      );
    }

    return NextResponse.json({ 
      success: true, 
      messageId: result.messageId 
    });
  } catch (err: any) {
    console.error('[EMAIL API] Route error:', {
      error: err.message,
      type: err.name || 'UnknownError',
      stack: err.stack?.substring(0, 500),
    });
    
    return NextResponse.json(
      { 
        error: err.message || 'Failed to send email',
        code: 'EMAIL_API_ERROR',
        type: err.name || 'UnknownError'
      },
      { status: 500 }
    );
  }
}
