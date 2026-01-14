/**
 * Email Service
 * Shared email sending service that can be used both in API routes and server-side code
 */

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  tags?: string[];
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
  details?: any;
}

/**
 * Send email using Resend API
 * This function can be called directly from server-side code (API routes, server actions, etc.)
 */
export async function sendEmail(options: SendEmailOptions): Promise<EmailResult> {
  const { to, subject, html, text, replyTo, tags } = options;

  // Validate required fields
  if (!to || !subject || !html) {
    return {
      success: false,
      error: 'Missing required fields: to, subject, or html',
    };
  }

  // Check if Resend is configured
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('[EMAIL SERVICE] RESEND_API_KEY not configured in environment variables');
    return {
      success: false,
      error: 'RESEND_API_KEY not configured',
    };
  }

  // Check email service preference
  const emailService = (process.env.EMAIL_SERVICE || 'resend').toLowerCase();
  if (emailService !== 'resend') {
    console.warn(`[EMAIL SERVICE] EMAIL_SERVICE is set to '${emailService}', but only Resend is currently supported`);
  }

  // Process EMAIL_FROM - Resend supports "Name <email>" format for verified domains
  // For @resend.dev test domain, must be simple format (no name)
  let fromEmail = (process.env.EMAIL_FROM || 'BranchMaster POS <onboarding@branchmasterpos.com>').trim();
  
  // If using resend.dev, ensure it's just the email (no "Name <email>" format)
  // For verified domains, keep the "Name <email>" format
  if (fromEmail.includes('@resend.dev')) {
    const emailMatch = fromEmail.match(/<([^>]+)>/);
    if (emailMatch && emailMatch[1]) {
      fromEmail = emailMatch[1].trim();
    } else if (fromEmail.includes('<')) {
      // Malformed, use default
      fromEmail = 'onboarding@resend.dev';
    }
  }
  // For verified domains (like branchmasterpos.com), keep the full format if present
  // Resend API will handle "Name <email>" format correctly for verified domains

  // Normalize recipients to array
  const recipients = Array.isArray(to) ? to : [to];
  
  // Validate email addresses
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const validRecipients = recipients
    .map(email => email.trim().toLowerCase())
    .filter(email => {
      if (!emailRegex.test(email)) {
        console.warn(`[EMAIL SERVICE] Invalid email address skipped: ${email}`);
        return false;
      }
      return true;
    });

  if (validRecipients.length === 0) {
    return {
      success: false,
      error: 'No valid email addresses provided',
    };
  }

  // Build payload with validation
  const payload: Record<string, any> = {
    from: fromEmail,
    to: validRecipients,
    subject: subject.trim(),
    html: html.trim(),
  };

  // Add text content (required by Resend if no html, but we have html so it's optional)
  const textContent = text?.trim() || html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  if (textContent && textContent.length > 0) {
    payload.text = textContent;
  }

  // Add optional fields only if valid
  if (replyTo && replyTo.trim().length > 0) {
    const cleanReplyTo = replyTo.trim();
    // Extract email from "Name <email>" format if needed
    const replyMatch = cleanReplyTo.match(/<([^>]+)>/);
    payload.reply_to = replyMatch ? replyMatch[1].trim() : cleanReplyTo;
  }

  if (Array.isArray(tags) && tags.length > 0) {
    const validTags = tags
      .filter(tag => typeof tag === 'string' && tag.trim().length > 0)
      .map(tag => tag.trim());
    if (validTags.length > 0) {
      payload.tags = validTags;
    }
  }

  // Structured logging before sending
  console.log('[EMAIL SERVICE] Preparing to send email:', {
    from: payload.from,
    to: payload.to,
    subject: payload.subject,
    recipientCount: validRecipients.length,
    hasHtml: !!payload.html,
    hasText: !!payload.text,
    htmlLength: payload.html?.length || 0,
    textLength: payload.text?.length || 0,
    service: 'resend',
  });

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      let errorMessage = 'Failed to send email via Resend';
      let errorDetails: any = null;

      try {
        const errorData = await res.json();
        errorMessage = errorData.message || errorData.error?.message || errorData.error || errorMessage;
        errorDetails = errorData;
        
        console.error('[EMAIL SERVICE] Resend API Error:', {
          status: res.status,
          statusText: res.statusText,
          error: errorData,
          recipients: validRecipients,
        });
      } catch (e) {
        // If response is not JSON, try text
        try {
          const errorText = await res.text();
          errorMessage = errorText || errorMessage;
          console.error('[EMAIL SERVICE] Resend API Error (text):', {
            status: res.status,
            statusText: res.statusText,
            errorText: errorText.substring(0, 500), // Limit log size
            recipients: validRecipients,
          });
        } catch (e2) {
          console.error('[EMAIL SERVICE] Resend API Error (could not parse):', {
            status: res.status,
            statusText: res.statusText,
            recipients: validRecipients,
          });
        }
      }

      return {
        success: false,
        error: errorMessage,
        details: errorDetails,
      };
    }

    const data = await res.json();
    
    // Structured logging on success
    console.log('[EMAIL SERVICE] Email sent successfully:', {
      messageId: data.id,
      recipients: validRecipients,
      subject: payload.subject,
    });

    return {
      success: true,
      messageId: data.id,
    };
  } catch (err: any) {
    // Structured logging on exception
    console.error('[EMAIL SERVICE] Exception while sending email:', {
      error: err.message,
      type: err.name || 'UnknownError',
      stack: err.stack?.substring(0, 500), // Limit stack trace in logs
      recipients: validRecipients,
    });

    return {
      success: false,
      error: err.message || 'Failed to send email',
      details: {
        type: err.name || 'UnknownError',
      },
    };
  }
}
