import { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../utils/api';

interface TrainResp { id: number; name: string }
interface StationResp { stations: { id: number; name: string; code: string; area: string }[] }
interface ScheduleListResp { schedules: { id: number; station_name: string; station_code: string; area: string; arrival_time: string | null; departure_time: string | null }[] }

export default function ScheduleBuilderPage() {
  const [area, setArea] = useState('');
  // Prefill area from Controller selection to keep data in sync and DB-driven
  useEffect(() => {
    if (!area && typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('controller_area') || '';
        if (saved) setArea(saved);
      } catch {}
    }
  }, [area]);

  const [stations, setStations] = useState<StationResp['stations']>([]);

  // Station form
  const [stationName, setStationName] = useState('');
  const [stationCode, setStationCode] = useState('');
  const [stationTracks, setStationTracks] = useState<number>(2);

  // Train form
  const [trainName, setTrainName] = useState('');
  const [trainType, setTrainType] = useState('Express');
  const [trainPriority, setTrainPriority] = useState<number>(3);
  const [trainId, setTrainId] = useState<number | null>(null);

  // Schedule form
  const [schedStationCode, setSchedStationCode] = useState('');
  const [arrival, setArrival] = useState('');
  const [departure, setDeparture] = useState('');

  const [scheduleList, setScheduleList] = useState<ScheduleListResp['schedules']>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStations = async () => {
      try {
        const params = area ? `?area=${encodeURIComponent(area)}` : '';
        const r = await apiGet(`/api/stations${params}`);
        if (!r.ok) return;
        const data: StationResp = await r.json();
        setStations(data.stations || []);
      } catch {}
    };
    fetchStations();
  }, [area]);

  const createStation = async () => {
    setBusy(true); setError(null);
    
    // Debug logging
    console.log('Create Station Debug:', {
      name: stationName,
      code: stationCode,
      area: area,
      num_tracks: stationTracks,
      nameLength: stationName.length,
      codeLength: stationCode.length
    });
    
    // Client-side validation
    if (!stationName.trim() || !stationCode.trim()) {
      setError('Please fill in both Station Name and Code fields');
      setBusy(false);
      return;
    }
    
    try {
      // Direct fetch for debugging
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';
      const payload = {
        name: stationName.trim(),
        code: stationCode.trim(),
        area: area.trim() || null,
        num_tracks: stationTracks
      };
      
      console.log('Direct fetch debug:', {
        url: `${backendUrl}/api/stations`,
        payload,
        payloadString: JSON.stringify(payload)
      });
      
      const r = await fetch(`${backendUrl}/api/stations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });
      // Try to extract detailed error from response
      const text = await r.text();
      if (!r.ok) {
        let detail = '';
        try { const jb = JSON.parse(text); detail = jb?.error || text; } catch { detail = text; }
        throw new Error(`Create station failed (${r.status}): ${detail || 'unknown error'}`);
      }
      // Success path
      setStationName(''); setStationCode('');
      // Refresh stations
      const params = area ? `?area=${encodeURIComponent(area)}` : '';
      const rr = await apiGet(`/api/stations${params}`);
      const data: StationResp = await rr.json();
      setStations(data.stations || []);
    } catch (e: any) {
      setError(e?.message || 'Error');
    } finally { setBusy(false); }
  };

  const createTrain = async () => {
    setBusy(true); setError(null);
    try {
      const r = await apiPost('/api/trains', {
        name: trainName,
        type: trainType,
        priority: trainPriority
      });
      const data: TrainResp = await r.json();
      if (!r.ok || !data?.id) throw new Error('Failed to create train');
      setTrainId(data.id);
    } catch (e: any) {
      setError(e?.message || 'Error');
    } finally { setBusy(false); }
  };

  const addScheduleRow = async () => {
    if (!trainId) { setError('Create a train first'); return; }
    setBusy(true); setError(null);
    try {
      const r = await apiPost('/api/schedules', {
        train_id: trainId,
        station_code: schedStationCode,
        arrival_time: arrival || null,
        departure_time: departure || null
      });
      if (!r.ok) throw new Error('Failed to add schedule');
      setSchedStationCode(''); setArrival(''); setDeparture('');
      await refreshScheduleList();
    } catch (e: any) {
      setError(e?.message || 'Error');
    } finally { setBusy(false); }
  };

  const refreshScheduleList = async () => {
    if (!trainId) return;
    try {
      const r = await apiGet(`/api/schedules/list?train_id=${trainId}`);
      if (!r.ok) return;
      const data: ScheduleListResp = await r.json();
      setScheduleList(data.schedules || []);
    } catch {}
  };

  useEffect(() => { refreshScheduleList(); }, [trainId]);

  return (
    <div className="p-6 space-y-8">
      <h1 className="text-2xl font-bold">Schedule Builder</h1>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">1) Stations</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-sm">Area</label>
            <input className="border p-2 w-full" value={area} onChange={e=>setArea(e.target.value)} placeholder="central" />
          </div>
          <div>
            <label className="block text-sm">Station Name</label>
            <input className="border p-2 w-full" value={stationName} onChange={e=>setStationName(e.target.value)} placeholder="Alpha" />
          </div>
          <div>
            <label className="block text-sm">Code</label>
            <input className="border p-2 w-full" value={stationCode} onChange={e=>setStationCode(e.target.value)} placeholder="ALP" />
          </div>
          <div>
            <label className="block text-sm">Tracks</label>
            <input type="number" min={1} className="border p-2 w-full" value={stationTracks} onChange={e=>setStationTracks(Number(e.target.value)||1)} />
          </div>
          <button className="bg-blue-600 text-white p-2 rounded" onClick={createStation} disabled={busy}>Add/Update Station</button>
        </div>
        <div className="text-sm text-gray-600">Known stations in area: {stations.map(s=>`${s.name} (${s.code})`).join(', ') || 'none'}</div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">2) Train</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-sm">Name</label>
            <input className="border p-2 w-full" value={trainName} onChange={e=>setTrainName(e.target.value)} placeholder="T1" />
          </div>
          <div>
            <label className="block text-sm">Type</label>
            <select className="border p-2 w-full" value={trainType} onChange={e=>setTrainType(e.target.value)}>
              <option>Express</option>
              <option>Local</option>
              <option>Freight</option>
            </select>
          </div>
          <div>
            <label className="block text-sm">Priority</label>
            <input type="number" min={1} max={3} className="border p-2 w-full" value={trainPriority} onChange={e=>setTrainPriority(Number(e.target.value)||2)} />
          </div>
          <button className="bg-green-600 text-white p-2 rounded" onClick={createTrain} disabled={busy}>Create/Select Train</button>
          {trainId && <div className="text-sm">Train ID: <span className="font-mono">{trainId}</span></div>}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">3) Add Schedule Row</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-sm">Station Code</label>
            <input className="border p-2 w-full" value={schedStationCode} onChange={e=>setSchedStationCode(e.target.value)} placeholder="ALP" />
          </div>
          <div>
            <label className="block text-sm">Arrival (HH:MM)</label>
            <input className="border p-2 w-full" value={arrival} onChange={e=>setArrival(e.target.value)} placeholder="10:00" />
          </div>
          <div>
            <label className="block text-sm">Departure (HH:MM)</label>
            <input className="border p-2 w-full" value={departure} onChange={e=>setDeparture(e.target.value)} placeholder="10:05" />
          </div>
          <button className="bg-purple-600 text-white p-2 rounded" onClick={addScheduleRow} disabled={busy || !trainId}>Add Row</button>
          <button className="border p-2 rounded" onClick={refreshScheduleList} disabled={!trainId}>Refresh</button>
        </div>
        <div>
          <h3 className="font-semibold">Current Schedule</h3>
          {scheduleList.length === 0 && <div className="text-sm text-gray-600">No rows yet.</div>}
          <ul className="space-y-1">
            {scheduleList.map((s) => (
              <li key={s.id} className="text-sm">
                <span className="font-mono">{s.station_code}</span> — {s.station_name} [{s.area}] | Arr: {s.arrival_time || '-'} | Dep: {s.departure_time || '-'}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {error && <div className="text-red-600">{error}</div>}
    </div>
  );
}