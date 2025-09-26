const express = require('express');
const router = express.Router();
const pool = require('../db');

// Demo route data for realistic train movements
const demoRoutes = {
  1: { // Mumbai Rajdhani
    trainName: "Mumbai Rajdhani",
    trainNumber: "12951",
    origin: "Mumbai Central",
    destination: "New Delhi",
    route: [
      { station: "Mumbai Central", lat: 19.0330, lon: 72.8570, time: "15:30", distance: 0 },
      { station: "Surat", lat: 21.1702, lon: 72.8311, time: "18:45", distance: 263 },
      { station: "Vadodara", lat: 22.3072, lon: 73.1812, time: "20:30", distance: 388 },
      { station: "Ahmedabad", lat: 23.0225, lon: 72.5714, time: "22:15", distance: 492 },
      { station: "Palanpur", lat: 24.1738, lon: 72.4386, time: "00:10", distance: 617 },
      { station: "Abu Road", lat: 24.4819, lon: 72.7819, time: "01:30", distance: 680 },
      { station: "Ajmer", lat: 26.4499, lon: 74.6399, time: "05:30", distance: 918 },
      { station: "Jaipur", lat: 26.9124, lon: 75.7873, time: "07:45", distance: 1037 },
      { station: "New Delhi", lat: 28.6448, lon: 77.2194, time: "12:30", distance: 1384 }
    ]
  },
  2: { // Churchgate - Virar Local
    trainName: "Churchgate - Virar Local",
    trainNumber: "90001",
    origin: "Churchgate",
    destination: "Virar",
    route: [
      { station: "Churchgate", lat: 18.9354, lon: 72.8274, time: "15:00", distance: 0 },
      { station: "Marine Lines", lat: 18.9482, lon: 72.8242, time: "15:03", distance: 2 },
      { station: "Charni Road", lat: 18.9531, lon: 72.8192, time: "15:06", distance: 4 },
      { station: "Grant Road", lat: 18.9658, lon: 72.8148, time: "15:09", distance: 6 },
      { station: "Mumbai Central", lat: 19.0330, lon: 72.8570, time: "15:12", distance: 9 },
      { station: "Dadar", lat: 19.0185, lon: 72.8429, time: "15:18", distance: 14 },
      { station: "Bandra", lat: 19.0544, lon: 72.8406, time: "15:25", distance: 22 },
      { station: "Andheri", lat: 19.1197, lon: 72.8464, time: "15:35", distance: 32 },
      { station: "Borivali", lat: 19.2307, lon: 72.8567, time: "15:45", distance: 45 },
      { station: "Virar", lat: 19.4559, lon: 72.8081, time: "16:30", distance: 63 }
    ]
  },
  3: { // Freight Goods
    trainName: "Freight Goods",
    trainNumber: "70020",
    origin: "Surat",
    destination: "Vadodara",
    route: [
      { station: "Surat", lat: 21.1702, lon: 72.8311, time: "00:30", distance: 0 },
      { station: "Bharuch", lat: 21.7051, lon: 72.9959, time: "02:15", distance: 68 },
      { station: "Ankleshwar", lat: 21.6279, lon: 73.0119, time: "03:00", distance: 85 },
      { station: "Vadodara", lat: 22.3072, lon: 73.1812, time: "06:30", distance: 125 }
    ]
  },
  4: { // Shatabdi Express
    trainName: "Shatabdi Express",
    trainNumber: "12001",
    origin: "Delhi",
    destination: "Bhopal",
    route: [
      { station: "New Delhi", lat: 28.6448, lon: 77.2194, time: "06:00", distance: 0 },
      { station: "Gwalior", lat: 26.2124, lon: 78.1772, time: "09:30", distance: 319 },
      { station: "Jhansi", lat: 25.4484, lon: 78.5685, time: "11:15", distance: 415 },
      { station: "Bhopal", lat: 23.2599, lon: 77.4126, time: "14:00", distance: 707 }
    ]
  }
};

