# RENZU — Gaming, Creativity & Technology Platform

**RENZU** is a self-contained, full-stack web platform combining gaming journalism, an AI prompt discovery library, a creative software & projects showcase, a PostgreSQL-backed media vault, and a private administration CMS (`/renzu-control`).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Motion, Lucide React
- **Backend:** Express (Node.js) serving both `/api/*` endpoints and the SPA frontend
- **Database:** PostgreSQL (configured for **Neon** or any compatible PostgreSQL provider)
- **ORM & Schema Management:** Drizzle ORM + Drizzle Kit + `pg`
- **Admin Security:** Server-side `scrypt` hashed passcode (14+ characters), sliding-window IP rate limiting, HMAC-SHA256 Bearer session tokens, and optional Firebase Google Sign-In

---

## Prerequisites

- **Node.js** v20+ (v22 recommended)
- **npm** v10+
- A **Neon PostgreSQL** database (or any local/hosted PostgreSQL 15+ instance)

---

## Quick Start (Local Development)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy the environment template and add your PostgreSQL (Neon) credentials:

```bash
cp .env.example .env
```

Edit `.env` with your Neon connection details (either Option A or Option B):

**Option A — Split PostgreSQL variables (recommended):**
```env
SQL_HOST="ep-your-project-pooler.region.aws.neon.tech"
SQL_PORT="5432"
SQL_USER="your_neon_user"
SQL_PASSWORD="your_neon_password"
SQL_DB_NAME="neondb"
SQL_SSL="true"
PORT="3000"
SESSION_SECRET="replace-with-a-64-char-random-hex-secret"
```

**Option B — Standard Neon `DATABASE_URL`:**
```env
DATABASE_URL="postgresql://user:password@ep-your-project.region.aws.neon.tech/neondb?sslmode=require"
PORT="3000"
SESSION_SECRET="replace-with-a-64-char-random-hex-secret"
```

> **SSL behavior:** When `SQL_SSL` is omitted, RENZU automatically enforces verified TLS (`rejectUnauthorized: true`) for remote hosts such as Neon (`*.neon.tech`), and disables TLS for `localhost` / `127.0.0.1` and Unix sockets. You can override this explicitly with `SQL_SSL="true"` or `SQL_SSL="false"`.

### 3. Push Database Schema

Apply all 15 PostgreSQL tables defined in `src/db/schema.ts` to your Neon / PostgreSQL database:

```bash
npm run db:push
```

To generate versioned SQL migration files instead (stored in `./drizzle/`):

```bash
npm run db:generate
npm run db:migrate
```

### 4. Seed Initial Platform Data (Safe & Idempotent)

Populate initial site settings, homepage sections, categories, sample content, placeholder creators, and downloadable sample files without duplicating existing records:

```bash
npm run db:seed
```

Re-running `npm run db:seed` against an already initialized database is safe—it preserves all existing tables and user edits without creating duplicates.

### 5. Run the Development Server

```bash
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## Production Build & Deployment

### Build & Run Locally

```bash
npm install
npm run db:push
npm run db:seed
npm run build
npm run start
```

- `npm run build` compiles the React application into `dist/` and copies unbundled static image assets (`src/assets/`) into `dist/src/assets/`.
- `npm run start` launches Express in production mode (`tsx server.ts --prod`, works identically on Windows, macOS, and Linux), serving both the API and the compiled static frontend on `PORT` (default `3000`).

### Hosting Provider Deployment Notes (Railway, Render, Fly.io, VPS, Docker)

1. Set environment variables in your hosting provider dashboard (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_SSL=true` — or `DATABASE_URL` — plus `SESSION_SECRET`, and optionally `RENZU_ADMIN_PASSCODE`).
2. **Build Command:** `npm install && npm run build`
3. **Pre-deploy / Release Command (optional):** `npm run db:push && npm run db:seed`
4. **Start Command:** `npm run start`
5. **Health Check Endpoint:** `GET /api/health` (returns HTTP `200` with JSON `{ "status": "ok", ... }`)

---

## Private Administration Dashboard (`/renzu-control`)

Navigate to `/renzu-control` to manage the entire platform (Site Settings, Homepage Sections, News, Gaming Zone, AI Prompt Library, Projects, Creators, Social Links, Media Vault, and Security).

### Administrator Authentication

- **First-run setup (recommended):** Leave `RENZU_ADMIN_PASSCODE` unset, visit `/renzu-control`, and create your private 14+ character administrator passcode. It is hashed server-side using Node's `crypto.scryptSync` with a random salt and persisted in the `admin_config` PostgreSQL table. Once claimed, first-run initialization locks permanently.
- **Environment-managed passcode:** Set `RENZU_ADMIN_PASSCODE` (14+ characters) in `.env` to enforce the passcode via environment variables.
- **Session secret:** Set a persistent 32+ byte `SESSION_SECRET` in production so admin sessions stay valid across server restarts.
- **Optional Google Sign-In:** Disabled by default for standalone portability. To enable it, configure `ADMIN_ALLOWED_EMAILS`, `FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_*` variables in `.env`.

---

## Available npm Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start Express + Vite middleware dev server on `PORT` (default `3000`) |
| `npm run build` | Build production React bundle & assets into `dist/` |
| `npm run start` | Run production server (`dist/` static serving + API routes) |
| `npm run db:push` | Sync Drizzle schema (`src/db/schema.ts`) to PostgreSQL |
| `npm run db:generate` | Generate SQL migration files into `./drizzle/` |
| `npm run db:migrate` | Run generated Drizzle SQL migrations |
| `npm run db:seed` | Safely seed initial content (idempotent, preserves existing data) |
| `npm run lint` | Run TypeScript static type checking (`tsc --noEmit`) |
| `npm run clean` | Remove the `dist/` build directory |

---

## Project Structure

```text
├── server.ts                   # Express API server, auth routes, media vault & SPA serving
├── vite.config.ts              # Vite + Tailwind v4 build config & asset copy plugin
├── .env.example                # Complete environment configuration template
├── .gitignore                  # Protects .env, node_modules, dist, and local secrets
└── src/
    ├── db/
    │   ├── config.ts           # Portable Neon / PostgreSQL config & env validation
    │   ├── index.ts            # Lazy PostgreSQL pg.Pool & Drizzle client
    │   ├── schema.ts           # 15 PostgreSQL tables (Drizzle ORM)
    │   ├── repository.ts       # Public & admin data access layer
    │   ├── seed.ts             # Idempotent platform seeder
    │   ├── seed-cli.ts         # CLI runner for `npm run db:seed`
    │   └── drizzle.config.ts   # Drizzle Kit configuration
    ├── lib/
    │   ├── security.ts         # scrypt hashing, HMAC sessions, rate limiter, URL sanitizers
    │   ├── firebase.ts         # Optional client Google Sign-In helper
    │   ├── firebase-admin.ts   # Optional server Firebase token verifier
    │   └── api.ts              # Frontend API client
    ├── middleware/
    │   └── adminAuth.ts        # Bearer session & optional Firebase admin middleware
    ├── context/
    │   └── PlatformContext.tsx # Global public bootstrap state
    ├── components/             # Layout, Navbar, Footer, SearchModal, Preloader, cards
    ├── pages/                  # Home, News, Gaming Zone, AI Prompts, Projects, Detail views
    └── pages/admin/            # /renzu-control SaaS CMS dashboard & 11 management modules
```
