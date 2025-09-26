import { useEffect, useState } from 'react';
import Link from 'next/link';
import Timeline from '../components/Timeline';
import TrainMap from '../components/TrainMap';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || '';

function AlertsPanel() {
  const [alerts, setAlerts] = useState<any[]>([]);
  useEffect(() => {
    const load = async () => {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) { setAlerts([]); return; }
      const qs = new URLSearchParams(filters).toString();
      const r = await fetch(`${API_BASE}/api/ops/alerts` + (qs?('?'+qs):''));
      const body = await r.json();
      setAlerts(body.alerts || []);
    };
    load();
    const onFilters = () => load();
    if (typeof window !== 'undefined') window.addEventListener('filters-applied', onFilters);
    const iv = setInterval(load, 15000);
    return () => { if (typeof window !== 'undefined') window.removeEventListener('filters-applied', onFilters); clearInterval(iv); };
  }, []);
  return (
    <ul className="space-y-2 text-sm">
      {alerts.map((a, i)=> (
        <li key={i} className={`p-2 rounded ${a.level==='hold'?'bg-red-50 text-red-700':a.level==='warning'?'bg-yellow-50 text-yellow-700':a.level==='alert'?'bg-orange-50 text-orange-700':'bg-green-50 text-green-700'}`}>
          <div className="font-semibold">{a.title}</div>
          <div className="text-xs">{a.detail}</div>
        </li>
      ))}
    </ul>
  );
}

function MetricsPanel() {
  const [metrics, setMetrics] = useState<any>(null);
  useEffect(() => {
    const load = async () => {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) { setMetrics(null); return; }
      const qs = new URLSearchParams(filters).toString();
      const r = await fetch(`${API_BASE}/api/ops/metrics` + (qs?('?'+qs):''));
      const body = await r.json();
      setMetrics(body.metrics || null);
    };
    load();
    const onFilters = () => load();
    if (typeof window !== 'undefined') window.addEventListener('filters-applied', onFilters);
    const iv = setInterval(load, 15000);
    return () => { if (typeof window !== 'undefined') window.removeEventListener('filters-applied', onFilters); clearInterval(iv); };
  }, []);
  return (
    <div className="grid grid-cols-2 gap-3 text-sm">
      <div className="p-3 bg-gray-50 rounded"><div className="text-gray-600">Trains</div><div className="text-lg font-semibold">{metrics?.count ?? 0}</div></div>
      <div className="p-3 bg-gray-50 rounded"><div className="text-gray-600">Avg Delay</div><div className="text-lg font-semibold">{metrics?.avgDelay ?? 0}m</div></div>
      <div className="p-3 bg-gray-50 rounded"><div className="text-gray-600">Trains / Hour</div><div className="text-lg font-semibold">{metrics?.trainsPerHour ?? 0}</div></div>
      <div className="p-3 bg-gray-50 rounded"><div className="text-gray-600">Punctuality</div><div className="text-lg font-semibold">{metrics?.punctuality ?? 100}%</div></div>
    </div>
  );
}

function ManualOverride() {
  const [trainId, setTrainId] = useState('');
  const [delay, setDelay] = useState('5');
  const [trains, setTrains] = useState<any[]>([]);
  useEffect(() => {
    const load = async () => {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) { setTrains([]); return; }
      const qs = new URLSearchParams(filters).toString();
      const r = await fetch(`${API_BASE}/api/ai/suggestions` + (qs?('?'+qs):''));
      const body = await r.json();
      setTrains(body.trains || []);
    };
    load();
    const onFilters = () => load();
    if (typeof window !== 'undefined') window.addEventListener('filters-applied', onFilters);
    return () => { if (typeof window !== 'undefined') window.removeEventListener('filters-applied', onFilters); };
  }, []);
  return (
    <form className="space-y-3" onSubmit={async (e)=>{e.preventDefault();
      await fetch('/api/ops/overrides/adjust-train', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ train_id: Number(trainId), delay_minutes: Number(delay) }) });
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('filters-applied'));
    }}>
      <div>
        <label className="block text-sm text-gray-700">Train</label>
        <select value={trainId} onChange={e=>setTrainId(e.target.value)} className="mt-1 w-full border rounded px-3 py-2">
          <option value="">Select train</option>
          {trains.map((t:any)=> <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-sm text-gray-700">Add delay (minutes)</label>
        <input value={delay} onChange={e=>setDelay(e.target.value)} className="mt-1 w-full border rounded px-3 py-2" />
      </div>
      <button className="px-4 py-2 rounded bg-rose-600 hover:bg-rose-700 text-white text-sm">Apply</button>
    </form>
  );
}

