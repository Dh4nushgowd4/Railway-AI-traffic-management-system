import type { NextApiRequest, NextApiResponse } from 'next';
import * as cookie from 'cookie';

// Proxy login to backend and set httpOnly JWT cookie
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const backendBase = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';
    const payload = JSON.stringify(req.body || {});
    const url = `${backendBase}/api/auth/login`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload
    });

    const body = await r.json().catch(() => ({}));
    if (!r.ok || !body?.token) {
      // Log context to server console to aid debugging during dev
      console.error('frontend/api/login: backend login failed', {
        url,
        status: r.status,
        statusText: r.statusText,
        body
      });
      return res.status(r.status || 401).json({ error: body?.error || 'Login failed' });
    }

    const token = body.token as string;

    // Set httpOnly cookie
    const isProd = process.env.NODE_ENV === 'production';
    res.setHeader('Set-Cookie', cookie.serialize('token', token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 8 // 8 hours
    }));

    // Return user (omit token)
    const { user } = body;
    return res.status(200).json({ user });
  } catch (e: any) {
    console.error('frontend/api/login: unexpected error', e?.message || e);
    return res.status(500).json({ error: 'Login error' });
  }
}