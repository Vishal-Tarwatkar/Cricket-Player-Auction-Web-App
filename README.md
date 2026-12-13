# Season 7 Cricket Player Auction Web App

A real-time, stadium-inspired cricket player auction control room built with **Vite + React**, **Tailwind CSS**, **React Router**, and **Firebase** (Authentication, Cloud Firestore, and Storage). Designed to be straightforward for a beginner to run, understand, and deploy as a static site on **Vercel** or **Render**.

---

## Features

- **Live Auction Control Room (`/auction`)**: Real-time player spotlight (photo, specialty/expertise, base price), quick-bid increment buttons, 10-team grid with live purse & squad counters, atomic **Sold** / **Unsold** controls with confirmation dialogs, sequential or random player draw, and round-complete transitions to the **Unsold** queue.
- **Players Pool (`/players`)**: Searchable and filterable directory across `Available`, `Sold`, and `Unsold` statuses plus specialty and sorting.
- **Teams Overview (`/teams`) & Team Roster (`/teams/:teamId`)**: Live purse spent/remaining, squad progress, specialty breakdown, and exportable per-team "player sheet" (CSV).
- **Audit History (`/history`)**: Chronological, append-only log of sales, unsold results, round changes, config updates, and explicit admin corrections—with timestamps and acting users.
- **Admin Console (`/admin`)**: Season rules, team CRUD, individual player management with Firebase Storage photo upload or photo URLs, CSV bulk import with row-level validation errors, explicit audited sold-player corrections, user role management, and clearly labeled synthetic demo data seeding/removal.
- **Role-Based Security**: Three roles (`admin`, `operator`, `viewer`) enforced in `firestore.rules` and `storage.rules`.

---

## Project Structure

```text
├── .env.example                 # Template for Firebase Web SDK environment variables
├── firestore.rules              # Cloud Firestore Security Rules (roles & sold-player locks)
├── storage.rules                # Firebase Storage Rules (image uploads by Admins)
├── vercel.json                  # SPA direct-route fallback rewrite for Vercel
├── public/
│   └── _redirects               # SPA direct-route fallback rewrite for Render Static Site
└── src/
    ├── components/              # Reusable UI (Layout, AuthModal, ConfirmDialog, PlayerAvatar, Badges)
    ├── context/                 # React contexts (AuthContext, SeasonContext)
    ├── data/                    # Clearly labeled synthetic demo dataset (10 teams, 100 players)
    ├── lib/
    │   ├── firebase.js          # Firebase app initialization
    │   ├── auctionRules.js      # Pure validation & player-selection rules
    │   ├── csvParser.js         # CSV parser + row-level validator + sample CSV
    │   └── formatters.js        # Currency, compact price, and timestamp formatters
    ├── pages/                   # Route pages (/auction, /players, /teams, /teams/:teamId, /history, /admin)
    ├── services/                # Firestore & Auth data-access layer
    │   ├── authService.js
    │   ├── auctionService.js    # Atomic Firestore transactions for auction state & sales
    │   └── adminService.js      # Season config, teams, players, CSV import, storage, demo tools
    ├── App.jsx                  # React Router routes and providers
    └── index.css                # Tailwind CSS v4 + stadium theme utilities
```

---

## Firestore Data Model

- `config/bootstrap` — One-time lock document created when the First Admin registers (`initialized: true`, `firstAdminUid`, `createdAt`).
- `users/{uid}` — User profile (`email`, `displayName`, `role`: `'admin' | 'operator' | 'viewer'`, `createdAt`, `updatedAt`).
- `seasons/{seasonId}` (default `season-7`) — Season configuration (`name`, `currencyLabel`, `currencyPosition`, `basePrice`, `bidStep`, `enablePurseLimit`, `defaultTeamPurse`, `enableSquadLimit`, `maxSquadSize`, `playerOrder`).
- `seasons/{seasonId}/auction/state` — Live auction state (`status`: `'idle' | 'active' | 'round_complete'`, `roundNumber`, `roundPool`: `'available' | 'unsold'`, `currentPlayerId`, `currentBid`, `leadingTeamId`, `leadingTeamName`, `updatedAt`, `updatedBy`).
- `seasons/{seasonId}/teams/{teamId}` — Team records (`name`, `shortName`, `color`, `logoUrl`, `captainName`, `purseLimit`, `spent`, `playerCount`, `isDemo`).
- `seasons/{seasonId}/players/{playerId}` — Player records (`name`, `specialty`, `photoUrl`, `basePrice`, `status`: `'available' | 'sold' | 'unsold'`, `orderIndex`, `soldToTeamId`, `soldToTeamName`, `soldPrice`, `soldInRound`, `soldAt`, `lastUnsoldRound`, `isDemo`).
- `seasons/{seasonId}/history/{eventId}` — Append-only audit trail (`type`, `playerId`, `playerName`, `teamId`, `teamName`, `amount`, `roundNumber`, `note`, `previousState`, `actorUid`, `actorEmail`, `actorName`, `actorRole`, `timestamp`).

---

## Local Installation & Running

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `.env.local`:**
   Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials (see Firebase Setup below).
3. **Start the development server:**
   ```bash
   npm run dev
   ```
4. **Build for production:**
   ```bash
   npm run build
   ```

---

## Firebase Project Setup

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a project.
2. **Enable Authentication:**
   - Open **Build → Authentication → Get started**.
   - Enable **Email/Password** (and optionally **Google**).
3. **Create Cloud Firestore:**
   - Open **Build → Firestore Database → Create database**.
   - Start in production mode, then deploy/paste the rules from [`firestore.rules`](firestore.rules).