// Simulate live train position based on current time
function getCurrentTrainPosition(trainId) {
  const route = demoRoutes[trainId];
  if (!route) return null;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  
  // Create a realistic movement simulation
  const dayOffset = Math.floor(now.getTime() / (24 * 60 * 60 * 1000)) % 7; // Weekly cycle
  const baseTime = 15 * 60 + (dayOffset * 30); // Base departure time varies by day
  
  let progress = ((currentMinutes - baseTime) % (24 * 60)) / (24 * 60); // Progress through route
  if (progress < 0) progress += 1;
  
  const routeStations = route.route;
  const totalDistance = routeStations[routeStations.length - 1].distance;
  const currentDistance = progress * totalDistance;
  
  // Find current segment
  let currentSegment = 0;
  for (let i = 0; i < routeStations.length - 1; i++) {
    if (currentDistance >= routeStations[i].distance && currentDistance <= routeStations[i + 1].distance) {
      currentSegment = i;
      break;
    }
  }
  
  const start = routeStations[currentSegment];
  const end = routeStations[Math.min(currentSegment + 1, routeStations.length - 1)];
  
  // Interpolate position between stations
  const segmentProgress = (currentDistance - start.distance) / Math.max(1, end.distance - start.distance);
  const lat = start.lat + (end.lat - start.lat) * segmentProgress;
  const lon = start.lon + (end.lon - start.lon) * segmentProgress;
  
  // Calculate realistic speed and status
  const speed = Math.round(60 + Math.random() * 40); // 60-100 km/h
  const delay = Math.round((Math.random() - 0.5) * 30); // -15 to +15 minutes
  
  let status = "On Time";
  if (delay > 10) status = "Delayed";
  else if (delay < -5) status = "Early";
  
  return {
    trainId,
    trainName: route.trainName,
    trainNumber: route.trainNumber,
    currentLat: lat,
    currentLon: lon,
    speed: speed,
    heading: Math.round(Math.random() * 360),
    lastStation: currentSegment > 0 ? routeStations[currentSegment].station : route.origin,
    nextStation: currentSegment < routeStations.length - 1 ? routeStations[currentSegment + 1].station : route.destination,
    distanceToNext: Math.round((end.distance - currentDistance) * 10) / 10,
    totalDistance: totalDistance,
    distanceCovered: Math.round(currentDistance * 10) / 10,
    delay: delay,
    status: status,
    estimatedArrival: end.time,
    route: route.route,
    progress: Math.round(progress * 100)
  };
}

// GET /api/live-location/trains - Get all trains with live positions
router.get('/trains', async (req, res) => {
  try {
    const trains = [];
    
    // Get live positions for all demo trains
    for (const trainId of [1, 2, 3, 4]) {
      const position = getCurrentTrainPosition(trainId);
      if (position) {
        trains.push(position);
      }
    }
    
    res.json({ trains });
  } catch (err) {
    console.error('Error fetching live train positions:', err);
    res.status(500).json({ error: 'Failed to fetch train positions' });
  }
});

// GET /api/live-location/train/:id - Get specific train location
router.get('/train/:id', async (req, res) => {
  try {
    const trainId = parseInt(req.params.id);
    const position = getCurrentTrainPosition(trainId);
    
    if (!position) {
      return res.status(404).json({ error: 'Train not found or no location data available' });
    }
    
    res.json(position);
  } catch (err) {
    console.error('Error fetching train position:', err);
    res.status(500).json({ error: 'Failed to fetch train position' });
  }
});

// GET /api/live-location/search - Search trains by number or name
router.get('/search', async (req, res) => {
  try {
    const { query } = req.query;
    if (!query) {
      return res.status(400).json({ error: 'Search query is required' });
    }
    
    const searchTerm = query.toLowerCase();
    const results = [];
    
    for (const trainId of [1, 2, 3, 4]) {
      const position = getCurrentTrainPosition(trainId);
      if (position) {
        const matchesNumber = position.trainNumber && position.trainNumber.toLowerCase().includes(searchTerm);
        const matchesName = position.trainName && position.trainName.toLowerCase().includes(searchTerm);
        
        if (matchesNumber || matchesName) {
          results.push(position);
        }
      }
    }
    
    res.json({ results });
  } catch (err) {
    console.error('Error searching trains:', err);
    res.status(500).json({ error: 'Search failed' });
  }
});

// POST /api/live-location/subscribe - Subscribe to train updates (mock for now)
router.post('/subscribe', async (req, res) => {
  try {
    const { trainId, phoneNumber } = req.body;
    
    if (!trainId) {
      return res.status(400).json({ error: 'Train ID is required' });
    }
    
    // In a real implementation, this would set up SMS/email notifications
    res.json({ 
      message: 'Successfully subscribed to train updates',
      trainId,
      phoneNumber: phoneNumber ? `***-***-${phoneNumber.slice(-4)}` : null
    });
  } catch (err) {
    console.error('Error subscribing to updates:', err);
    res.status(500).json({ error: 'Subscription failed' });
  }
});

module.exports = router;