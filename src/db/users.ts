import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { userProfiles, users } from './schema.ts';
import {
  DEFAULT_TRAVEL_PREFERENCES,
  mapLegacyTravelStyleToPace,
  type AccessibilityOption,
  type AccommodationPreference,
  type BudgetCategory,
  type ExplanationStyle,
  type FoodPreference,
  type PreferredCurrency,
  type PreferredLanguage,
  type TravelPace,
} from '../shared/preferences.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName: string | null = null,
  photoUrl: string | null = null
) {
  try {
    const cleanDisplayName = displayName?.trim() || null;
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: cleanDisplayName,
        photoUrl,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: sql`COALESCE(NULLIF(${users.displayName}, ''), ${cleanDisplayName})`,
          photoUrl: sql`COALESCE(${users.photoUrl}, ${photoUrl})`,
          updatedAt: new Date(),
        },
      })
      .returning();

    const user = result[0];

    await db
      .insert(userProfiles)
      .values({
        userId: user.id,
        preferredCurrency: DEFAULT_TRAVEL_PREFERENCES.preferredCurrency,
        travelStyle: DEFAULT_TRAVEL_PREFERENCES.travelPace,
        language: DEFAULT_TRAVEL_PREFERENCES.language,
        explanationStyle: DEFAULT_TRAVEL_PREFERENCES.explanationStyle,
        foodPreference: DEFAULT_TRAVEL_PREFERENCES.foodPreference,
        accommodationPreference: DEFAULT_TRAVEL_PREFERENCES.accommodationPreference,
        travelPace: DEFAULT_TRAVEL_PREFERENCES.travelPace,
        budgetCategory: DEFAULT_TRAVEL_PREFERENCES.budgetCategory,
        accessibilityOptions: [...DEFAULT_TRAVEL_PREFERENCES.accessibilityOptions],
      })
      .onConflictDoNothing({ target: userProfiles.userId });

    return user;
  } catch (error) {
    console.error('Database error in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function getUserWithProfile(userId: number) {
  try {
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    if (!user) return null;

    let [profile] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));

    if (!profile) {
      [profile] = await db
        .insert(userProfiles)
        .values({
          userId,
          preferredCurrency: DEFAULT_TRAVEL_PREFERENCES.preferredCurrency,
          travelStyle: DEFAULT_TRAVEL_PREFERENCES.travelPace,
          language: DEFAULT_TRAVEL_PREFERENCES.language,
          explanationStyle: DEFAULT_TRAVEL_PREFERENCES.explanationStyle,
          foodPreference: DEFAULT_TRAVEL_PREFERENCES.foodPreference,
          accommodationPreference: DEFAULT_TRAVEL_PREFERENCES.accommodationPreference,
          travelPace: DEFAULT_TRAVEL_PREFERENCES.travelPace,
          budgetCategory: DEFAULT_TRAVEL_PREFERENCES.budgetCategory,
          accessibilityOptions: [...DEFAULT_TRAVEL_PREFERENCES.accessibilityOptions],
        })
        .onConflictDoNothing({ target: userProfiles.userId })
        .returning();

      if (!profile) {
        [profile] = await db
          .select()
          .from(userProfiles)
          .where(eq(userProfiles.userId, userId));
      }
    }

    return { user, profile: profile || null };
  } catch (error) {
    console.error('Database error in getUserWithProfile:', error);
    throw new Error('Failed to fetch user profile.', { cause: error });
  }
}

export interface ProfileUpdatePayload {
  displayName?: string;
  homeCity?: string;
  preferredCurrency?: PreferredCurrency;
  travelStyle?: string;
  language?: PreferredLanguage;
  explanationStyle?: ExplanationStyle;
  foodPreference?: FoodPreference;
  accommodationPreference?: AccommodationPreference;
  travelPace?: TravelPace;
  budgetCategory?: BudgetCategory;
  accessibilityOptions?: AccessibilityOption[];
  dietaryPreferences?: string;
  accessibilityNotes?: string;
  bio?: string;
}

