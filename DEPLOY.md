# Free online hosting — ArogyaMitra server, website and database

After this, the website and the Android app work from anywhere, and **one database stores
everything** (users, clinics, bookings, reminders, vitals, records …).

| Piece | Free service | Why |
|---|---|---|
| Database | **Turso** (hosted SQLite) — free plan: 5 GB, no credit card | Keeps the data permanently |
| Server + website | **Render** free web service | Runs `server/` and serves the website |
| Code | **GitHub** (private repository) | Render deploys from a GitHub repository |

Free-tier limits to know: Render puts the server to sleep after 15 minutes without visitors;
the first visit after that takes about a minute to wake it. Render says free instances are
not for production use — fine for a pilot or a college demo.

## 1. Create the database (Turso)

1. Sign up at https://turso.tech (free, no card).
2. Create a database (any name, e.g. `arogyamitra`; pick the region closest to India).
3. Copy its **URL** (starts with `libsql://`) and create a **database token**.
4. Put both in `server/.env` on the laptop (copy `server/.env.example` first):
   ```
   TURSO_DATABASE_URL=libsql://arogyamitra-<you>.turso.io
   TURSO_AUTH_TOKEN=<token>
   ```
5. Run `npm run server` once — it creates the tables and the demo data in Turso.
   `http://localhost:4000/api/health` shows `"database":"turso-cloud"`.
   (`npm test` always uses a throw-away local database, never Turso.)

Keep the token private: never commit `server/.env` (it is in `.gitignore`).

## 2. Put the code on GitHub

1. Sign up at https://github.com and create a **private** repository (empty, no README).
2. Install Git for Windows (https://git-scm.com/download/win), then in the project folder:
   ```
   git init
   git add .
   git commit -m "ArogyaMitra pilot"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

## 3. Deploy on Render

1. Sign up at https://render.com with your GitHub account.
2. **New → Blueprint**, pick the repository. Render reads `render.yaml`.
3. When asked, paste `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
4. Wait for the deploy. Your site is at `https://arogyamitra-<something>.onrender.com`.
   Check `https://…onrender.com/api/health` → `"database":"turso-cloud"`.

## 4. Point the app at it

In the Android app: **Profile → Server address** → `https://arogyamitra-<something>.onrender.com`
→ **Save & test**. (Or build the APK with that address as the default.)
