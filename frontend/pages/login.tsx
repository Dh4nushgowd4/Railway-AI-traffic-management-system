import { useState } from 'react';
import Head from 'next/head';

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    if (!identifier || !password) { setError('Please enter identifier and password.'); return; }
    setLoading(true);
    try {
      const r = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password })
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) { setError(body?.error || 'Login failed'); return; }
      // JWT is set via httpOnly cookie by /api/login; no localStorage usage.
      window.location.href = '/';
    } catch (err) {
      setError('Login error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen relative">
      <Head>
        <title>AI-based Railway DSS — Login</title>
      </Head>

      {/* Background image and overlay */}
      <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: 'url(/images/login-bg.jpg)' }}></div>


      {/* Branding header (matches previous style) */}
      <header className="relative z-20 bg-gradient-to-r from-blue-800 via-blue-900 to-indigo-900 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center border-2 border-white shadow-md">
              <div className="w-8 h-8 bg-blue-700 rounded-full flex items-center justify-center">
                <span className="text-white text-sm font-bold">IR</span>
              </div>
            </div>
            <div>
              <div className="text-sm uppercase tracking-wider text-white/90 font-medium">भारतीय रेल</div>
              <div className="text-lg font-bold">INDIAN RAILWAYS</div>
              <div className="text-sm text-white/80">AI-based Railway DSS</div>
            </div>
          </div>
        </div>
      </header>

      {/* Centered login card */}
      <div className="relative z-10 min-h-screen flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white rounded-xl shadow-2xl p-6">
          <h1 className="text-2xl font-bold mb-1">Sign in</h1>
          <p className="text-sm text-gray-600 mb-6">Use your Username / Email / Employee ID</p>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Username / Email / Employee ID</label>
              <input value={identifier} onChange={e=>setIdentifier(e.target.value)} className="mt-1 w-full border rounded px-3 py-2" placeholder="e.g. admin or admin@example.com or EMP001" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Password</label>
              <div className="mt-1 flex border rounded overflow-hidden">
                <input type={show ? 'text' : 'password'} value={password} onChange={e=>setPassword(e.target.value)} className="flex-1 px-3 py-2 outline-none" />
                <button type="button" onClick={()=>setShow(s=>!s)} className="px-3 text-sm text-blue-700 hover:bg-blue-50">{show ? 'Hide' : 'Show'}</button>
              </div>
            </div>

            {error ? <div className="text-sm text-red-600">{error}</div> : null}

            <button disabled={loading} className="w-full ir-btn ir-btn-primary">{loading ? 'Signing in…' : 'Login'}</button>
          </form>

          <div className="mt-4 text-sm flex justify-between">
            <a href="#" className="text-blue-700 hover:underline">Forgot Password?</a>
            <span className="text-gray-500">Need access? Contact admin.</span>
          </div>
        </div>
      </div>
    </div>
  );
}