export async function updateUserAndProfile(userId: number, data: ProfileUpdatePayload) {
  try {
    if (data.displayName !== undefined) {
      await db
        .update(users)
        .set({ displayName: data.displayName, updatedAt: new Date() })
        .where(eq(users.id, userId));
    }

    const existing = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));

    const effectivePace =
      data.travelPace ??
      (data.travelStyle !== undefined ? mapLegacyTravelStyleToPace(data.travelStyle) : undefined);

    if (existing.length === 0) {
      await db.insert(userProfiles).values({
        userId,
        homeCity: data.homeCity || '',
        preferredCurrency: data.preferredCurrency || DEFAULT_TRAVEL_PREFERENCES.preferredCurrency,
        travelStyle: data.travelStyle || effectivePace || DEFAULT_TRAVEL_PREFERENCES.travelPace,
        language: data.language || DEFAULT_TRAVEL_PREFERENCES.language,
        explanationStyle: data.explanationStyle || DEFAULT_TRAVEL_PREFERENCES.explanationStyle,
        foodPreference: data.foodPreference || DEFAULT_TRAVEL_PREFERENCES.foodPreference,
        accommodationPreference:
          data.accommodationPreference || DEFAULT_TRAVEL_PREFERENCES.accommodationPreference,
        travelPace: effectivePace || DEFAULT_TRAVEL_PREFERENCES.travelPace,
        budgetCategory: data.budgetCategory || DEFAULT_TRAVEL_PREFERENCES.budgetCategory,
        accessibilityOptions:
          data.accessibilityOptions ?? [...DEFAULT_TRAVEL_PREFERENCES.accessibilityOptions],
        dietaryPreferences: data.dietaryPreferences || '',
        accessibilityNotes: data.accessibilityNotes || '',
        bio: data.bio || '',
      });
    } else {
      await db
        .update(userProfiles)
        .set({
          ...(data.homeCity !== undefined ? { homeCity: data.homeCity } : {}),
          ...(data.preferredCurrency !== undefined
            ? { preferredCurrency: data.preferredCurrency }
            : {}),
          ...(data.travelStyle !== undefined
            ? { travelStyle: data.travelStyle }
            : effectivePace !== undefined
              ? { travelStyle: effectivePace }
              : {}),
          ...(data.language !== undefined ? { language: data.language } : {}),
          ...(data.explanationStyle !== undefined
            ? { explanationStyle: data.explanationStyle }
            : {}),
          ...(data.foodPreference !== undefined ? { foodPreference: data.foodPreference } : {}),
          ...(data.accommodationPreference !== undefined
            ? { accommodationPreference: data.accommodationPreference }
            : {}),
          ...(effectivePace !== undefined ? { travelPace: effectivePace } : {}),
          ...(data.budgetCategory !== undefined ? { budgetCategory: data.budgetCategory } : {}),
          ...(data.accessibilityOptions !== undefined
            ? { accessibilityOptions: data.accessibilityOptions }
            : {}),
          ...(data.dietaryPreferences !== undefined
            ? { dietaryPreferences: data.dietaryPreferences }
            : {}),
          ...(data.accessibilityNotes !== undefined
            ? { accessibilityNotes: data.accessibilityNotes }
            : {}),
          ...(data.bio !== undefined ? { bio: data.bio } : {}),
          updatedAt: new Date(),
        })
        .where(eq(userProfiles.userId, userId));
    }

    return await getUserWithProfile(userId);
  } catch (error) {
    console.error('Database error in updateUserAndProfile:', error);
    throw new Error('Failed to update user profile.', { cause: error });
  }
}

export async function resetUserTravelPreferences(userId: number) {
  try {
    const existing = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));

    const resetFields = {
      preferredCurrency: DEFAULT_TRAVEL_PREFERENCES.preferredCurrency,
      travelStyle: DEFAULT_TRAVEL_PREFERENCES.travelPace,
      language: DEFAULT_TRAVEL_PREFERENCES.language,
      explanationStyle: DEFAULT_TRAVEL_PREFERENCES.explanationStyle,
      foodPreference: DEFAULT_TRAVEL_PREFERENCES.foodPreference,
      accommodationPreference: DEFAULT_TRAVEL_PREFERENCES.accommodationPreference,
      travelPace: DEFAULT_TRAVEL_PREFERENCES.travelPace,
      budgetCategory: DEFAULT_TRAVEL_PREFERENCES.budgetCategory,
      accessibilityOptions: [...DEFAULT_TRAVEL_PREFERENCES.accessibilityOptions],
      dietaryPreferences: DEFAULT_TRAVEL_PREFERENCES.dietaryPreferences,
      accessibilityNotes: DEFAULT_TRAVEL_PREFERENCES.accessibilityNotes,
      updatedAt: new Date(),
    };

    if (existing.length === 0) {
      await db.insert(userProfiles).values({
        userId,
        ...resetFields,
      });
    } else {
      await db
        .update(userProfiles)
        .set(resetFields)
        .where(eq(userProfiles.userId, userId));
    }

    return await getUserWithProfile(userId);
  } catch (error) {
    console.error('Database error in resetUserTravelPreferences:', error);
    throw new Error('Failed to reset travel preferences.', { cause: error });
  }
}

export async function deleteUserAccountById(userId: number): Promise<boolean> {
  try {
    const deleted = await db.delete(users).where(eq(users.id, userId)).returning({ id: users.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database error in deleteUserAccountById:', error);
    throw new Error('Failed to delete user account records.', { cause: error });
  }
}
