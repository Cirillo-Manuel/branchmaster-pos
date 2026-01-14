import { NextRequest, NextResponse } from 'next/server'
import { hasFeatureAccess } from '@/lib/services/subscription'

/**
 * Middleware to check API access subscription feature
 * IMPORTANT:
 * - MUST NOT run on auth routes
 * - MUST NOT run before company exists
 */
export async function checkAPIAccess(
  request: NextRequest
): Promise<NextResponse | null> {
  try {
    const pathname = request.nextUrl.pathname

    // 🔓 ALWAYS ALLOW AUTH ROUTES
    if (
      pathname.startsWith('/api/auth') ||
      pathname.startsWith('/api/public')
    ) {
      return null
    }

    // ⚠️ Do NOT read body for GET/HEAD
    let companyId: string | null =
      request.headers.get('x-company-id') ||
      request.nextUrl.searchParams.get('companyId')

    // Only read JSON body if still missing and method allows it
    if (!companyId && request.method !== 'GET' && request.method !== 'HEAD') {
      try {
        const body = await request.json()
        companyId = body?.companyId ?? null
      } catch {
        // ignore body parse errors
      }
    }

    // If still no companyId → let route handle it
    if (!companyId) {
      return null
    }

    const hasAccess = await hasFeatureAccess(companyId, 'apiAccess')

    if (!hasAccess) {
      return NextResponse.json(
        {
          error: 'API access is not available in your subscription plan',
          errorCode: 'SUBSCRIPTION_FEATURE_NOT_AVAILABLE',
          requiredFeature: 'apiAccess',
        },
        { status: 403 }
      )
    }

    return null // ✅ Access granted
  } catch (error: any) {
    console.error('[API SUBSCRIPTION CHECK FAILED]', error)
    return NextResponse.json(
      {
        error: 'Failed to verify subscription access',
        details: error.message,
      },
      { status: 500 }
    )
  }
}
