import { useEffect, useState } from 'react';
import { apiGet } from '../utils/api';

interface TrainPosition {
  trainId: number;
  trainName: string;
  trainNumber: string;
  currentLat: number;
  currentLon: number;
  speed: number;
  lastStation: string;
  nextStation: string;
  distanceToNext: number;
  distanceCovered: number;
  delay: number;
  status: string;
  progress: number;
}

export default function MobileTrainTracker() {
  const [trains, setTrains] = useState<TrainPosition[]>([]);
  const [selectedTrainId, setSelectedTrainId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTrains();
    const interval = setInterval(fetchTrains, 30000); // Update every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const fetchTrains = async () => {
    try {
      const response = await apiGet('/api/live-location/trains');
      if (response.ok) {
        const data = await response.json();
        setTrains(data.trains || []);
      }
    } catch (err) {
      console.error('Error fetching trains:', err);
    } finally {
      setLoading(false);
    }
  };

  const selectedTrain = trains.find(t => t.trainId === selectedTrainId);

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'on time': return 'text-green-600 bg-green-50';
      case 'delayed': return 'text-red-600 bg-red-50';
      case 'early': return 'text-blue-600 bg-blue-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  if (loading) {
    return (
      <div className="p-4 text-center">
        <div className="text-2xl mb-2">🚂</div>
        <div>Loading live train data...</div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {selectedTrain ? (
        <div className="space-y-3">
          <button
            onClick={() => setSelectedTrainId(null)}
            className="text-blue-600 text-sm hover:underline"
          >
            ← Back to all trains
          </button>
          
          <div className="border rounded-lg p-4 bg-white">
            <div className="flex justify-between items-start mb-3">
              <div>
                <h3 className="font-semibold">{selectedTrain.trainName}</h3>
                <p className="text-sm text-gray-600">{selectedTrain.trainNumber}</p>
              </div>
              <span className={`px-2 py-1 rounded text-xs ${getStatusColor(selectedTrain.status)}`}>
                {selectedTrain.status}
              </span>
            </div>
            
            <div className="grid grid-cols-3 gap-3 mb-3 text-center">
              <div>
                <div className="font-semibold text-blue-600">{selectedTrain.speed}</div>
                <div className="text-xs text-gray-600">km/h</div>
              </div>
              <div>
                <div className="font-semibold text-green-600">{selectedTrain.progress}%</div>
                <div className="text-xs text-gray-600">Complete</div>
              </div>
              <div>
                <div className="font-semibold text-orange-600">{selectedTrain.distanceToNext}</div>
                <div className="text-xs text-gray-600">km to next</div>
              </div>
            </div>
            
            <div className="mb-3">
              <div className="flex justify-between text-xs text-gray-600 mb-1">
                <span>{selectedTrain.lastStation}</span>
                <span>{selectedTrain.nextStation}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-600 h-2 rounded-full"
                  style={{ width: `${selectedTrain.progress}%` }}
                ></div>
              </div>
            </div>
            
            <div className="text-sm text-gray-700">
              📍 Between <strong>{selectedTrain.lastStation}</strong> and <strong>{selectedTrain.nextStation}</strong>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <h3 className="font-semibold mb-2">Live Trains</h3>
          {trains.map((train) => (
            <div
              key={train.trainId}
              onClick={() => setSelectedTrainId(train.trainId)}
              className="border rounded-lg p-3 bg-white cursor-pointer hover:bg-gray-50"
            >
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="font-medium">{train.trainName}</div>
                  <div className="text-sm text-gray-600">{train.trainNumber}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    {train.lastStation} → {train.nextStation}
                  </div>
                </div>
                <div className="text-right">
                  <span className={`px-2 py-1 rounded text-xs ${getStatusColor(train.status)}`}>
                    {train.status}
                  </span>
                  <div className="text-sm text-gray-600 mt-1">{train.speed} km/h</div>
                </div>
              </div>
              <div className="mt-2">
                <div className="w-full bg-gray-200 rounded-full h-1">
                  <div 
                    className="bg-blue-600 h-1 rounded-full"
                    style={{ width: `${train.progress}%` }}
                  ></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}