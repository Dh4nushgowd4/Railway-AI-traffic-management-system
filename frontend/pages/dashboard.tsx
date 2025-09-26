import { useEffect, useState } from 'react';
import Timeline from '../components/Timeline';
import TrainMap from '../components/TrainMap';
import ControlRoom from '../components/ControlRoom';
import FreightOperations from '../components/FreightOperations';
import FilterPanel from '../components/FilterPanel';
import AnalysisPanel from '../components/AnalysisPanel';
import { apiGet } from '../utils/api';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || '';

export default function DashboardPage() {
  const [view, setView] = useState<string>('timeline');
  const [filters, setFilters] = useState<any>(null);
  const [routes, setRoutes] = useState<any[]>([]);
  const [trains, setTrains] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Handle filter application
  const handleFilterApplied = async (newFilters: { area: string; station?: string }) => {
    setFilters(newFilters);
    setLoading(true);
    setError(null);
    
    try {
      // Build query parameters
      const params = new URLSearchParams();
      params.append('area', newFilters.area);
      if (newFilters.station) {
        params.append('station', newFilters.station);
      }
      
      // Fetch routes and trains based on filters
      const data = await apiGet(`/api/routes?${params.toString()}`);
      
      if (data) {
        setRoutes((data as any).routes || []);
        setTrains((data as any).trains || []);
      } else {
        setError('Error loading routes');
      }
    } catch (err) {
      console.error('Error fetching routes:', err);
      setError('Error loading routes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Load initial filters from window if available
    const initialFilters = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
    if (initialFilters) {
      setFilters(initialFilters);
      handleFilterApplied(initialFilters);
    }

    // Listen for filter changes
    const onFilters = () => {
      const updatedFilters = (typeof window !== 'undefined' && (window as any).__areaStation__) || null;
      if (updatedFilters) {
        setFilters(updatedFilters);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('filters-applied', onFilters);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('filters-applied', onFilters);
      }
    };
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* Filter Panel */}
      <FilterPanel onFilterApplied={handleFilterApplied} />
      
      {/* View Selector */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => setView('timeline')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              view === 'timeline'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            Timeline View
          </button>
          <button
            onClick={() => setView('map')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              view === 'map'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            Network Map
          </button>
          <button
            onClick={() => setView('control')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              view === 'control'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            Control Room
          </button>
          <button
            onClick={() => setView('freight')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              view === 'freight'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            Freight Operations
          </button>
          <button
            onClick={() => setView('analysis')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              view === 'analysis'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            Analysis
          </button>
        </div>

        {/* Area/Station Filter Display */}
        <div className="flex items-center space-x-4">
          {filters && (
            <div className="text-sm text-gray-600">
              Showing data for: <span className="font-medium">{filters.area}</span>
              {filters.station && (
                <> - <span className="font-medium">{filters.station}</span></>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Routes in Area Section */}
      {filters && (
        <div className="bg-white p-4 rounded-lg shadow mb-6">
          <h2 className="text-lg font-semibold mb-4">Routes in Area</h2>
          
          {loading ? (
            <div className="text-center py-4">Loading routes...</div>
          ) : error ? (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-2 rounded">
              {error}
            </div>
          ) : routes.length === 0 ? (
            <div className="text-center py-4 text-gray-500">No routes found</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {routes.map((route) => (
                <div key={route.id} className="border rounded-lg p-4 hover:bg-gray-50">
                  <h3 className="font-medium">{route.name}</h3>
                  <div className="text-sm text-gray-600 mt-1">
                    {route.from} → {route.to}
                  </div>
                  <div className="text-sm mt-2">
                    <span className={`inline-block px-2 py-1 rounded-full text-xs ${
                      route.status === 'normal' ? 'bg-green-100 text-green-800' : 
                      route.status === 'congested' ? 'bg-yellow-100 text-yellow-800' : 
                      'bg-red-100 text-red-800'
                    }`}>
                      {route.status.charAt(0).toUpperCase() + route.status.slice(1)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <div className="space-y-6">
        {view === 'timeline' && <Timeline trains={trains} routes={routes} />}

        {view === 'map' && <TrainMap trains={trains} />}
        {view === 'control' && <ControlRoom />}
        {view === 'freight' && <FreightOperations />}
        {view === 'analysis' && <AnalysisPanel trains={trains} routes={routes} />}
      </div>

      {/* Status Panel */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-2">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                <span>System Normal</span>
              </div>
              <div>|</div>
              <div>Last Updated: {new Date().toLocaleTimeString()}</div>
            </div>
            <div className="text-blue-600">
              Indian Railways Decision Support System - Demo Mode
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}