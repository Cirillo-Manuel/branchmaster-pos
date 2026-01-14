/**
 * Email templates for the application
 */

export interface InvitationEmailData {
  recipientName?: string;
  companyName: string;
  invitationLink: string;
  role: string;
  branchName?: string;
  expiresIn?: string; // e.g., "7 days"
}

/**
 * Generate HTML email template for user invitation
 */
export function generateInvitationEmailHTML(data: InvitationEmailData): string {
  const { recipientName, companyName, invitationLink, role, branchName, expiresIn = '7 days' } = data;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invitation to Join ${companyName}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse; background-color: #f5f5f5;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;">BranchMaster POS</h1>
            </td>
          </tr>
          
          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 20px; color: #1a202c; font-size: 24px; font-weight: 600;">
                You've been invited!
              </h2>
              
              <p style="margin: 0 0 20px; color: #4a5568; font-size: 16px; line-height: 1.6;">
                ${recipientName ? `Hi ${recipientName},` : 'Hello,'}
              </p>
              
              <p style="margin: 0 0 20px; color: #4a5568; font-size: 16px; line-height: 1.6;">
                You've been invited to join <strong>${companyName}</strong> on BranchMaster POS.
              </p>
              
              <div style="background-color: #f7fafc; border-left: 4px solid #667eea; padding: 16px; margin: 20px 0; border-radius: 4px;">
                <p style="margin: 0 0 8px; color: #2d3748; font-size: 14px; font-weight: 600;">Your Role:</p>
                <p style="margin: 0; color: #4a5568; font-size: 14px;">
                  <strong>${role.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}</strong>
                  ${branchName ? ` at ${branchName}` : ' (Company-wide)'}
                </p>
              </div>
              
              <p style="margin: 20px 0; color: #4a5568; font-size: 16px; line-height: 1.6;">
                Click the button below to accept the invitation and create your account:
              </p>
              
              <table role="presentation" style="width: 100%; margin: 30px 0;">
                <tr>
                  <td align="center">
                    <a href="${invitationLink}" 
                       style="display: inline-block; padding: 14px 32px; background-color: #667eea; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">
                      Accept Invitation
                    </a>
                  </td>
                </tr>
              </table>
              
              <p style="margin: 20px 0 10px; color: #718096; font-size: 14px; line-height: 1.6;">
                Or copy and paste this link into your browser:
              </p>
              <p style="margin: 0 0 30px; color: #667eea; font-size: 14px; word-break: break-all;">
                ${invitationLink}
              </p>
              
              <div style="border-top: 1px solid #e2e8f0; padding-top: 20px; margin-top: 30px;">
                <p style="margin: 0; color: #a0aec0; font-size: 12px; line-height: 1.6;">
                  This invitation will expire in ${expiresIn}. If you didn't expect this invitation, you can safely ignore this email.
                </p>
              </div>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; background-color: #f7fafc; border-radius: 0 0 8px 8px; text-align: center;">
              <p style="margin: 0; color: #718096; font-size: 12px;">
                © ${new Date().getFullYear()} BranchMaster POS. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Generate plain text version of invitation email
 */
export function generateInvitationEmailText(data: InvitationEmailData): string {
  const { recipientName, companyName, invitationLink, role, branchName, expiresIn = '7 days' } = data;

  return `
You've been invited to join ${companyName} on BranchMaster POS!

${recipientName ? `Hi ${recipientName},` : 'Hello,'}

You've been invited to join ${companyName} on BranchMaster POS.

Your Role: ${role.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}${branchName ? ` at ${branchName}` : ' (Company-wide)'}

Click the link below to accept the invitation and create your account:

${invitationLink}

This invitation will expire in ${expiresIn}. If you didn't expect this invitation, you can safely ignore this email.

© ${new Date().getFullYear()} BranchMaster POS. All rights reserved.
  `.trim();
}

export interface VerificationEmailData {
  recipientName?: string;
  verificationLink: string;
  expiresIn?: string; // e.g., "24 hours"
}

/**
 * Generate HTML email template for email verification
 */
export function generateVerificationEmailHTML(data: VerificationEmailData): string {
  const { recipientName, verificationLink, expiresIn = '24 hours' } = data;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
  <title>Verify Your Email Address</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse; background-color: #f5f5f5;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;">BranchMaster POS</h1>
            </td>
          </tr>
          
          <!-- Content -->
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 20px; color: #1a202c; font-size: 24px; font-weight: 600;">
                Verify Your Email Address
              </h2>
              
              <p style="margin: 0 0 20px; color: #4a5568; font-size: 16px; line-height: 1.6;">
                ${recipientName ? `Hi ${recipientName},` : 'Hello,'}
              </p>
              
              <p style="margin: 0 0 20px; color: #4a5568; font-size: 16px; line-height: 1.6;">
                Thank you for signing up for BranchMaster POS! To complete your registration and secure your account, please verify your email address by clicking the button below.
              </p>
              
              <table role="presentation" style="width: 100%; margin: 30px 0;">
                <tr>
                  <td align="center">
                    <a href="${verificationLink}" 
                       style="display: inline-block; padding: 14px 32px; background-color: #667eea; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">
                      Verify Email Address
                    </a>
                  </td>
                </tr>
              </table>
              
              <p style="margin: 20px 0 10px; color: #718096; font-size: 14px; line-height: 1.6;">
                Or copy and paste this link into your browser:
              </p>
              <p style="margin: 0 0 30px; color: #667eea; font-size: 14px; word-break: break-all;">
                ${verificationLink}
              </p>
              
              <div style="background-color: #fff5f5; border-left: 4px solid #fc8181; padding: 16px; margin: 20px 0; border-radius: 4px;">
                <p style="margin: 0; color: #742a2a; font-size: 14px; line-height: 1.6;">
                  <strong>Security Note:</strong> This verification link will expire in ${expiresIn}. If you didn't create an account with BranchMaster POS, please ignore this email.
                </p>
              </div>
              
              <div style="border-top: 1px solid #e2e8f0; padding-top: 20px; margin-top: 30px;">
                <p style="margin: 0 0 10px; color: #a0aec0; font-size: 12px; line-height: 1.6;">
                  If the button doesn't work, you can also verify your email by visiting your account settings after logging in.
                </p>
              </div>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 40px; background-color: #f7fafc; border-radius: 0 0 8px 8px; text-align: center;">
              <p style="margin: 0; color: #718096; font-size: 12px;">
                © ${new Date().getFullYear()} BranchMaster POS. All rights reserved.
              </p>
              <p style="margin: 10px 0 0; color: #a0aec0; font-size: 11px;">
                This is an automated message. Please do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Generate plain text version of verification email
 */
export function generateVerificationEmailText(data: VerificationEmailData): string {
  const { recipientName, verificationLink, expiresIn = '24 hours' } = data;

  return `
Verify Your Email Address - BranchMaster POS

${recipientName ? `Hi ${recipientName},` : 'Hello,'}

Thank you for signing up for BranchMaster POS! To complete your registration and secure your account, please verify your email address by clicking the link below:

${verificationLink}

Security Note: This verification link will expire in ${expiresIn}. If you didn't create an account with BranchMaster POS, please ignore this email.

If the link doesn't work, you can also verify your email by visiting your account settings after logging in.

© ${new Date().getFullYear()} BranchMaster POS. All rights reserved.

This is an automated message. Please do not reply to this email.
  `.trim();
}

