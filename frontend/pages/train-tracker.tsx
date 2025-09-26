import { useEffect, useState } from 'react';
import Head from 'next/head';
import { apiGet } from '../utils/api';

interface TrainPosition {
  trainId: number;
  trainName: string;
  trainNumber: string;
  currentLat: number;
  currentLon: number;
  speed: number;
  heading: number;
  lastStation: string;
  nextStation: string;
  distanceToNext: number;
  totalDistance: number;
  distanceCovered: number;
  delay: number;
  status: string;
  estimatedArrival: string;
  progress: number;
  route: Array<{
    station: string;
    lat: number;
    lon: number;
    time: string;
    distance: number;
  }>;
}

export default function TrainTracker() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTrain, setSelectedTrain] = useState<TrainPosition | null>(null);
  const [allTrains, setAllTrains] = useState<TrainPosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Fetch all trains on component mount
  useEffect(() => {
    fetchAllTrains();
    
    // Set up auto-refresh every 30 seconds
    const interval = setInterval(fetchAllTrains, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchAllTrains = async () => {
    try {
      const response = await apiGet('/api/live-location/trains');
      if (response.ok) {
        const data = await response.json();
        setAllTrains(data.trains || []);
        setLastUpdated(new Date());
        
        // Update selected train if it exists
        if (selectedTrain) {
          const updated = data.trains.find((t: TrainPosition) => t.trainId === selectedTrain.trainId);
          if (updated) {
            setSelectedTrain(updated);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching trains:', err);
    }
  };

  const searchTrains = async () => {
    if (!searchQuery.trim()) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const response = await apiGet(`/api/live-location/search?query=${encodeURIComponent(searchQuery)}`);
      
      if (response.ok) {
        const data = await response.json();
        if (data.results.length > 0) {
          setSelectedTrain(data.results[0]);
        } else {
          setError('No trains found matching your search');
        }
      } else {
        setError('Search failed. Please try again.');
      }
    } catch (err) {
      setError('Search error. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const selectTrain = (train: TrainPosition) => {
    setSelectedTrain(train);
    setError(null);
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'on time': return 'text-green-600 bg-green-50';
      case 'delayed': return 'text-red-600 bg-red-50';
      case 'early': return 'text-blue-600 bg-blue-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const formatTime = (time: Date) => {
    return time.toLocaleTimeString('en-IN', { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit'
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Head>
        <title>Where is my Train? - Railway DSS</title>
      </Head>

      {/* Header */}
      <header className="bg-blue-700 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <h1 className="text-2xl font-bold">🚂 Where is my Train?</h1>
          <p className="text-blue-100">Live train tracking and location updates</p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Search Section */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4">Find Your Train</h2>
          <div className="flex gap-4">
            <input
              type="text"
              placeholder="Enter train number or name (e.g., 12951, Mumbai Rajdhani)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && searchTrains()}
              className="flex-1 border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <button
              onClick={searchTrains}
              disabled={loading}
              className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Searching...' : 'Search'}
            </button>
          </div>
          {error && (
            <div className="mt-4 text-red-600 bg-red-50 p-3 rounded-lg">
              {error}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* All Trains List */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-md">
              <div className="p-4 border-b border-gray-200">
                <h3 className="text-lg font-semibold">Live Trains</h3>
                {lastUpdated && (
                  <p className="text-sm text-gray-500">
                    Updated: {formatTime(lastUpdated)}
                  </p>
                )}
              </div>
              <div className="max-h-96 overflow-y-auto">
                {allTrains.map((train) => (
                  <div
                    key={train.trainId}
                    onClick={() => selectTrain(train)}
                    className={`p-4 border-b border-gray-100 cursor-pointer hover:bg-gray-50 ${
                      selectedTrain?.trainId === train.trainId ? 'bg-blue-50 border-l-4 border-l-blue-500' : ''
                    }`}
                  >
                    <div className="font-medium">{train.trainName}</div>
                    <div className="text-sm text-gray-600">{train.trainNumber}</div>
                    <div className="flex justify-between items-center mt-2">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(train.status)}`}>
                        {train.status}
                      </span>
                      <span className="text-sm text-gray-500">{train.speed} km/h</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Train Details */}
          <div className="lg:col-span-2">
            {selectedTrain ? (
              <div className="space-y-6">
                {/* Train Info Card */}
                <div className="bg-white rounded-lg shadow-md p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h2 className="text-2xl font-bold">{selectedTrain.trainName}</h2>
                      <p className="text-lg text-gray-600">{selectedTrain.trainNumber}</p>
                    </div>
                    <span className={`px-4 py-2 rounded-full text-sm font-medium ${getStatusColor(selectedTrain.status)}`}>
                      {selectedTrain.status}
                      {selectedTrain.delay !== 0 && (
                        <span className="ml-1">
                          ({selectedTrain.delay > 0 ? '+' : ''}{selectedTrain.delay}min)
                        </span>
                      )}
                    </span>
                  </div>

                  {/* Live Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    <div className="text-center p-3 bg-gray-50 rounded-lg">
                      <div className="text-2xl font-bold text-blue-600">{selectedTrain.speed}</div>
                      <div className="text-sm text-gray-600">km/h</div>
                    </div>
                    <div className="text-center p-3 bg-gray-50 rounded-lg">
                      <div className="text-2xl font-bold text-green-600">{selectedTrain.progress}%</div>
                      <div className="text-sm text-gray-600">Complete</div>
                    </div>
                    <div className="text-center p-3 bg-gray-50 rounded-lg">
                      <div className="text-2xl font-bold text-purple-600">{selectedTrain.distanceCovered}</div>
                      <div className="text-sm text-gray-600">km done</div>
                    </div>
                    <div className="text-center p-3 bg-gray-50 rounded-lg">
                      <div className="text-2xl font-bold text-orange-600">{selectedTrain.distanceToNext}</div>
                      <div className="text-sm text-gray-600">km to next</div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mb-6">
                    <div className="flex justify-between text-sm text-gray-600 mb-2">
                      <span>{selectedTrain.lastStation}</span>
                      <span>{selectedTrain.nextStation}</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div 
                        className="bg-blue-600 h-3 rounded-full transition-all duration-300"
                        style={{ width: `${selectedTrain.progress}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* Current Location */}
                  <div className="bg-blue-50 rounded-lg p-4">
                    <h3 className="font-semibold text-blue-800 mb-2">📍 Current Location</h3>
                    <p className="text-blue-700">
                      Between <strong>{selectedTrain.lastStation}</strong> and <strong>{selectedTrain.nextStation}</strong>
                    </p>
                    <p className="text-blue-600 text-sm mt-1">
                      Coordinates: {selectedTrain.currentLat.toFixed(4)}°N, {selectedTrain.currentLon.toFixed(4)}°E
                    </p>
                  </div>
                </div>

                {/* Route Information */}
                <div className="bg-white rounded-lg shadow-md p-6">
                  <h3 className="text-xl font-semibold mb-4">🗺️ Route Information</h3>
                  <div className="space-y-3">
                    {selectedTrain.route.map((station, index) => (
                      <div
                        key={index}
                        className={`flex justify-between items-center p-3 rounded-lg ${
                          station.station === selectedTrain.lastStation
                            ? 'bg-green-50 border-l-4 border-green-500'
                            : station.station === selectedTrain.nextStation
                            ? 'bg-blue-50 border-l-4 border-blue-500'
                            : selectedTrain.distanceCovered > station.distance
                            ? 'bg-gray-50'
                            : 'bg-white border border-gray-200'
                        }`}
                      >
                        <div>
                          <div className="font-medium">{station.station}</div>
                          <div className="text-sm text-gray-600">{station.distance} km</div>
                        </div>
                        <div className="text-right">
                          <div className="font-medium">{station.time}</div>
                          {station.station === selectedTrain.lastStation && (
                            <div className="text-xs text-green-600">● Last Station</div>
                          )}
                          {station.station === selectedTrain.nextStation && (
                            <div className="text-xs text-blue-600">→ Next Station</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Map Placeholder */}
                <div className="bg-white rounded-lg shadow-md p-6">
                  <h3 className="text-xl font-semibold mb-4">🗺️ Live Map</h3>
                  <div className="bg-gray-100 rounded-lg h-64 flex items-center justify-center">
                    <div className="text-center">
                      <div className="text-4xl mb-2">🚂</div>
                      <p className="text-gray-600">Interactive map would be displayed here</p>
                      <p className="text-sm text-gray-500 mt-2">
                        Train currently at: {selectedTrain.currentLat.toFixed(4)}°N, {selectedTrain.currentLon.toFixed(4)}°E
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow-md p-12 text-center">
                <div className="text-6xl mb-4">🔍</div>
                <h3 className="text-xl font-semibold mb-2">Find Your Train</h3>
                <p className="text-gray-600 mb-4">
                  Search for a train by number or name, or select from the live trains list
                </p>
                <div className="text-sm text-gray-500">
                  Try searching for: 12951, Mumbai Rajdhani, 90001, or Shatabdi
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}