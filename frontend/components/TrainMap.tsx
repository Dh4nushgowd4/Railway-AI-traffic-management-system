import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import MobileTrainTracker from './MobileTrainTracker';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || '';

// Very lightweight SVG map without extra deps.
// It shows a schematic line with station ticks and train markers positioned by progress.
// Data source: same suggestions endpoint used by Timeline. No real GPS, but gives live-ish view.

function useTrains(area?: string, station?: string) {
  const [data, setData] = useState<{ trains: any[]; suggestions: any[] }>({ trains: [], suggestions: [] });

  useEffect(() => {
    let mounted = true;

    const load = () => {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) { if (mounted) setData({ trains: [], suggestions: [] }); return; }
      const qs = new URLSearchParams(filters).toString();
      fetch(`${API_BASE}/api/ai/suggestions` + (qs ? ('?' + qs) : ''))
        .then(r => r.json())
        .then(d => { if (mounted) setData(d); })
        .catch(() => {});
    };

    load();
    const iv = setInterval(load, 15000);

    const onFilters = () => load();
    if (typeof window !== 'undefined') window.addEventListener('filters-applied', onFilters);

    return () => {
      mounted = false;
      clearInterval(iv);
      if (typeof window !== 'undefined') window.removeEventListener('filters-applied', onFilters);
    };
  }, [area, station]);

  return data;
}

export default function TrainMap() {
  const [now, setNow] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const iv = setInterval(() => {
      const d = new Date();
      setNow(d.getHours() * 60 + d.getMinutes());
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  const { trains } = useTrains();

  // Stations derived from backend routes; empty until filters applied
  const [stations, setStations] = useState<string[]>([]);

  useEffect(() => {
    const loadStations = () => {
      const filters: any = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (!filters || !filters.area) { setStations([]); return; }
      const url = `${API_BASE}/api/ai/routes?area=${encodeURIComponent(filters.area)}`;
      fetch(url)
        .then(r => r.json())
        .then(body => setStations((body.routes?.[0]?.stations) || []))
        .catch(() => setStations([]));
    };

    loadStations();
    const onFilters = () => loadStations();
    if (typeof window !== 'undefined') window.addEventListener('filters-applied', onFilters);
    return () => { if (typeof window !== 'undefined') window.removeEventListener('filters-applied', onFilters); };
  }, []);

  // Map geometry
  const width = 600;
  const height = 260;
  const padding = 40;
  const lineY = 120;

  const lineStartX = padding;
  const lineEndX = width - padding;

  // Compute train positions along the line by time progress
  const markers = (trains || []).map(t => {
    const start = t.start;
    const end = t.end;
    const clamped = Math.max(start, Math.min(now, end));
    const progress = end > start ? (clamped - start) / (end - start) : 0;
    const x = lineStartX + progress * (lineEndX - lineStartX);
    const status = t.status || 'PROCEED';
    let color = '#16a34a';
    if (status === 'HOLD') color = '#dc2626';
    if (status === 'WARNING') color = '#eab308';
    return { name: t.name, x, color };
  });

  return (
    <div className="space-y-4">
      <div className="bg-white p-2 rounded">
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="260">
          {/* Main line */}
          <line x1={lineStartX} y1={lineY} x2={lineEndX} y2={lineY} stroke="#334155" strokeWidth={4} />

          {/* Stations */}
          {stations.map((s, i) => {
            const tx = lineStartX + i * ((lineEndX - lineStartX) / (stations.length - 1));
            return (
              <g key={s}>
                <circle cx={tx} cy={lineY} r={5} fill="#0ea5e9" stroke="#fff" strokeWidth={2} />
                <text x={tx} y={lineY + 20} textAnchor="middle" fontSize="12" fill="#475569">{s}</text>
              </g>
            );
          })}

          {/* Trains */}
          {markers.map((m, i) => (
            <g key={i}>
              <circle cx={m.x} cy={lineY} r={8} fill={m.color} stroke="#fff" strokeWidth={2} />
              <text x={m.x} y={lineY - 12} textAnchor="middle" fontSize="12" fill="#0f172a">{m.name}</text>
            </g>
          ))}

          {/* Legend */}
          <g transform={`translate(${padding}, ${height - 30})`}>
            <circle cx={0} cy={0} r={6} fill="#16a34a" /><text x={10} y={4} fontSize="12">Proceed</text>
            <circle cx={90} cy={0} r={6} fill="#eab308" /><text x={100} y={4} fontSize="12">Warning</text>
            <circle cx={180} cy={0} r={6} fill="#dc2626" /><text x={190} y={4} fontSize="12">Hold</text>
          </g>
        </svg>
        <div className="text-xs text-gray-500 mt-1">Schematic map for visualization. Updates live every 15s.</div>
      </div>
      
      {/* Live Train Tracking */}
      <div className="bg-gray-50 rounded-lg p-3">
        <div className="flex justify-between items-center mb-3">
          <h4 className="font-medium text-sm">Live Train Positions</h4>
          <Link href="/train-tracker/" className="text-blue-600 text-xs hover:underline">
            Full Tracker →
          </Link>
        </div>
        <MobileTrainTracker />
      </div>
    </div>
  );
}