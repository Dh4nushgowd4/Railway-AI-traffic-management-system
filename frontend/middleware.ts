import { NextRequest, NextResponse } from 'next/server';

function isTokenValid(token: string | undefined): boolean {
  if (!token) return false;
  try {
    const payloadSeg = token.split('.')[1];
    if (!payloadSeg) return false;
    const json = JSON.parse(Buffer.from(payloadSeg.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf-8'));
    if (!json || typeof json.exp !== 'number') return false; // require exp; tokens without exp are treated invalid
    return json.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export function middleware(req: NextRequest) {
  const url = req.nextUrl.clone();
  const pathname = url.pathname.replace(/\/$/, '') || '/'; // normalize trailing slash

  const isLogin = pathname === '/auth/login' || pathname === '/login';
  const isApi = pathname.startsWith('/api/');
  const isStatic = pathname.startsWith('/_next') || pathname.startsWith('/favicon') || pathname.startsWith('/images') || pathname.startsWith('/fonts');
  if (isApi || isStatic) return NextResponse.next();

  const token = req.cookies.get('token')?.value;
  const valid = isTokenValid(token);

  // Unauthenticated -> force to login
  if (!isLogin && !valid) {
    url.pathname = '/auth/login';
    const res = NextResponse.redirect(url);
    // Clear any bad token cookie to avoid loops
    res.cookies.set('token', '', { path: '/', maxAge: 0 });
    return res;
  }

  // Authenticated -> prevent visiting login
  if (isLogin && valid) {
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next|.*\\..*).*)'] };