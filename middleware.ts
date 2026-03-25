import { NextResponse, type NextRequest } from 'next/server'

/**
 * Route protection middleware.
 *
 * Uses the `fentsi_session` cookie (set by the Fastify backend on login/refresh,
 * cleared on logout) as a non-sensitive auth signal.
 * The cookie carries no credentials — actual auth is enforced by the Fastify JWT
 * middleware on every API call.
 */

// Routes that require an active session
const PROTECTED_ROUTES = ['/dashboard', '/account', '/events']

// Routes that should redirect to /dashboard when already logged in
const AUTH_ROUTES = ['/login', '/signup']

export function middleware(request: NextRequest) {
  const isAuthenticated = request.cookies.has('fentsi_session')
  const { pathname } = request.nextUrl

  if (PROTECTED_ROUTES.some((route) => pathname.startsWith(route))) {
    if (!isAuthenticated) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('redirect', pathname)
      return NextResponse.redirect(loginUrl)
    }
  }

  if (AUTH_ROUTES.some((route) => pathname.startsWith(route))) {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico
     * - public assets
     * - API routes (auth is handled by the Fastify backend)
     */
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
