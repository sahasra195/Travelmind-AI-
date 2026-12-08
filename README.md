# TravelMind AI

**Tagline:** *Your Journey. Your Budget. Your Intelligence.*

TravelMind AI is a full-stack, AI-powered travel planning web application built with React, TypeScript, Tailwind CSS, Express, Drizzle ORM, PostgreSQL (Cloud SQL), Firebase Authentication, Google Gemini API, and Google Maps Platform.

---

## Project Folder Structure

```text
├── server.ts                       # Express full-stack server + Vite dev middleware + rate limiting
├── index.html                      # HTML entry point, SEO metadata, Google Fonts
├── metadata.json                   # Applet metadata & server-side Gemini capability
├── package.json                    # Scripts & dependencies
├── .env.example                    # Environment variable template (no secrets)
├── firebase-applet-config.example.json # Firebase Auth web configuration template
└── src/
    ├── main.tsx                    # React entrypoint + Maps quota listener
    ├── index.css                   # Tailwind CSS v4 + White & Sky Blue theme tokens
    ├── App.tsx                     # Root SPA router & quota banner
    ├── db/
    │   ├── schema.ts               # Drizzle PostgreSQL schema (9 relational tables)
    │   ├── drizzle.config.ts       # Drizzle Kit admin migration config
    │   ├── index.ts                # Lazy pg.Pool connection pool
    │   ├── users.ts                # User & profile upsert helpers
    │   └── seed.ts                 # Idempotent destination & attraction seeding
    ├── lib/
    │   ├── firebase.ts             # Firebase client Auth SDK (env + optional local config)
    │   ├── firebase-config.server.ts # Server-side Firebase config loader
    │   └── firebase-admin.ts       # Firebase Admin ID token verification
    ├── middleware/
    │   └── auth.ts                 # Bearer token middleware + user sync
    ├── services/
    │   ├── gemini.ts               # Server-side @google/genai itinerary & assistant services
    │   ├── weather.ts              # Google Maps Weather API + OpenWeatherMap fallback
    │   └── api.ts                  # Typed client fetch wrapper
    ├── routes/
    │   ├── destinations.ts         # GET /api/destinations & /api/destinations/:slug
    │   ├── trips.ts                # Trip CRUD, AI generation, status sync & memories
    │   ├── savedPlaces.ts          # Saved destinations & attractions API
    │   ├── assistant.ts            # Persistent AI Travel Assistant chat API
    │   ├── profile.ts              # User profile GET/PUT API
    │   └── weather.ts              # Coordinate weather lookup API
    ├── context/
    │   └── AuthContext.tsx         # Google Sign-In, Email Auth, Password Recovery
    ├── components/
    │   ├── Navbar.tsx              # Responsive 3-zone top bar & mobile drawer
    │   ├── Footer.tsx              # Clean footer with links & estimation disclaimer
    │   ├── DestinationVisual.tsx   # Photography + SVG topographic fallback
    │   ├── DestinationMap.tsx      # @vis.gl/react-google-maps AdvancedMarker map
    │   ├── SmartBudgetCalculator.tsx # 6-category budget breakdown & optimization tips
    │   └── WeatherWidget.tsx       # Live weather & forecast panel
    ├── pages/
    │   ├── HomePage.tsx            # Hero, search, categories, featured destinations
    │   ├── ExplorePage.tsx         # Multi-filter destination catalog
    │   ├── DestinationDetailPage.tsx # Attractions, activities, map, weather & save
    │   ├── PlannerPage.tsx         # 12-field AI trip form, edit, save, PDF download
    │   ├── TripsPage.tsx           # Upcoming, Ongoing, Recent & Saved trips dashboard
    │   ├── TripDetailPage.tsx      # Itinerary detail, status updates & travel memories
    │   ├── AssistantPage.tsx       # AI Travel Assistant chat with trip context
    │   ├── SavedPlacesPage.tsx     # Bookmarked destinations & attractions
    │   ├── AuthPage.tsx            # Sign in, Sign up & Password recovery
    │   └── ProfilePage.tsx         # User profile & preferences
    ├── types/
    │   └── travel.ts               # Shared TypeScript interfaces
    └── utils/
        └── pdfExport.ts            # Client-side PDF itinerary generator (jsPDF)
```

---

## Architecture & Runtime Adaptation Note

In this AI Studio Node.js runtime, the backend is implemented as a TypeScript Express server (`server.ts`) paired with Drizzle ORM, PostgreSQL (Cloud SQL), and Firebase Authentication (replacing Python/FastAPI/Supabase while providing full REST APIs, relational tables, input validation, and protected authentication).

---

## Database Schema (PostgreSQL)

Nine relational tables defined in `src/db/schema.ts`:
1. `users` — Authenticated user identity (`uid`, `email`, `display_name`, `photo_url`)
2. `user_profiles` — Traveler preferences (`home_city`, `preferred_currency`, `travel_style`, `dietary_preferences`, `accessibility_notes`, `bio`)
3. `destinations` — Curated global destinations catalog with coordinates, budget tier, tips, and categories
4. `attractions` — Landmark & attraction records linked via foreign key to `destinations`
5. `trips` — User-owned trip records with dates, timezone, traveller breakdown, budget breakdown, and automatic status
6. `itineraries` — Day-wise morning/afternoon/evening activities, restaurants, stay & transit suggestions linked to `trips`
7. `saved_places` — Bookmarked destinations and attractions per user
8. `trip_memories` — Personal travel journal notes, actual spending, and uploaded trip photos linked to `trips`
9. `chat_history` — Persistent AI Travel Assistant message history per user & session

---

## Required Environment Variables

See `.env.example`:
- `GEMINI_API_KEY` — Server-side Gemini API key (configured via Secrets)
- `VITE_GOOGLE_MAPS_API_KEY` — Browser-scoped Google Maps Platform API key
- `GOOGLE_MAPS_API_KEY` / `OPENWEATHER_API_KEY` — Optional server-side weather lookup keys
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — Cloud SQL PostgreSQL credentials

---

## Setup, Development & Deployment

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment & Firebase:**
   - Copy `.env.example` to `.env` and set your API keys and database credentials.
   - Copy `firebase-applet-config.example.json` to `firebase-applet-config.json` and fill in your Firebase project settings (or set `VITE_FIREBASE_*` and `FIREBASE_PROJECT_ID` in `.env`).
3. **Push database schema:**
   Use `drizzle-kit push` (configured in `src/db/drizzle.config.ts`).
4. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Type-check & build for production:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```
5. **Authentication Note:**
   Google Sign-In is enabled out-of-the-box. To also enable Email/Password sign-up and password recovery, turn on the Email/Password provider in Firebase Console under **Authentication > Sign-in method**.
