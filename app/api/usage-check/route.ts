import { NextRequest, NextResponse } from 'next/server'
import { getDailyUsage, resolveUsageKey } from '@/lib/rate-limit'
import { getRequestUser } from '@/lib/supabase-server'

// Usage-meter poll. Identity resolution mirrors the AI routes exactly:
// 1. Valid Supabase session (Authorization: Bearer <jwt>) → the user's id is
//    the daily-usage bucket key (same key the AI routes charge).
// 2. Otherwise → a trusted-IP bucket (`ip:<addr>`), the SAME key the AI routes
//    charge anonymous callers under, so the meter reflects that caller's own
//    spend. A client-supplied wallet is NOT honored here: it would let anyone
//    read any wallet's counters (an IDOR) and would not match what the AI
//    routes actually charge (they no longer bucket on a self-asserted wallet).
export async function POST(request: NextRequest) {
  try {
    const auth = await getRequestUser(request)

    const usageKey = resolveUsageKey(request, auth?.user.id)

    // Pure read — must NEVER increment (usage meter polls this every 5 minutes)
    const usage = getDailyUsage(usageKey)

    const headers = new Headers()
    headers.set('X-Daily-Remaining-AI-Messages', usage.remaining.aiMessages.toString())
    headers.set('X-Daily-Remaining-Summaries', usage.remaining.summaries.toString())
    headers.set('X-Daily-Remaining-Tokens', usage.remaining.totalTokens.toString())
    headers.set('X-Daily-Reset', new Date(usage.resetTime).toISOString())
    headers.set('X-Authenticated', (!!auth).toString())

    return new NextResponse(JSON.stringify({
      success: true,
      walletAddress: usageKey,
      authenticated: !!auth,
      usage: usage.remaining
    }), {
      status: 200,
      headers
    })

  } catch (error) {
    console.error('Usage check error:', error)
    return NextResponse.json({ error: 'Failed to check usage' }, { status: 500 })
  }
}
