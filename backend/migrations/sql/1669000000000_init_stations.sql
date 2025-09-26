-- Create stations table
CREATE TABLE IF NOT EXISTS stations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(10),
  area VARCHAR(50),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Add sample station data 
INSERT INTO stations (name, code, area) VALUES
('Mumbai Central', 'BCT', 'Mumbai'),
('Virar', 'VR', 'Mumbai'),
('Churchgate', 'CCG', 'Mumbai'),
('New Delhi', 'NDLS', 'Delhi'),
('Bhopal', 'BPL', 'Central'),
('Surat', 'ST', 'Western'),
('Vadodara', 'BRC', 'Western'),
('Anand', 'ANND', 'Western'),
('Ahmedabad', 'ADI', 'Western'),
('Mathura', 'MTJ', 'Delhi'),
('Agra', 'AGC', 'Delhi'),
('Gwalior', 'GWL', 'Central'),
('Jhansi', 'JHS', 'Central');