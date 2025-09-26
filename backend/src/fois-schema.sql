-- FOIS Integration Tables

-- Wagon details table
CREATE TABLE IF NOT EXISTS wagons (
  id SERIAL PRIMARY KEY,
  number VARCHAR(20) UNIQUE NOT NULL,
  type VARCHAR(50) NOT NULL,
  capacity NUMERIC(10,2) NOT NULL,
  loaded BOOLEAN DEFAULT false,
  commodity VARCHAR(100),
  last_maintenance TIMESTAMP WITH TIME ZONE,
  owner_railway VARCHAR(50) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Rake compositions table
CREATE TABLE IF NOT EXISTS rake_compositions (
  id SERIAL PRIMARY KEY,
  rake_id VARCHAR(20) UNIQUE NOT NULL,
  wagon_count INTEGER NOT NULL,
  total_length NUMERIC(10,2) NOT NULL,
  gross_weight NUMERIC(10,2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Rake-wagon mapping table
CREATE TABLE IF NOT EXISTS rake_wagons (
  id SERIAL PRIMARY KEY,
  rake_id VARCHAR(20) REFERENCES rake_compositions(rake_id),
  wagon_number VARCHAR(20) REFERENCES wagons(number),
  position INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(rake_id, wagon_number)
);

-- Freight trains table
CREATE TABLE IF NOT EXISTS freight_trains (
  id SERIAL PRIMARY KEY,
  train_number VARCHAR(20) UNIQUE NOT NULL,
  rake_id VARCHAR(20) REFERENCES rake_compositions(rake_id),
  loading_point VARCHAR(100) NOT NULL,
  unloading_point VARCHAR(100) NOT NULL,
  commodity VARCHAR(100) NOT NULL,
  expected_loading TIMESTAMP WITH TIME ZONE,
  expected_unloading TIMESTAMP WITH TIME ZONE,
  status VARCHAR(20) NOT NULL,
  demurrage NUMERIC(10,2) DEFAULT 0,
  wharfage NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Yard positions table
CREATE TABLE IF NOT EXISTS yard_positions (
  id SERIAL PRIMARY KEY,
  yard_id VARCHAR(20) UNIQUE NOT NULL,
  yard_name VARCHAR(100) NOT NULL,
  available_lines INTEGER NOT NULL,
  occupied_lines INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Yard rakes table
CREATE TABLE IF NOT EXISTS yard_rakes (
  id SERIAL PRIMARY KEY,
  yard_id VARCHAR(20) REFERENCES yard_positions(yard_id),
  rake_id VARCHAR(20) REFERENCES rake_compositions(rake_id),
  arrival_time TIMESTAMP WITH TIME ZONE NOT NULL,
  planned_departure TIMESTAMP WITH TIME ZONE,
  purpose VARCHAR(20) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Loading operations table
CREATE TABLE IF NOT EXISTS loading_operations (
  id SERIAL PRIMARY KEY,
  rake_id VARCHAR(20) REFERENCES rake_compositions(rake_id),
  siding VARCHAR(100) NOT NULL,
  commodity VARCHAR(100) NOT NULL,
  customer VARCHAR(100) NOT NULL,
  target_time TIMESTAMP WITH TIME ZONE NOT NULL,
  loaded_wagons INTEGER DEFAULT 0,
  total_wagons INTEGER NOT NULL,
  start_time TIMESTAMP WITH TIME ZONE NOT NULL,
  completed BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indices for better query performance
CREATE INDEX IF NOT EXISTS idx_wagons_number ON wagons(number);
CREATE INDEX IF NOT EXISTS idx_rake_compositions_rake_id ON rake_compositions(rake_id);
CREATE INDEX IF NOT EXISTS idx_freight_trains_train_number ON freight_trains(train_number);
CREATE INDEX IF NOT EXISTS idx_yard_positions_yard_id ON yard_positions(yard_id);
CREATE INDEX IF NOT EXISTS idx_loading_operations_rake_id ON loading_operations(rake_id);