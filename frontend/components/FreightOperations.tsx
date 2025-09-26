import React, { useState, useEffect } from 'react';
import { FreightTrain, YardPosition, LoadingOperation } from '../types/fois';
import api from '../utils/api';

interface FreightOperationsProps {
  className?: string;
}

const FreightOperations: React.FC<FreightOperationsProps> = ({ className }) => {
  const [freightTrains, setFreightTrains] = useState<FreightTrain[]>([]);
  const [yards, setYards] = useState<YardPosition[]>([]);
  const [loadingOps, setLoadingOps] = useState<LoadingOperation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [trainsRes, yardsRes, loadingRes] = await Promise.all([
          api.get('/fois/freight-trains'),
          api.get('/fois/yards'),
          api.get('/fois/loading-operations')
        ]);

        setFreightTrains(trainsRes.data);
        setYards(yardsRes.data);
        setLoadingOps(loadingRes.data);
        setError(null);
      } catch (err) {
        setError('Failed to fetch FOIS data');
        console.error('Error fetching FOIS data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 60000); // Refresh every minute
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return <div className="flex items-center justify-center h-64">Loading...</div>;
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64 text-red-600">
        {error}
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Freight Trains Section */}
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="text-lg font-semibold mb-4">Freight Trains</h2>
          <div className="space-y-2">
            {freightTrains.map((train) => (
              <div
                key={train.trainNumber}
                className="border-l-4 border-blue-500 pl-2"
              >
                <div className="font-medium">{train.trainNumber}</div>
                <div className="text-sm text-gray-600">
                  {train.loadingPoint} → {train.unloadingPoint}
                </div>
                <div className="text-sm">
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs ${
                      train.status === 'IN_TRANSIT'
                        ? 'bg-green-100 text-green-800'
                        : train.status === 'LOADING'
                        ? 'bg-yellow-100 text-yellow-800'
                        : train.status === 'UNLOADING'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {train.status.replace('_', ' ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Yards Section */}
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="text-lg font-semibold mb-4">Yard Positions</h2>
          <div className="space-y-2">
            {yards.map((yard) => (
              <div key={yard.yardId} className="border-l-4 border-green-500 pl-2">
                <div className="font-medium">{yard.yardName}</div>
                <div className="text-sm text-gray-600">
                  Lines: {yard.occupiedLines}/{yard.availableLines + yard.occupiedLines}
                </div>
                <div className="text-sm">
                  {yard.rakes.length} rakes in yard
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Loading Operations Section */}
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="text-lg font-semibold mb-4">Loading Operations</h2>
          <div className="space-y-2">
            {loadingOps.map((op) => (
              <div
                key={op.id}
                className="border-l-4 border-yellow-500 pl-2"
              >
                <div className="font-medium">{op.siding}</div>
                <div className="text-sm text-gray-600">
                  {op.commodity} - {op.customer}
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-yellow-500 rounded-full h-2"
                      style={{
                        width: `${(op.loadedWagons / op.totalWagons) * 100}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs text-gray-600">
                    {op.loadedWagons}/{op.totalWagons}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FreightOperations;