4. **Player Photos (100% Free — No Firebase Blaze/Storage Needed):**
   - **Built-in Free Compression (Zero Setup):** Uploading an image in **Admin → Players & CSV** automatically resizes and compresses it in your browser (~15–35 KB JPEG) and stores it in Firestore's free Spark tier.
   - **Optional Free Cloudinary CDN:** To host full-resolution images externally for free (no credit card), create a free [Cloudinary](https://cloudinary.com/) account, add an **Unsigned Upload Preset** (**Settings → Upload → Upload presets**), and set `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` in `.env.local`.
   - **External Image URL:** Paste any public `https://...` image URL (e.g., from ImgBB, GitHub, or Cloudinary).
5. **Register a Web App & Copy Credentials:**
   - Go to **Project Settings → General → Your apps → Web (`</>`)**.
   - Copy the config values into `.env.local`:
     ```env
     VITE_FIREBASE_API_KEY=...
     VITE_FIREBASE_AUTH_DOMAIN=...
     VITE_FIREBASE_PROJECT_ID=...
     VITE_FIREBASE_STORAGE_BUCKET=...
     VITE_FIREBASE_MESSAGING_SENDER_ID=...
     VITE_FIREBASE_APP_ID=...
     VITE_DEFAULT_SEASON_ID=season-7
     ```
   - Never commit `.env.local` or any Firebase Admin service account JSON files.

---

## First-Admin Setup (No Hardcoded Passwords)

1. Open the running app and click **Sign In** → **Register** (or sign in with Google).
2. Because `config/bootstrap` does not exist yet in your fresh Firestore database, the app displays a **"Claim First Admin Role"** banner and button.
3. Click **Claim First Admin Role**. A Firestore transaction atomically creates `config/bootstrap` and sets your `users/{uid}` role to `admin`.
4. Once `config/bootstrap` exists, Firestore Security Rules permanently block anyone else from self-promoting to Admin.
5. Additional **Operators** and **Admins** are promoted from **Admin → Users & Roles** after they sign in.

*(Alternative via Firebase Console: sign in once so `users/{uid}` is created, then edit your document's `role` field to `"admin"` in Firestore Console and create `config/bootstrap` with `{ initialized: true, firstAdminUid: "<your-uid>" }`.)*

---

## CSV Format & Player Photos

In **Admin → Players & CSV**, you can paste CSV text or upload a `.csv` file:

```csv
name,specialty,base_price,photo_url
Player One,Batsman,1000,
Player Two,Bowler,1000,https://example.com/photos/player-two.jpg
Player Three,All-Rounder,1500,
Player Four,Wicketkeeper,1000,
```

- **Required columns:** `name`, `specialty` (also accepts aliases like `expertise`, `role`, `category`).
- **Optional columns:** `base_price` (falls back to the season default base price if blank), `photo_url` (must start with `http://` or `https://` if provided).
- Row-level validation highlights missing fields, duplicate names, invalid numbers, or malformed URLs before importing.
- You can also upload player images directly from the **Add Single Player** form (automatically uploads to Cloudinary if configured, or compresses into a lightweight avatar in Firestore for free—no Firebase Storage paid plan required).

---

## Deploying Firestore & Storage Rules

Using the Firebase CLI (`npm install -g firebase-tools`):

```bash
firebase login
firebase init firestore storage   # select your project and point to firestore.rules / storage.rules
firebase deploy --only firestore:rules,storage
```

Or copy-paste the contents of `firestore.rules` and `storage.rules` directly into the **Rules** tabs in the Firebase Console.

---

## Deployment: Vercel (Recommended)

`vercel.json` is already included to rewrite all routes (`/auction`, `/players`, `/teams/:teamId`, etc.) to `/index.html`.

1. Push your repository to GitHub/GitLab/Bitbucket (verify `.env.local` is NOT committed).
2. In [Vercel](https://vercel.com/), click **Add New → Project** and import your repo.
3. Framework Preset: **Vite** (`npm run build`, output directory `dist`).
4. Add your `VITE_FIREBASE_*` environment variables in Vercel **Project Settings → Environment Variables**.
5. Deploy, and add your Vercel domain (`your-app.vercel.app`) to **Firebase Console → Authentication → Settings → Authorized domains** if using Google Sign-In.

---

## Deployment: Render Static Site

No backend server is required—Firebase handles auth, database, and storage directly. `public/_redirects` (`/* /index.html 200`) is already included so direct React Router links work on Render Static Sites.

1. In [Render](https://render.com/), click **New → Static Site** and connect your repository.
2. Set:
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
3. Add your `VITE_FIREBASE_*` variables under **Environment → Environment Variables**.
4. In Render **Redirects/Rewrites**, confirm `/*` → `/index.html` (Rewrite `200`) is active (automatically read from `public/_redirects` or configurable in the dashboard).
5. Add your Render domain (`your-app.onrender.com`) to Firebase Auth **Authorized domains** if using Google Sign-In.

---

## Configuration Choices You Can Change Later

| Choice | Default | Where to Change |
| --- | --- | --- |
| Season ID | `season-7` | `VITE_DEFAULT_SEASON_ID` in `.env.local` |
| Currency label & format | `PTS` (suffix, e.g. `1,000 PTS`) | **Admin → Season & Controls** |
| Default base price & bid step | `1000` / `200` | **Admin → Season & Controls** |
| Player draw order | `sequential` (can switch to `random`) | **Admin → Season & Controls** |
| Purse & squad limits | Enabled (`25,000` purse, `12` max squad) | **Admin → Season & Controls** (toggleable) |
| Public vs login-only read | Publicly readable for live spectators | Change `allow read: if true;` to `if isSignedIn();` in `firestore.rules` |
| Sold-player immutability | Locked for Operators; Admin correction only | Enforced in `firestore.rules` and **Admin → Corrections** |
