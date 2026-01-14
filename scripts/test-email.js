/**
 * Test Email Service
 * Run this script to test if the email service is configured correctly
 * Usage: node scripts/test-email.js your-email@example.com
 */

require('dotenv').config({ path: '.env.local' });

const testEmail = process.argv[2] || process.env.TEST_EMAIL || 'test@example.com';

console.log('🧪 Testing Email Service Configuration...\n');

// Check environment variables
console.log('1. Checking Environment Variables:');
const resendApiKey = process.env.RESEND_API_KEY;
const emailFrom = process.env.EMAIL_FROM;
const emailService = process.env.EMAIL_SERVICE;

console.log(`   EMAIL_SERVICE: ${emailService || '❌ NOT SET'}`);
console.log(`   RESEND_API_KEY: ${resendApiKey ? `${resendApiKey.substring(0, 10)}...` : '❌ NOT SET'}`);
console.log(`   EMAIL_FROM: ${emailFrom || '❌ NOT SET'}`);
console.log(`   Test Email: ${testEmail}\n`);

if (!resendApiKey) {
  console.error('❌ RESEND_API_KEY is not configured in .env.local');
  console.error('   Please add: RESEND_API_KEY=re_your_api_key_here');
  process.exit(1);
}

if (!emailFrom) {
  console.warn('⚠️  EMAIL_FROM is not set, will use default: onboarding@resend.dev');
}

// Test Resend API
console.log('2. Testing Resend API Connection...');
const payload = {
  from: emailFrom || 'onboarding@resend.dev',
  to: testEmail,
  subject: 'Test Email - BranchMaster POS',
  html: '<h1>Test Email</h1><p>If you receive this email, your email service is working correctly!</p>',
  text: 'Test Email - If you receive this email, your email service is working correctly!',
};

fetch('https://api.resend.com/emails', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${resendApiKey}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(payload),
})
  .then(async (res) => {
    const data = await res.json();
    
    if (!res.ok) {
      console.error('❌ Resend API Error:');
      console.error(`   Status: ${res.status} ${res.statusText}`);
      console.error(`   Error: ${JSON.stringify(data, null, 2)}`);
      
      if (res.status === 401) {
        console.error('\n   🔑 Your API key appears to be invalid. Please:');
        console.error('      1. Go to https://resend.com/api-keys');
        console.error('      2. Create a new API key');
        console.error('      3. Update RESEND_API_KEY in .env.local');
        console.error('      4. Restart your dev server');
      } else if (res.status === 403) {
        console.error('\n   🔒 API key doesn\'t have permission to send emails.');
        console.error('      Please check your Resend account permissions.');
      }
      
      process.exit(1);
    }
    
    console.log('✅ Email sent successfully!');
    console.log(`   Message ID: ${data.id}`);
    console.log(`   To: ${testEmail}`);
    console.log(`\n   📧 Check your inbox (and spam folder) for the test email.`);
    console.log(`   📊 View in Resend Dashboard: https://resend.com/emails/${data.id}`);
  })
  .catch((error) => {
    console.error('❌ Network Error:');
    console.error(`   ${error.message}`);
    console.error('\n   Possible issues:');
    console.error('   - Internet connection');
    console.error('   - Firewall blocking api.resend.com');
    console.error('   - DNS resolution issues');
    process.exit(1);
  });
