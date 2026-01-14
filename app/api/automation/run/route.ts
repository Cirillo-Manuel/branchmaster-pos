import { NextRequest, NextResponse } from 'next/server';
import { runAllCompanyAutomations } from '@/lib/services/automation';

/**
 * API Route for running automations (called by cron job)
 * 
 * This endpoint should be called by:
 * - Vercel Cron Jobs (vercel.json)
 * - External cron service (cron-job.org, etc.)
 * - Scheduled task runner
 * 
 * Security: Add authentication token check in production
 */
export async function GET(request: NextRequest) {
  try {
    // Optional: Add authentication token check
    const authToken = request.headers.get('authorization');
    const expectedToken = process.env.AUTOMATION_CRON_TOKEN;

    if (expectedToken && authToken !== `Bearer ${expectedToken}`) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Run automations for all companies
    const results = await runAllCompanyAutomations();

    return NextResponse.json({
      success: true,
      ...results,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error running automations:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to run automations',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

// Also support POST for cron services that use POST
export async function POST(request: NextRequest) {
  return GET(request);
}

