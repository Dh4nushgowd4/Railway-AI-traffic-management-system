import { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ReferenceLine, ReferenceDot } from 'recharts';

interface Train {
  id: number;
  name: string;
  from: string;
  to: string;
  departureTime: string;
  arrivalTime: string;
  status: string;
  stops: {
    station: string;
    time: string;
    status: string;
  }[];
}

interface TimelineProps {
  trains?: Train[];
  routes?: any[];
}

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || '';

function formatTime(minutes) {
  const hours = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  return `${String(hours).padStart(2,'0')}:${String(mins).padStart(2,'0')}`;
}

export default function Timeline({ trains: propTrains, routes: propRoutes }: TimelineProps) {
  const [data, setData] = useState({ trains: [], suggestions: [] });
  const [now, setNow] = useState(0);
  
  // Use provided props if available
  useEffect(() => {
    if (propTrains && propTrains.length > 0) {
      setData(prev => ({ ...prev, trains: propTrains }));
    }
  }, [propTrains]);

  useEffect(() => {
    let mounted = true;

    const load = () => {
      const filters = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      // Do not fetch until filters are set via Apply Filter
      if (!filters || !filters.area) { if (mounted) setData({ trains: [], suggestions: [] }); return; }
      const qs = new URLSearchParams(filters).toString();
      fetch(`${API_BASE}/api/ai/suggestions` + (qs ? ('?' + qs) : ''))
        .then(r => r.json())
        .then(d => { if (mounted) setData(d); })
        .catch(console.error);
    };

    const upd = () => { const d = new Date(); setNow(d.getHours()*60 + d.getMinutes()); };

    // Handle real-time updates
    const onScheduleUpdate = (event: CustomEvent) => {
      if (mounted) {
        const newSchedule = event.detail;
        setData(prev => ({
          ...prev,
          trains: prev.trains.map(t => {
            const update = newSchedule.find((s: any) => s.trainId === t.id);
            if (update) {
              return {
                ...t,
                start: update.arrival,
                end: update.departure,
                platformInfo: update.platform,
                status: update.status
              };
            }
            return t;
          })
        }));
      }
    };

    const onTrainUpdate = (event: CustomEvent) => {
      if (mounted) {
        const update = event.detail;
        setData(prev => ({
          ...prev,
          trains: prev.trains.map(t => 
            t.id === update.trainId ? { ...t, ...update } : t
          )
        }));
      }
    };

    const onMaintenanceUpdate = (event: CustomEvent) => {
      if (mounted) {
        const maintenance = event.detail;
        setData(prev => ({
          ...prev,
          trains: prev.trains.map(t => {
            if (maintenance.affectedTrains.includes(t.id)) {
              return { ...t, maintenance: true, status: 'MAINTENANCE' };
            }
            return t;
          })
        }));
      }
    };

    // initial
    upd();
    load();

    // timers
    const ivNow = setInterval(upd, 1000);
    const ivData = setInterval(load, 15000); // refresh data every 15s

    // react to filter changes and real-time updates
    if (typeof window !== 'undefined') {
      window.addEventListener('filters-applied', load);
      window.addEventListener('ir-schedule-updated', onScheduleUpdate as EventListener);
      window.addEventListener('ir-train-updated', onTrainUpdate as EventListener);
      window.addEventListener('ir-maintenance-updated', onMaintenanceUpdate as EventListener);
    }

    return () => {
      mounted = false;
      clearInterval(ivNow);
      clearInterval(ivData);
      if (typeof window !== 'undefined') {
        window.removeEventListener('filters-applied', load);
        window.removeEventListener('ir-schedule-updated', onScheduleUpdate as EventListener);
        window.removeEventListener('ir-train-updated', onTrainUpdate as EventListener);
        window.removeEventListener('ir-maintenance-updated', onMaintenanceUpdate as EventListener);
      }
    };
  }, []);

  const trains = (data.trains || []).map(t => {
    const start = t.start;
    const end = t.end;
    const duration = Math.max(0, (end - start));
    const pos = Math.max(start, Math.min(now, end));
    const delay = t.delay || 0;
    return { 
      name: t.name, 
      start, 
      end, 
      duration, 
      pos, 
      delay,
      status: (t.status || 'Proceed'),
      platformInfo: t.platform || t.assignedPlatform,
      maintenance: t.maintenance || false
    };
  });

  const minX = Math.min(...trains.map(t=>t.start), now-60);
  const maxX = Math.max(...trains.map(t=>t.end), now+60);

  return (
    <div className="bg-white p-4 rounded-lg shadow">
      <div className="flex justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-800">Train Timeline Control</h2>
        <div className="flex space-x-4">
          <div className="flex items-center">
            <div className="w-3 h-3 rounded-full bg-green-600 mr-2"></div>
            <span className="text-sm">Running</span>
          </div>
          <div className="flex items-center">
            <div className="w-3 h-3 rounded-full bg-yellow-500 mr-2"></div>
            <span className="text-sm">Delayed</span>
          </div>
          <div className="flex items-center">
            <div className="w-3 h-3 rounded-full bg-red-600 mr-2"></div>
            <span className="text-sm">Held</span>
          </div>
          <div className="flex items-center">
            <div className="w-3 h-3 rounded-full bg-blue-600 mr-2"></div>
            <span className="text-sm">Maintenance</span>
          </div>
        </div>
      </div>
      <div style={{ width: '100%', height: 420 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart layout="vertical" data={trains} margin={{ left: 150, right: 20, top: 20, bottom: 20 }}>
            <XAxis 
              type="number" 
              domain={[minX, maxX]} 
              tickFormatter={formatTime} 
              stroke="#374151"
              tick={{ fill: '#374151' }}
            />
            <YAxis 
              type="category" 
              dataKey="name" 
              width={150}
              stroke="#374151"
              tick={{ fill: '#374151' }}
              tickFormatter={(value) => {
                const train = trains.find(t => t.name === value);
                return `${value} ${train?.platformInfo ? `[P${train.platformInfo}]` : ''}`;
              }}
            />
            <Tooltip 
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const train = payload[0].payload;
                  return (
                    <div className="bg-white shadow-lg rounded-lg p-3 border border-gray-200">
                      <p className="font-semibold">{train.name}</p>
                      <p className="text-sm text-gray-600">Start: {formatTime(train.start)}</p>
                      <p className="text-sm text-gray-600">End: {formatTime(train.end)}</p>
                      {train.delay > 0 && (
                        <p className="text-sm text-yellow-600">Delayed by {train.delay} min</p>
                      )}
                      {train.platformInfo && (
                        <p className="text-sm text-blue-600">Platform: {train.platformInfo}</p>
                      )}
                      <p className="text-sm font-medium" style={{
                        color: train.status === 'HOLD' ? '#dc2626' : 
                               train.status === 'WARNING' ? '#eab308' : '#16a34a'
                      }}>
                        Status: {train.status}
                      </p>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Bar dataKey="duration" barSize={20}>
              {trains.map((entry, index) => {
                let color = '#16a34a'; // Running
                if (entry.status === 'HOLD') color = '#dc2626'; // Held
                if (entry.status === 'WARNING') color = '#eab308'; // Delayed
                if (entry.maintenance) color = '#2563eb'; // Maintenance
                return <Cell key={index} fill={color} />;
              })}
            </Bar>
            <ReferenceLine 
              x={now} 
              stroke="#2563eb" 
              strokeWidth={2}
              strokeDasharray="4 4" 
              label={{ 
                value: 'Current Time', 
                position: 'top', 
                fill: '#2563eb',
                fontSize: 12,
                fontWeight: 500 
              }} 
            />
            {trains.map((t, i) => (
              <ReferenceDot 
                key={`dot-${i}`} 
                x={t.pos} 
                y={t.name} 
                r={6} 
                fill={t.status === 'HOLD' ? '#dc2626' : t.status === 'WARNING' ? '#eab308' : '#16a34a'} 
                stroke="#fff"
                strokeWidth={2}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-4 px-4">
        <div className="text-sm text-gray-500">
          * Click on a train bar to see detailed information
        </div>
      </div>
    </div>
  );
}
