import type { NextApiRequest, NextApiResponse } from 'next';

// Proxy schedules API to backend
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const backendBase = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';
  const url = `${backendBase}/api/schedules`;
  
  try {
    const response = await fetch(url, {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        'Cookie': req.headers.cookie || '',
      },
      body: req.method !== 'GET' ? JSON.stringify(req.body) : undefined,
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error: any) {
    console.error('Schedules API proxy error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
