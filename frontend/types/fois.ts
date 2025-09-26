// Types for Indian Railways FOIS integration
export interface WagonDetails {
  number: string;
  type: string;
  capacity: number;
  loaded: boolean;
  commodity?: string;
  lastMaintenance: string;
  ownerRailway: string;
}

export interface RakeComposition {
  id: string;
  wagonCount: number;
  totalLength: number;
  grossWeight: number;
  wagons: WagonDetails[];
}

export interface FreightTrain {
  trainNumber: string;
  rakeId: string;
  loadingPoint: string;
  unloadingPoint: string;
  commodity: string;
  expectedLoading: string;
  expectedUnloading: string;
  status: 'LOADING' | 'IN_TRANSIT' | 'UNLOADING' | 'EMPTY_RETURN';
  demurrage?: number;
  wharfage?: number;
}

export interface YardPosition {
  yardId: string;
  yardName: string;
  availableLines: number;
  occupiedLines: number;
  rakes: {
    rakeId: string;
    arrivalTime: string;
    plannedDeparture: string;
    purpose: 'LOADING' | 'UNLOADING' | 'MAINTENANCE' | 'FORMATION';
  }[];
}

export interface CrewDetails {
  id: string;
  name: string;
  designation: string;
  bookingTime: string;
  signOnTime?: string;
  signOffTime?: string;
  totalDutyHours: number;
  homeStation: string;
}

export interface LoadingOperation {
  id: string;
  rakeId: string;
  siding: string;
  commodity: string;
  customer: string;
  targetTime: string;
  loadedWagons: number;
  totalWagons: number;
  startTime: string;
  expectedCompletion: string;
}