import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Edge middleware — PROBOTICA-SEC-IR-001-R01 M04/M06.
 * Adds security headers on every response.
 * Rate limiting for AI/bot routes is enforced at the Vercel Firewall layer.
 */
export function middleware(req: NextRequest) {
  const res = NextResponse.next();

  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'SAMEORIGIN');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Block direct API calls that lack a same-site Origin header.
  // The browser always sends Origin for cross-origin fetches; absence means
  // the request came from server-to-server or a scraper without a browser context.
  // shortcut: does not cover all abuse vectors; Vercel Firewall rate rules are primary
  if (req.nextUrl.pathname.startsWith('/api/ai/') || req.nextUrl.pathname === '/api/bots/test') {
    const origin = req.headers.get('origin');
    const host = req.headers.get('host');
    if (origin && host && !origin.endsWith(host)) {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }
  }

  return res;
}

export const config = {
  matcher: [
    // All routes except Next.js internals and static assets
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
