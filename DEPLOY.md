# Running Skipli Social for real (Firestore + Heroku)

The app has two data modes (`VITE_API_MODE`):

- `mock`: offline demo. Everything lives in the browser's localStorage. No sign-in.
- `http`: the real server (`server/`). Data is stored in Firestore, and people sign in with an **access link + PIN**.

The server runs the same app logic as the demo (`src/api/mock/mockApi.ts`), one restaurant at a time. Screens never change between modes.

## How it fits together

| Part | Where |
| --- | --- |
| Pages (React) | `src/` → built to `dist/` |
| API: `/api/rpc`, `/api/access/*`, `/api/media/upload` | `server/api.ts` |
| AI: `/api/ai/*` | `server/ai/` |
| Google sign-in: `/api/auth/google/*` | `server/google/oauth.ts` |
| Data | `server/data/` (Firestore; without credentials, local `.data/`) |
| Production server | `server/main.ts` → `dist-server/main.js` (`npm start`) |

Firestore layout:
- `restaurants/{id}`: restaurant and settings.
- `restaurants/{id}/{users|posts|media|…}/{itemId}`: one document per item.
- `accessLinks/{id}`: access links, kept top level so a link can be found before sign-in.
- `pinAttempts/{code}`: wrong-PIN counter shared by every server instance.

Photos and videos go to Cloud Storage at `restaurants/{id}/media/…`.

Each server process keeps restaurants in memory. Before every request it reads the restaurant's revision, which costs one read, and reloads only if someone else saved. Every save runs in a transaction that checks the revision, and retries on fresh data if another process saved first. This makes it safe to run several processes on one database at once: Vercel instances, Heroku dynos, or a laptop running `npm run dev`.

## 1. Firebase (once)

1. Go to https://console.firebase.google.com and click **Add project**. Choose the existing Google Cloud project "Skipli Social", or the company's project.
2. Open **Build → Firestore Database → Create database**.
   - Choose **Production mode**. Clients can't read or write directly; only the server can.
   - Location: `nam5 (us-central)`.
3. Optional, for uploads over 900 KB: open **Build → Storage → Get started**. This needs the Blaze plan, which still has a free tier.
4. Open **Project settings → Service accounts → Generate new private key**. A JSON file downloads; keep it secret.
5. Fill in `.env.local`:
   ```
   FIREBASE_SERVICE_ACCOUNT=<output of: base64 -i path/to/key.json | tr -d '\n'>
   FIREBASE_STORAGE_BUCKET=<project-id>.firebasestorage.app
   SESSION_SECRET=<output of: openssl rand -hex 32>
   VITE_API_MODE=http
   ```

## 2. Run locally

```
npm run bootstrap -- --name "Bluebird Noodle House"   # creates a restaurant and prints the owner's link + PIN
npm run dev                                           # http://localhost:3300, then open the printed link
```

For a new owner link: `npm run bootstrap -- --owner-link <restaurantId>`.

## 3a. Vercel (demo)

`vercel.json` sends every `/api/*` request to one function, `api/index.js`. That function runs the server bundle `npm run build` puts in `dist-server/`. Every other path serves the app.

1. Push the repo to GitHub.
2. In Vercel: **Add New → Project → Import** the repo. The settings come from `vercel.json`, so leave them as they are.
3. **Environment Variables**: paste the contents of `.env.local`. Vercel accepts a whole .env file. Or add these one by one:
   - `FIREBASE_SERVICE_ACCOUNT`, `SESSION_SECRET`
   - `GEMINI_API_KEY`, `GROQ_API_KEY`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - `VITE_API_MODE=http`, `VITE_AI_MODE=live`, `VITE_GOOGLE_MODE=live`
   - `FIREBASE_STORAGE_BUCKET`, if Storage is on
4. Click **Deploy**.
5. Sign in at `https://<app>.vercel.app/join/<code>`. Access links work on any address that uses the same Firestore.
6. For Google sign-in, add `https://<app>.vercel.app/api/auth/google/callback` to the OAuth client's redirect URIs.

Limits on Vercel:
- One upload can be at most 4.5 MB.
- The Hobby plan is for non-commercial use.

## 3b. Heroku

```
heroku create skipli-social-demo
heroku config:set NODE_ENV=production VITE_API_MODE=http VITE_AI_MODE=live VITE_GOOGLE_MODE=live \
  FIREBASE_SERVICE_ACCOUNT="$(base64 -i key.json | tr -d '\n')" FIREBASE_STORAGE_BUCKET=<project-id>.firebasestorage.app \
  SESSION_SECRET="$(openssl rand -hex 32)" GEMINI_API_KEY=… GROQ_API_KEY=… GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=…
git push heroku main          # Heroku runs `npm run build`, then `npm start` (Procfile); several dynos are fine
heroku run node dist-server/bootstrap.js --name "Bluebird Noodle House" --url https://<app>.herokuapp.com
```

`VITE_*` values are read when Heroku builds the app, so set them before pushing.

For Google sign-in, add `https://<app>.herokuapp.com/api/auth/google/callback` to the OAuth client's **Authorized redirect URIs**.

## Not done yet

- **Posting to the platforms for real.** "Publish" still only marks posts as published. Each platform needs its own API work and app review.
- **Scheduled posts while no one has the app open.** Due posts are published on the next request to that restaurant. A Heroku Scheduler job can trigger this.
- **Owners sign in with the same link + PIN as staff.** Signing in with the Skipli Now account can replace this later.
