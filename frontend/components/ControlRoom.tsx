import React, { useState, useEffect } from 'react';
import { HiLightningBolt, HiExclamationCircle } from 'react-icons/hi';
import { MdWarning, MdConstruction, MdVisibility } from 'react-icons/md';
import { FaThermometerHalf, FaCloudRain } from 'react-icons/fa';

import {
  WeatherConditions,
  SignalState,
  MaintenanceBlock,
  EmergencyAlert,
  ActiveTrain
} from '../types/control-room';

export default function ControlRoom() {
  const [signalStates, setSignalStates] = useState<Map<string, SignalState>>(new Map());
  const [maintenance, setMaintenance] = useState<Map<string, MaintenanceBlock>>(new Map());
  const [weather, setWeather] = useState<WeatherConditions>({
    visibility: 'good',
    temperature: 25,
    rain: false
  });
  const [emergency, setEmergency] = useState<EmergencyAlert | null>(null);
  const [activeTrains, setActiveTrains] = useState<ActiveTrain[]>([]);

  useEffect(() => {
    // Listen for real-time updates
    const handleSignalUpdate = (event) => {
      const signal = event.detail;
      setSignalStates(prev => new Map(prev).set(signal.id, signal));
    };

    const handleMaintenanceUpdate = (event) => {
      const block = event.detail;
      setMaintenance(prev => new Map(prev).set(block.id, block));
    };

    const handleWeatherUpdate = (event) => {
      setWeather(event.detail);
    };

    const handleEmergency = (event) => {
      setEmergency(event.detail);
    };

    const handleTrainUpdate = (event) => {
      setActiveTrains(prev => {
        const updated = [...prev];
        const index = updated.findIndex(t => t.id === event.detail.id);
        if (index >= 0) {
          updated[index] = event.detail;
        } else {
          updated.push(event.detail);
        }
        return updated;
      });
    };

    window.addEventListener('ir-signal-updated', handleSignalUpdate);
    window.addEventListener('ir-maintenance-updated', handleMaintenanceUpdate);
    window.addEventListener('ir-weather-updated', handleWeatherUpdate);
    window.addEventListener('ir-emergency', handleEmergency);
    window.addEventListener('ir-train-updated', handleTrainUpdate);

    return () => {
      window.removeEventListener('ir-signal-updated', handleSignalUpdate);
      window.removeEventListener('ir-maintenance-updated', handleMaintenanceUpdate);
      window.removeEventListener('ir-weather-updated', handleWeatherUpdate);
      window.removeEventListener('ir-emergency', handleEmergency);
      window.removeEventListener('ir-train-updated', handleTrainUpdate);
    };
  }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4">
      {/* Emergency Alerts */}
      {emergency && (
        <div className="col-span-full bg-red-100 border-l-4 border-red-600 p-4 flex items-center space-x-3">
          <HiExclamationCircle className="text-red-600 text-2xl flex-shrink-0" />
          <div>
            <h3 className="font-bold text-red-600">{emergency.type}</h3>
            <p className="text-red-700">{emergency.message}</p>
            {emergency.location && (
              <p className="text-sm text-red-600">Location: {emergency.location}</p>
            )}
          </div>
        </div>
      )}

      {/* Weather Conditions */}
      <div className="bg-white p-4 rounded-lg shadow">
        <h2 className="text-lg font-semibold mb-4">Weather Conditions</h2>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex items-center space-x-2">
            <MdVisibility className={`text-2xl ${weather.visibility === 'poor' ? 'text-yellow-500' : 'text-green-500'}`} />
            <div>
              <p className="text-sm font-medium">Visibility</p>
              <p className="text-lg">{weather.visibility || 'Good'}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <FaThermometerHalf className="text-2xl text-blue-500" />
            <div>
              <p className="text-sm font-medium">Temperature</p>
              <p className="text-lg">{weather.temperature}°C</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <FaCloudRain className={`text-2xl ${weather.rain ? 'text-blue-500' : 'text-gray-400'}`} />
            <div>
              <p className="text-sm font-medium">Precipitation</p>
              <p className="text-lg">{weather.rain ? 'Yes' : 'No'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Signal Status Panel */}
      <div className="bg-white p-4 rounded-lg shadow">
        <h2 className="text-lg font-semibold mb-4">Signal Status</h2>
        <div className="space-y-2">
          {Array.from(signalStates.values()).map(signal => (
            <div key={signal.id} className="flex items-center justify-between p-2 border rounded">
              <span className="font-medium">{signal.id}</span>
              <div className="flex items-center space-x-2">
                <div className={`w-3 h-3 rounded-full ${
                  signal.aspect === 'RED' ? 'bg-red-600' :
                  signal.aspect === 'YELLOW' ? 'bg-yellow-500' :
                  signal.aspect === 'DOUBLE_YELLOW' ? 'bg-yellow-400' :
                  'bg-green-500'
                }`} />
                <span>{signal.aspect}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Maintenance Blocks */}
      <div className="bg-white p-4 rounded-lg shadow">
        <h2 className="text-lg font-semibold mb-4">Maintenance</h2>
        <div className="space-y-2">
          {Array.from(maintenance.values()).map(block => (
            <div key={block.id} className="p-2 border rounded">
              <div className="flex items-center justify-between">
                <span className="font-medium">{block.id}</span>
                <span className={`px-2 py-1 text-sm rounded ${
                  block.status === 'active' ? 'bg-yellow-100 text-yellow-800' :
                  'bg-green-100 text-green-800'
                }`}>
                  {block.status}
                </span>
              </div>
              <p className="text-sm text-gray-600 mt-1">
                Started: {new Date(block.startTime).toLocaleTimeString()}
              </p>
              {block.endTime && (
                <p className="text-sm text-gray-600">
                  Ended: {new Date(block.endTime).toLocaleTimeString()}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Active Trains Status */}
      <div className="bg-white p-4 rounded-lg shadow">
        <h2 className="text-lg font-semibold mb-4">Active Trains</h2>
        <div className="space-y-2">
          {activeTrains.map(train => (
            <div key={train.id} className="p-2 border rounded">
              <div className="flex items-center justify-between">
                <span className="font-medium">{train.name}</span>
                <div className={`px-2 py-1 text-sm rounded ${
                  train.status === 'HOLD' ? 'bg-red-100 text-red-800' :
                  train.delay > 10 ? 'bg-yellow-100 text-yellow-800' :
                  'bg-green-100 text-green-800'
                }`}>
                  {train.status}
                </div>
              </div>
              <div className="mt-2 text-sm">
                <div className="flex justify-between">
                  <span>Current Block:</span>
                  <span>{train.currentBlock}</span>
                </div>
                {train.delay > 0 && (
                  <div className="flex justify-between text-yellow-600">
                    <span>Delay:</span>
                    <span>{train.delay} min</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Speed:</span>
                  <span>{train.speedKmph} km/h</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white p-4 rounded-lg shadow">
        <h2 className="text-lg font-semibold mb-4">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-4">
          <button className="flex items-center justify-center space-x-2 p-2 bg-red-100 text-red-700 rounded hover:bg-red-200">
            <HiLightningBolt className="text-xl" />
            <span>Emergency Stop</span>
          </button>
          <button className="flex items-center justify-center space-x-2 p-2 bg-yellow-100 text-yellow-700 rounded hover:bg-yellow-200">
            <MdWarning className="text-xl" />
            <span>Caution Mode</span>
          </button>
          <button className="flex items-center justify-center space-x-2 p-2 bg-blue-100 text-blue-700 rounded hover:bg-blue-200">
            <MdConstruction className="text-xl" />
            <span>Block Section</span>
          </button>
        </div>
      </div>
    </div>
  );
}