import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface ActivityItem {
  time: string;
  title: string;
  description: string;
  location: string;
  estimatedCostUsd: number;
}

export interface RestaurantItem {
  name: string;
  cuisine: string;
  priceRange: string;
  specialty: string;
  estimatedCostUsd: number;
}

export interface BudgetBreakdown {
  transportation: number;
  accommodation: number;
  food: number;
  activities: number;
  shopping: number;
  other: number;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userProfiles = pgTable('user_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  homeCity: text('home_city').default(''),
  preferredCurrency: text('preferred_currency').default('USD').notNull(),
  travelStyle: text('travel_style').default('Balanced').notNull(),
  language: text('language').default('English').notNull(),
  explanationStyle: text('explanation_style').default('Standard').notNull(),
  foodPreference: text('food_preference').default('No preference').notNull(),
  accommodationPreference: text('accommodation_preference').default('No preference').notNull(),
  travelPace: text('travel_pace').default('Balanced').notNull(),
  budgetCategory: text('budget_category').default('Moderate').notNull(),
  accessibilityOptions: jsonb('accessibility_options').$type<string[]>().default([]).notNull(),
  dietaryPreferences: text('dietary_preferences').default(''),
  accessibilityNotes: text('accessibility_notes').default(''),
  bio: text('bio').default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const destinations = pgTable(
  'destinations',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    continent: text('continent').default('').notNull(),
    country: text('country').notNull(),
    countryCode: text('country_code').default('').notNull(),
    stateOrProvince: text('state_or_province').default('').notNull(),
    city: text('city').default('').notNull(),
    region: text('region').notNull(),
    destinationType: text('destination_type').default('city').notNull(),
    tagline: text('tagline').notNull(),
    description: text('description').notNull(),
    categories: jsonb('categories').$type<string[]>().notNull(),
    budgetTier: text('budget_tier').notNull(), // budget | moderate | luxury
    avgDailyCostUsd: integer('avg_daily_cost_usd').notNull(),
    bestTimeToVisit: text('best_time_to_visit').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    imageUrl: text('image_url'),
    visualAccent: text('visual_accent').default('#38BDF8').notNull(),
    travelTips: jsonb('travel_tips').$type<string[]>().notNull(),
    nearbyPlaces: jsonb('nearby_places').$type<string[]>().notNull(),
    recommendedActivities: jsonb('recommended_activities').$type<string[]>().notNull(),
    isFeatured: boolean('is_featured').default(false).notNull(),
    isTrending: boolean('is_trending').default(false).notNull(),
    isHiddenGem: boolean('is_hidden_gem').default(false).notNull(),
    googlePlaceId: text('google_place_id'),
    popularityScore: integer('popularity_score').default(50).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('destinations_continent_idx').on(table.continent),
    index('destinations_country_idx').on(table.country),
    index('destinations_state_idx').on(table.stateOrProvince),
    index('destinations_type_idx').on(table.destinationType),
    index('destinations_popularity_idx').on(table.popularityScore),
  ]
);

export const attractions = pgTable(
  'attractions',
  {
    id: serial('id').primaryKey(),
    destinationId: integer('destination_id')
      .references(() => destinations.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    description: text('description').notNull(),
    estimatedCostUsd: integer('estimated_cost_usd').default(0).notNull(),
    recommendedDuration: text('recommended_duration').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    address: text('address').notNull(),
    bestTime: text('best_time').notNull(),
  },
  (table) => [index('attractions_destination_idx').on(table.destinationId)]
);

export const trips = pgTable('trips', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  destinationId: integer('destination_id').references(() => destinations.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull(),
  startingLocation: text('starting_location').notNull(),
  destinationName: text('destination_name').notNull(),
  destinationLat: doublePrecision('destination_lat'),
  destinationLng: doublePrecision('destination_lng'),
  destinationImageUrl: text('destination_image_url'),
  departureDate: text('departure_date').notNull(), // YYYY-MM-DD
  returnDate: text('return_date').notNull(), // YYYY-MM-DD
  timezone: text('timezone').default('UTC').notNull(),
  travellersCount: integer('travellers_count').default(1).notNull(),
  adultsCount: integer('adults_count').default(1).notNull(),
  childrenCount: integer('children_count').default(0).notNull(),
  totalBudget: integer('total_budget').notNull(),
  currency: text('currency').default('USD').notNull(),
  travelType: text('travel_type').notNull(),
  interests: jsonb('interests').$type<string[]>().notNull(),
  transportationPref: text('transportation_pref').notNull(),
  accommodationPref: text('accommodation_pref').notNull(),
  foodPref: text('food_pref').notNull(),
  language: text('language').default('English').notNull(),
  explanationStyle: text('explanation_style').default('Standard').notNull(),
  travelPace: text('travel_pace').default('Balanced').notNull(),
  budgetCategory: text('budget_category').default('Moderate').notNull(),
  accessibilityOptions: jsonb('accessibility_options').$type<string[]>().default([]).notNull(),
  accessibilityNotes: text('accessibility_notes').default(''),
  dietaryNotes: text('dietary_notes').default(''),
  status: text('status').default('planned').notNull(), // planned | ongoing | completed | cancelled | saved
  manualStatusOverride: boolean('manual_status_override').default(false).notNull(),
  overview: text('overview').notNull(),
  estimatedTotalUsd: integer('estimated_total_usd').default(0).notNull(),
  budgetBreakdown: jsonb('budget_breakdown').$type<BudgetBreakdown>().notNull(),
  travelTips: jsonb('travel_tips').$type<string[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const itineraries = pgTable('itineraries', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  dayNumber: integer('day_number').notNull(),
  dateLabel: text('date_label').notNull(),
  themeTitle: text('theme_title').notNull(),
  morningActivities: jsonb('morning_activities').$type<ActivityItem[]>().notNull(),
  afternoonActivities: jsonb('afternoon_activities').$type<ActivityItem[]>().notNull(),
  eveningActivities: jsonb('evening_activities').$type<ActivityItem[]>().notNull(),
  restaurants: jsonb('restaurants').$type<RestaurantItem[]>().notNull(),
  accommodationSuggestion: text('accommodation_suggestion').notNull(),
  transportationSuggestion: text('transportation_suggestion').notNull(),
  estimatedDayCostUsd: integer('estimated_day_cost_usd').default(0).notNull(),
});

export const savedPlaces = pgTable('saved_places', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  placeType: text('place_type').notNull(), // destination | attraction
  destinationId: integer('destination_id').references(() => destinations.id, {
    onDelete: 'cascade',
  }),
  attractionId: integer('attraction_id').references(() => attractions.id, {
    onDelete: 'cascade',
  }),
  placeName: text('place_name').notNull(),
  countryOrCity: text('country_or_city').notNull(),
  imageUrl: text('image_url'),
  notes: text('notes').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tripMemories = pgTable('trip_memories', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  noteTitle: text('note_title').notNull(),
  journalEntry: text('journal_entry').notNull(),
  photoDataUrl: text('photo_data_url'),
  photoCaption: text('photo_caption'),
  actualSpentUsd: integer('actual_spent_usd'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatHistory = pgTable('chat_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  sessionId: text('session_id').notNull(),
  role: text('role').notNull(), // user | assistant
  content: text('content').notNull(),
  tripContextId: integer('trip_context_id').references(() => trips.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(userProfiles, {
    fields: [users.id],
    references: [userProfiles.userId],
  }),
  trips: many(trips),
  savedPlaces: many(savedPlaces),
  tripMemories: many(tripMemories),
  chatMessages: many(chatHistory),
}));

export const destinationsRelations = relations(destinations, ({ many }) => ({
  attractions: many(attractions),
  savedBy: many(savedPlaces),
}));

export const attractionsRelations = relations(attractions, ({ one }) => ({
  destination: one(destinations, {
    fields: [attractions.destinationId],
    references: [destinations.id],
  }),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  user: one(users, {
    fields: [trips.userId],
    references: [users.id],
  }),
  destination: one(destinations, {
    fields: [trips.destinationId],
    references: [destinations.id],
  }),
  itineraries: many(itineraries),
  memories: many(tripMemories),
}));

export const itinerariesRelations = relations(itineraries, ({ one }) => ({
  trip: one(trips, {
    fields: [itineraries.tripId],
    references: [trips.id],
  }),
}));

export const savedPlacesRelations = relations(savedPlaces, ({ one }) => ({
  user: one(users, {
    fields: [savedPlaces.userId],
    references: [users.id],
  }),
  destination: one(destinations, {
    fields: [savedPlaces.destinationId],
    references: [destinations.id],
  }),
  attraction: one(attractions, {
    fields: [savedPlaces.attractionId],
    references: [attractions.id],
  }),
}));

export const tripMemoriesRelations = relations(tripMemories, ({ one }) => ({
  trip: one(trips, {
    fields: [tripMemories.tripId],
    references: [trips.id],
  }),
  user: one(users, {
    fields: [tripMemories.userId],
    references: [users.id],
  }),
}));
