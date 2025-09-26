// TypeScript interfaces for the control room
export interface WeatherConditions {
  visibility: 'good' | 'moderate' | 'poor';
  temperature: number;
  rain: boolean;
  lastUpdate?: string;
}

export interface SignalState {
  id: string;
  aspect: 'RED' | 'YELLOW' | 'DOUBLE_YELLOW' | 'GREEN';
  reason?: string;
  lastChange?: string;
}

export interface MaintenanceBlock {
  id: string;
  status: 'active' | 'completed';
  startTime: string;
  endTime?: string;
  description?: string;
}

export interface EmergencyAlert {
  id: string;
  type: string;
  message: string;
  location?: string;
  status: 'active' | 'resolved';
  timestamp: string;
  resolvedAt?: string;
}

export interface ActiveTrain {
  id: string;
  name: string;
  status: 'PROCEED' | 'HOLD' | 'WARNING';
  currentBlock?: string;
  delay: number;
  speedKmph: number;
  platform?: string;
  maintenance?: boolean;
  lastUpdate?: string;
}