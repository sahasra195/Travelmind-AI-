import { Router } from 'express';
import { getUsdExchangeRates } from '../services/currency.ts';

const router = Router();

router.get('/rates', async (_req, res) => {
  try {
    const rates = await getUsdExchangeRates();
    res.json(rates);
  } catch (error: unknown) {
    console.error('Currency rate fetch failed:', error);
    res.status(200).json({
      available: false,
      base: 'USD',
      rates: null,
      fetchedAt: new Date().toISOString(),
      message: 'Live currency conversion rates are currently unavailable.',
    });
  }
});

export default router;
