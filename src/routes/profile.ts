import { Router } from 'express';
import { z } from 'zod';
import {
  deleteUserAccountById,
  getUserWithProfile,
  resetUserTravelPreferences,
  updateUserAndProfile,
} from '../db/users.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { type AuthRequest, requireAuth } from '../middleware/auth.ts';
import {
  ACCESSIBILITY_OPTIONS,
  ACCOMMODATION_PREFERENCES,
  BUDGET_CATEGORIES,
  EXPLANATION_STYLES,
  FOOD_PREFERENCES,
  PREFERRED_CURRENCIES,
  PREFERRED_LANGUAGES,
  TRAVEL_PACES,
} from '../shared/preferences.ts';

const router = Router();

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(100).optional(),
  homeCity: z.string().trim().max(120).optional(),
  preferredCurrency: z.enum(PREFERRED_CURRENCIES).optional(),
  travelStyle: z.string().trim().max(60).optional(),
  language: z.enum(PREFERRED_LANGUAGES).optional(),
  explanationStyle: z.enum(EXPLANATION_STYLES).optional(),
  foodPreference: z.enum(FOOD_PREFERENCES).optional(),
  accommodationPreference: z.enum(ACCOMMODATION_PREFERENCES).optional(),
  travelPace: z.enum(TRAVEL_PACES).optional(),
  budgetCategory: z.enum(BUDGET_CATEGORIES).optional(),
  accessibilityOptions: z.array(z.enum(ACCESSIBILITY_OPTIONS)).max(4).optional(),
  dietaryPreferences: z.string().trim().max(240).optional(),
  accessibilityNotes: z.string().trim().max(240).optional(),
  bio: z.string().trim().max(600).optional(),
});

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await getUserWithProfile(req.dbUser!.id);
    if (!data) {
      return res.status(404).json({ error: 'Profile not found.' });
    }
    res.json(data);
  } catch (error: unknown) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Unable to load user profile.' });
  }
});

router.put('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid profile or travel preference fields.',
        details: parsed.error.flatten(),
      });
    }

    const updated = await updateUserAndProfile(req.dbUser!.id, parsed.data);
    res.json(updated);
  } catch (error: unknown) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: 'Unable to update user profile.' });
  }
});

router.post('/reset', requireAuth, async (req: AuthRequest, res) => {
  try {
    const updated = await resetUserTravelPreferences(req.dbUser!.id);
    if (!updated) {
      return res.status(404).json({ error: 'Profile not found.' });
    }
    res.json(updated);
  } catch (error: unknown) {
    console.error('Error resetting preferences:', error);
    res.status(500).json({ error: 'Unable to reset travel preferences.' });
  }
});

router.delete('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const uid = req.dbUser!.uid;

    const deleted = await deleteUserAccountById(userId);
    if (!deleted) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    let firebaseDeleted = false;
    if (uid && adminAuth) {
      try {
        await adminAuth.deleteUser(uid);
        firebaseDeleted = true;
      } catch (err) {
        console.warn('Could not delete Firebase user via Admin SDK (client will attempt cleanup):', err);
      }
    }

    res.json({ deleted: true, firebaseDeleted });
  } catch (error: unknown) {
    console.error('Error deleting user profile:', error);
    res.status(500).json({ error: 'Unable to delete account data.' });
  }
});

export default router;
