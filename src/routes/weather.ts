import { Router } from 'express';
import { fetchLocationWeather } from '../services/weather.ts';

const router = Router();

router.get('/', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
  }

  try {
    const weather = await fetchLocationWeather(lat, lng);
    res.json({ weather });
  } catch (error: unknown) {
    console.error('Weather route failed:', error);
    res.status(500).json({
      weather: {
        available: false,
        message: 'Weather service encountered an error. Please try again later.',
      },
    });
  }
});

export default router;