function DisruptionsPanel() {
  const [items, setItems] = useState<any[]>([]);
  const [type, setType] = useState('block');
  const [severity, setSeverity] = useState('medium');
  const [note, setNote] = useState('');
  useEffect(() => {
    const load = async () => {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) { setItems([]); return; }
      const qs = new URLSearchParams({ area: filters.area, active: 'true' }).toString();
      const r = await fetch(`${API_BASE}/api/ops/disruptions` + (qs ? ('?' + qs) : ''))
      const body = await r.json();
      setItems(body.disruptions || []);
    };
    load();
    const onFilters = () => load();
    if (typeof window !== 'undefined') window.addEventListener('filters-applied', onFilters);
    return () => { if (typeof window !== 'undefined') window.removeEventListener('filters-applied', onFilters); };
  }, []);
  return (
    <div className="space-y-3 text-sm">
      <form className="grid grid-cols-1 md:grid-cols-4 gap-2" onSubmit={async (e)=>{e.preventDefault();
        const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
        if (!filters || !filters.area) return;
        await fetch(`${API_BASE}/api/ops/disruptions`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ area: filters.area, type, severity, note })});
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('filters-applied'));
      }}>
        <div>
          <label className="block text-xs text-gray-600">Type</label>
          <select value={type} onChange={e=>setType(e.target.value)} className="mt-1 w-full border rounded px-2 py-1">
            <option value="block">Block</option>
            <option value="weather">Weather</option>
            <option value="breakdown">Breakdown</option>
            <option value="congestion">Congestion</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-600">Severity</label>
          <select value={severity} onChange={e=>setSeverity(e.target.value)} className="mt-1 w-full border rounded px-2 py-1">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs text-gray-600">Note</label>
          <input value={note} onChange={e=>setNote(e.target.value)} className="mt-1 w-full border rounded px-3 py-2" />
        </div>
        <div className="md:col-span-4">
          <button className="px-4 py-2 rounded bg-orange-600 hover:bg-orange-700 text-white text-sm">Log Disruption</button>
        </div>
      </form>
      <ul className="space-y-2">
        {items.map((d:any)=> (
          <li key={d.id} className="p-2 rounded bg-orange-50 flex items-center justify-between">
            <div>
              <div className="font-semibold">{d.type} — {d.severity}</div>
              <div className="text-xs text-gray-600">Started: {new Date(d.started_at).toLocaleString()}</div>
            </div>
            <button onClick={async ()=>{
              await fetch(`${API_BASE}/api/ops/disruptions/${encodeURIComponent(String(d.id))}/resolve`, { method: 'POST' });
              if (typeof window !== 'undefined') window.dispatchEvent(new Event('filters-applied'));
            }} className="px-3 py-1 rounded bg-gray-800 hover:bg-black text-white text-xs">Resolve</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CommsPanel() {
  const [items, setItems] = useState<any[]>([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const load = async () => {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) { setItems([]); return; }
      const qs = new URLSearchParams({ area: filters.area }).toString();
      const r = await fetch(`${API_BASE}/api/ops/messages?`+qs);
      const body = await r.json();
      setItems(body.messages || []);
    };
    load();
    const onFilters = () => load();
    if (typeof window !== 'undefined') window.addEventListener('filters-applied', onFilters);
    const iv = setInterval(load, 10000);
    return () => { if (typeof window !== 'undefined') window.removeEventListener('filters-applied', onFilters); clearInterval(iv); };
  }, []);
  return (
    <div className="space-y-3 text-sm">
      <form className="flex gap-2" onSubmit={async (e)=>{e.preventDefault();
        const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
        if (!filters || !filters.area || !message.trim()) return;
        await fetch(`${API_BASE}/api/ops/messages`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ area: filters.area, content: message })});
        setMessage('');
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('filters-applied'));
      }}>
        <input placeholder="Send message to operators / adjoining sections" value={message} onChange={e=>setMessage(e.target.value)} className="flex-1 border rounded px-3 py-2" />
        <button className="px-4 py-2 rounded bg-gray-800 hover:bg-black text-white text-sm">Send</button>
      </form>
      <ul className="space-y-2 max-h-64 overflow-auto">
        {items.map((m:any)=> (
          <li key={m.id} className="p-2 rounded bg-gray-50">
            <div className="text-xs text-gray-600">{new Date(m.created_at).toLocaleString()}</div>
            <div>{m.content}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SectionStatus() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    const load = async () => {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) { setItems([]); return; }
      const qs = new URLSearchParams({ area: filters.area }).toString();
      const r = await fetch(`${API_BASE}/api/ops/sections?` + qs);
      const body = await r.json();
      setItems(body.sections || []);
    };
    load();
    const onFilters = () => load();
    if (typeof window !== 'undefined') window.addEventListener('filters-applied', onFilters);
    const iv = setInterval(load, 15000);
    return () => { if (typeof window !== 'undefined') window.removeEventListener('filters-applied', onFilters); clearInterval(iv); };
  }, []);
  return (
    <div className="overflow-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-left text-gray-600">
            <th className="py-1 pr-4">From</th>
            <th className="py-1 pr-4">To</th>
            <th className="py-1 pr-4">Capacity</th>
            <th className="py-1 pr-4">Status</th>
            <th className="py-1 pr-4">Trains</th>
          </tr>
        </thead>
        <tbody>
          {items.map((s:any, i:number)=> (
            <tr key={i} className="border-t">
              <td className="py-1 pr-4">{s.from}</td>
              <td className="py-1 pr-4">{s.to}</td>
              <td className="py-1 pr-4">{s.capacity}</td>
              <td className="py-1 pr-4">
                <span className={`px-2 py-0.5 rounded text-xs ${s.status==='blocked'?'bg-red-100 text-red-700':s.status==='occupied'?'bg-yellow-100 text-yellow-700':s.status==='restricted'?'bg-orange-100 text-orange-700':'bg-green-100 text-green-700'}`}>{s.status}</span>
              </td>
              <td className="py-1 pr-4">{(s.trains||[]).map((t:any)=>t.name).join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Home() {
  const [analysis, setAnalysis] = useState<any>(null);
  const [area, setArea] = useState<string>('');
  const [routes, setRoutes] = useState<any[]>([]);
  const [station, setStation] = useState<string>('');
  const [areas, setAreas] = useState<string[]>([]);

  // Load all areas once (for selector) from DB-derived routes
  useEffect(() => {
    fetch(`${API_BASE}/api/ai/routes`)
      .then(r => r.json())
      .then(body => {
        const list: string[] = Array.isArray(body?.routes)
          ? body.routes
              .map((r: any) => (r?.area ?? r?.name))
              .filter((v: any): v is string => typeof v === 'string' && v.length > 0)
          : [];
        const uniq: string[] = Array.from(new Set<string>(list));
        setAreas(uniq);
      })
      .catch(() => setAreas([]));
  }, []);

  // Do not auto-load trains; wait until user applies filters
  useEffect(() => {
    setAnalysis(null);
  }, []);

  // Adopt saved area/station or first available area from DB
  useEffect(() => {
    if (!area && areas.length) {
      try {
        const savedArea = typeof window !== 'undefined' ? localStorage.getItem('controller_area') : '';
        const savedStation = typeof window !== 'undefined' ? localStorage.getItem('controller_station') : '';
        if (savedArea && areas.includes(savedArea)) setArea(savedArea);
        else setArea(areas[0]);
        if (savedStation) setStation(savedStation);
      } catch {}
    }
  }, [areas]);

  useEffect(() => {
    const url = `${API_BASE}/api/ai/routes?area=${encodeURIComponent(area)}`;
    fetch(url)
      .then(r => r.json())
      .then(body => setRoutes(body.routes || []))
      .catch(()=> setRoutes([]));
  }, [area]);

  return (
    <div>
      <section className="bg-gradient-to-r from-blue-700 via-blue-800 to-blue-900 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-12">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg">
              <div className="w-12 h-12 bg-blue-700 rounded-full flex items-center justify-center">
                <span className="text-white text-xl font-bold">IR</span>
              </div>
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-bold">Controller Dashboard</h1>
              <p className="text-white/90 mt-1 text-lg">AI-based Railway DSS — Real-time timeline, recommendations, and what-if analysis</p>
            </div>
          </div>
        </div>
      </section>

      <section id="dashboard" className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 -mt-6">
        <div className="bg-white rounded-lg shadow-lg p-4 lg:col-span-3">
          <div className="flex flex-col md:flex-row gap-4 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700">Controller Area</label>
              <select value={area} onChange={(e)=>setArea(e.target.value)} className="mt-1 w-full border rounded px-3 py-2">
                <option value="">Select area</option>
                {areas.map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700">Station (optional)</label>
              <select value={station} onChange={(e)=>setStation(e.target.value)} className="mt-1 w-full border rounded px-3 py-2">
                <option value="">All Stations</option>
                {routes.flatMap(r=>r.stations).map((s: string)=> <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700">Routes in Area</label>
              <div className="mt-1 text-sm text-gray-700">
                {(routes||[]).map(r => (
                  <div key={r.id} className="py-1">
                    <span className="font-semibold">{r.name}</span>
                    <div className="text-gray-600">{r.stations.join(' → ')}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-end gap-2">
              <button onClick={()=>{
                (window as any).__areaStation__ = { area, station };
                try { if (typeof window !== 'undefined') { localStorage.setItem('controller_area', area || ''); localStorage.setItem('controller_station', station || ''); } } catch {}
                // notify listeners (Timeline) to reload immediately
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new Event('filters-applied'));
                }
                fetch(`${API_BASE}/api/ai/suggestions?area=${encodeURIComponent(area)}${station?`&station=${encodeURIComponent(station)}`:''}`)
                  .then(r=>r.json())
                  .then(setAnalysis)
                  .catch(()=>{});
              }} className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white">Apply Filter</button>
              <Link href="/schedule-builder" className="px-4 py-2 rounded-lg border border-blue-700 text-blue-700 hover:bg-blue-50">Schedule Builder</Link>
              <Link href="/train-tracker" className="px-4 py-2 rounded-lg border border-green-700 text-green-700 hover:bg-green-50">🚂 Track Trains</Link>
              {(() => {
                try {
                  const token = typeof window !== 'undefined' ? localStorage.getItem('railway_dss_token') : null;
                  if (token) {
                    const payload = JSON.parse(atob(token.split('.')[1]));
                    if (payload.role === 'admin') {
                      return <Link href="/admin" className="px-4 py-2 rounded-lg border border-red-700 text-red-700 hover:bg-red-50">Admin Panel</Link>;
                    }
                  }
                } catch {}
                return null;
              })()}
            </div>
          </div>
        </div>
        <div className="lg:col-span-2 bg-white rounded-lg shadow-lg border-l-4 border-green-500 p-4">
          <h2 className="text-xl font-semibold mb-3 text-gray-800 flex items-center gap-2">
            <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center">
              <span className="text-green-600 text-sm">🚂</span>
            </div>
            Train Timeline
          </h2>
          <Timeline />
        </div>
        <div className="bg-white rounded-lg shadow-lg border-l-4 border-emerald-500 p-4">
          <h2 className="text-xl font-semibold mb-3 text-gray-800 flex items-center gap-2">
            <div className="w-6 h-6 bg-emerald-100 rounded-full flex items-center justify-center">
              <span className="text-emerald-600 text-sm">🗺️</span>
            </div>
            Live Train Map (Where Is My Train)
          </h2>
          <TrainMap />

          {/* Section status panel */}
          <div className="mt-6">
            <h3 className="text-lg font-semibold mb-2 text-gray-800">Section Status</h3>
            <SectionStatus />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-lg border-l-4 border-blue-500 p-4">
          <h2 className="text-xl font-semibold mb-3 text-gray-800 flex items-center gap-2">
            <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center">
              <span className="text-blue-600 text-sm">⚡</span>
            </div>
            AI Recommendations
          </h2>
          <ul className="space-y-3 text-sm">
            {(analysis?.suggestions || []).map((s: any, i: number) => (
              <li key={i} className={`p-3 rounded-lg border-l-4 ${s.status === 'HOLD' ? 'bg-blue-50 border-blue-400 text-blue-800' : s.status === 'WARNING' ? 'bg-yellow-50 border-yellow-400 text-yellow-800' : 'bg-green-50 border-green-400 text-green-800'}`}>
                <div className="font-semibold flex items-center gap-2 justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${s.status === 'HOLD' ? 'bg-blue-500' : s.status === 'WARNING' ? 'bg-yellow-500' : 'bg-green-500'}`}></span>
                    {s.train}: {s.status}
                  </div>
                  {s.status === 'HOLD' ? (
                    <button
                      onClick={async ()=>{
                        const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
                        if (!filters || !filters.area) return;
                        // Apply a small delay to the yielding train to resolve HOLD
                        await fetch(`${API_BASE}/api/ops/overrides/adjust-train`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ train_id: s.train_id || null, delay_minutes: 5 })
                        });
                        if (typeof window !== 'undefined') window.dispatchEvent(new Event('filters-applied'));
                      }}
                      className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs"
                    >Apply 5m Delay</button>
                  ) : null}
                </div>
                {s.reason ? <div className="text-gray-600 mt-1 text-xs">Why: {s.reason}</div> : null}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="whatif" className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow-lg border-l-4 border-cyan-500 p-4 lg:col-span-1">
          <h2 className="text-xl font-semibold mb-3 text-gray-800 flex items-center gap-2">
            <div className="w-6 h-6 bg-cyan-100 rounded-full flex items-center justify-center">
              <span className="text-cyan-600 text-sm">🔬</span>
            </div>
            What-if Simulation
          </h2>
          <WhatIfForm />
        </div>
        <div className="bg-white rounded-lg shadow-lg border-l-4 border-indigo-500 p-4 lg:col-span-2">
          <h2 className="text-xl font-semibold mb-3 text-gray-800 flex items-center gap-2">
            <div className="w-6 h-6 bg-indigo-100 rounded-full flex items-center justify-center">
              <span className="text-indigo-600 text-sm">📊</span>
            </div>
            Analysis Results
          </h2>
          <AnalysisPanel />
        </div>
      </section>

      <section className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow-lg border-l-4 border-amber-500 p-4">
          <h2 className="text-xl font-semibold mb-3 text-gray-800 flex items-center gap-2">
            <div className="w-6 h-6 bg-amber-100 rounded-full flex items-center justify-center">
              <span className="text-amber-600 text-sm">🚨</span>
            </div>
            Alerts & Notifications
          </h2>
          <AlertsPanel />
        </div>
        <div className="bg-white rounded-lg shadow-lg border-l-4 border-teal-500 p-4">
          <h2 className="text-xl font-semibold mb-3 text-gray-800 flex items-center gap-2">
            <div className="w-6 h-6 bg-teal-100 rounded-full flex items-center justify-center">
              <span className="text-teal-600 text-sm">📈</span>
            </div>
            Key Metrics
          </h2>
          <MetricsPanel />
        </div>
        <div className="bg-white rounded-lg shadow-lg border-l-4 border-rose-500 p-4">
          <h2 className="text-xl font-semibold mb-3 text-gray-800 flex items-center gap-2">
            <div className="w-6 h-6 bg-rose-100 rounded-full flex items-center justify-center">
              <span className="text-rose-600 text-sm">🛠️</span>
            </div>
            Manual Override
          </h2>
          <ManualOverride />
        </div>
      </section>

      {/* Floating Feedback widget */}
      <FeedbackWidget />

    </div>
  );
}
function WhatIfForm() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [baseTrains, setBaseTrains] = useState<any[]>([]);
  const [schedulesByTrain, setSchedulesByTrain] = useState<Record<number, any[]>>({});
  const [loadingTrainId, setLoadingTrainId] = useState<number | null>(null);

  async function runWhatIf(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    try {
      // Require current filtered trains as base; if none, send empty and let backend return 400
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) {
        setResult({ error: 'Please apply filters first' });
        setLoading(false);
        return;
      }
      const qs = new URLSearchParams(filters).toString();
      const baseResp = await fetch(`${API_BASE}/api/ai/suggestions` + (qs ? ('?' + qs) : ''));
      const base = await baseResp.json();
      const trains = Array.isArray(base?.trains) ? base.trains : [];
      setBaseTrains(trains);

      const r = await fetch(`${API_BASE}/api/ai/what-if`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trains, changes: [] }),
      });
      const body = await r.json();
      setResult(body);
    } finally {
      setLoading(false);
    }
  }

  async function loadSchedules(trainId: number) {
    try {
      setLoadingTrainId(trainId);
      const r = await fetch(`${API_BASE}/api/ai/schedules?train_id=${encodeURIComponent(String(trainId))}`);
      const body = await r.json();
      const next = { ...schedulesByTrain };
      next[trainId] = body.schedules || [];
      setSchedulesByTrain(next);
    } finally {
      setLoadingTrainId(null);
    }
  }

  function fmt(min?: number) {
    if (!Number.isFinite(min)) return '-';
    const m = Number(min);
    const hh = Math.floor(m / 60);
    const mm = m % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  return (
    <div>
      <form onSubmit={runWhatIf} className="space-y-3">
        <div className="text-sm text-gray-600">Runs with current filtered trains. No defaults or mock data.</div>
        <button disabled={loading} className="px-6 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium disabled:opacity-50 transition-colors shadow-md">
          {loading ? 'Running…' : 'Run Simulation'}
        </button>
      </form>

      {baseTrains.length ? (
        <div className="mt-4 text-sm">
          <div className="font-semibold mb-2">Trains in scope (from database)</div>
          <div className="overflow-auto border rounded">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-600">
                  <th className="py-2 px-3">ID</th>
                  <th className="py-2 px-3">Name</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Window</th>
                  <th className="py-2 px-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {baseTrains.map((t: any) => (
                  <tr key={t.id || t.name} className="border-t">
                    <td className="py-2 px-3">{t.id ?? '-'}</td>
                    <td className="py-2 px-3">{t.name}</td>
                    <td className="py-2 px-3">{t.type || '-'}</td>
                    <td className="py-2 px-3">{fmt(t.start)}–{fmt(t.end)}</td>
                    <td className="py-2 px-3">
                      {t.id ? (
                        <button
                          type="button"
                          onClick={()=>loadSchedules(t.id)}
                          className="px-3 py-1 rounded border text-gray-700 hover:bg-gray-50"
                          disabled={loadingTrainId === t.id}
                        >{loadingTrainId === t.id ? 'Loading…' : 'View schedule'}</button>
                      ) : (
                        <span className="text-gray-400">No ID</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Per-train schedules (lazy-loaded) */}
          {Object.entries(schedulesByTrain).map(([tid, rows]) => (
            <div key={tid} className="mt-3">
              <div className="font-medium">Train #{tid} — Schedule</div>
              <ul className="list-disc pl-5">
                {(rows as any[]).map((s, i) => (
                  <li key={i}>
                    {s.station_name || s.station_id}: {s.arrival_time || '-'} → {s.departure_time || '-'}
                    {s.platform_id ? ` (platform ${s.platform_id})` : ''}
                  </li>
                ))}
                {(!rows || (rows as any[]).length === 0) ? <li className="text-gray-500">No schedule rows.</li> : null}
              </ul>
            </div>
          ))}
        </div>
      ) : null}

      {result ? (
        <div className="mt-4 text-sm">
          <div className="font-semibold">Conflicts:</div>
          <ul className="list-disc pl-5">
              {(result.conflicts || []).map((c: any, i: number) => (
                <li key={i}>{c.a} vs {c.b} — priority given to: {c.priorityFor}</li>
            ))}
          </ul>
          <div className="mt-2">Total delay: <span className="font-semibold">{result.metrics?.totalDelay ?? 0} min</span></div>
        </div>
      ) : null}
    </div>
  );
}

function AnalysisPanel() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  async function runAnalysis() {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/ai/analysis`, { method: 'POST' });
      const body = await r.json();
      setData(body);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button onClick={runAnalysis} disabled={loading} className="px-6 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium disabled:opacity-50 transition-colors shadow-md">
        {loading ? 'Analyzing…' : 'Run Analysis'}
      </button>
      {data ? (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="font-semibold">Precedence</div>
            <ul className="list-disc pl-5">
              {(data.precedence || []).map((p: any) => (
                <li key={p.name}>#{p.rank} — {p.name} ({p.type})</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="font-semibold">Conflicts</div>
            <ul className="list-disc pl-5">
              {(data.conflicts || []).map((c: any, i: number) => (
                <li key={i}>{c.a} vs {c.b} — priority given to: {c.priorityFor}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// Floating Feedback / Complaint widget matching current theme
function FeedbackWidget() {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('Complaint');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const submitFeedback = async () => {
    if (!message.trim()) return;
    setSubmitting(true);
    try {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      const area = filters?.area || '';
      
      await fetch(`${API_BASE}/api/complaints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          subject: subject.trim() || null,
          message: message.trim(),
          contact: contact.trim() || null,
          area: area || null
        })
      });
      setSent(true);
      setSubject(''); setMessage(''); setContact('');
      setTimeout(()=>{ setOpen(false); setSent(false); }, 1200);
    } catch (error) {
      console.error('Failed to submit complaint:', error);
      // Still show success to user to avoid confusion
      setSent(true);
      setTimeout(()=>{ setOpen(false); setSent(false); }, 1200);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        onClick={()=>setOpen(true)}
        aria-label="Feedback"
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-lg flex items-center justify-center text-2xl"
        title="Feedback / Complaint"
      >💬</button>

      {open ? (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={()=>setOpen(false)}></div>
          <div className="absolute inset-0 flex items-end md:items-center md:justify-center">
            <div className="w-full md:w-[520px] bg-white rounded-t-2xl md:rounded-2xl shadow-xl overflow-hidden">
              <div className="bg-gradient-to-r from-blue-700 via-blue-800 to-blue-900 text-white p-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">💬</div>
                  <div>
                    <div className="font-semibold">Feedback & Complaints</div>
                    <div className="text-white/80 text-xs">Help us improve the Railway DSS</div>
                  </div>
                </div>
                <button onClick={()=>setOpen(false)} className="text-white/90 hover:text-white text-xl">×</button>
              </div>

              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-600">Category</label>
                    <select value={category} onChange={e=>setCategory(e.target.value)} className="mt-1 w-full border rounded px-3 py-2">
                      <option>Complaint</option>
                      <option>Feedback</option>
                      <option>Suggestion</option>
                      <option>Bug Report</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600">Subject</label>
                    <input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Short title" className="mt-1 w-full border rounded px-3 py-2" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-gray-600">Message</label>
                  <textarea value={message} onChange={e=>setMessage(e.target.value)} rows={5} placeholder="Describe your issue or feedback" className="mt-1 w-full border rounded px-3 py-2" />
                </div>
                <div>
                  <label className="block text-xs text-gray-600">Contact (optional)</label>
                  <input value={contact} onChange={e=>setContact(e.target.value)} placeholder="Email / Phone" className="mt-1 w-full border rounded px-3 py-2" />
                </div>
              </div>

              <div className="p-4 flex items-center justify-between bg-gray-50">
                {sent ? <div className="text-green-700 text-sm">Thanks! Sent successfully.</div> : <div className="text-gray-500 text-xs">Area: {(typeof window !== 'undefined' && (window as any).__areaStation__?.area) || 'not set'}</div>}
                <div className="flex gap-2">
                  <button onClick={()=>setOpen(false)} className="px-4 py-2 rounded border text-gray-700 bg-white hover:bg-gray-50">Cancel</button>
                  <button disabled={submitting || !message.trim()} onClick={submitFeedback} className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">{submitting? 'Sending…' : 'Submit'}</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}


