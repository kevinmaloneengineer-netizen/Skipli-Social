# Skipli Social

Create once, post everywhere. Restaurant staff create posts, owners approve them, and Skipli publishes to Facebook, Instagram, Threads, TikTok and Google Business Profile from one place.

## Run

```bash
npm install
npm run dev        # http://localhost:3300
npm run build      # typecheck + production build
```

Copy `.env.example` to `.env.local` to change settings:

| Variable | Default | Purpose |
|---|---|---|
| `VITE_BASE_PATH` | `/` | Serve the app under a sub-path, e.g. `/social/` inside the shared Skipli dashboard |
| `VITE_API_MODE` | `mock` | Data source. `mock` = localStorage demo data |

Demo helpers: use the avatar menu → **Demo: view as** to switch between owner and staff and try the approval flow. Run `skipliSocial.reset()` in the browser console to restore the sample restaurant.

## Structure

```
src/
  styles/theme.css     Design tokens (colors, fonts, radii) — the only place colors live
  api/
    types.ts           Domain types shared by UI and every API implementation
    client.ts          SocialApi interface — the contract with the backend
    index.ts           Picks the implementation (mock today, HTTP later)
    hooks.ts           React Query hooks — screens only use these
    mock/              localStorage implementation + demo seed data
  domain/              Pure rules: platform limits/validation, permissions, placeholders, recurrence
  components/          Shared UI (ui/ primitives, previews, caption editor, media picker)
  features/            One folder per page (overview, calendar, posts, composer, approvals,
                       campaigns, library, insights, channels, settings, notifications)
  app/                 Router, sidebar layout
```

### Screens and URLs

Every task has its own page and URL inside the app shell (sidebar + breadcrumbs). No side drawers.

| URL | Page |
| --- | --- |
| `/overview` | What needs attention, this week's schedule, last 7 days |
| `/calendar` | Month / list view with Status · Channel · Campaign filters |
| `/posts` | All posts with tabs (Drafts, Scheduled, Published, Needs attention) and search |
| `/posts/new`, `/posts/:id/edit` | Composer: Channels → Content → Platform settings → Publishing, live checklist and preview |
| `/posts/:id` | Post details: review/approve, delivery per channel, performance, comments, activity |
| `/approvals` | Review queue (oldest first) and posts sent back with notes |
| `/campaigns`, `/campaigns/:id` | Campaign list and campaign page with its posts |
| `/library` | Photos & videos, caption templates |
| `/insights`, `/insights/:channelId` | Per-channel performance |
| `/channels`, `/channels/connect` | Connected channels; 3-step connect (platform → sign in → pick pages) |
| `/settings/:section` | AI assistant, post defaults, placeholders, approval reviewers |

### Rules for the upcoming monorepo

- **Theme**: components use token utilities (`bg-brand-600`, `text-ink-muted`, `border-line`). Move `src/styles/theme.css` into the shared package to re-brand all apps at once.
- **Data**: components never touch `api` or storage directly — only hooks from `src/api/hooks.ts`.
- **Backend swap**: write `HttpSocialApi implements SocialApi` and return it from `src/api/index.ts` when `VITE_API_MODE=http`. No screen changes.
- **Sub-path**: routing uses `import.meta.env.BASE_URL`, so the app runs at `/` or under `VITE_BASE_PATH`.

## What the mock simulates

- Publishing queue: scheduled posts publish when their time passes; recurring posts publish a copy and move to the next date.
- Per-platform validation (caption length, hashtags, media rules, Google offer/event fields).
- Failures: expired connections (Threads in the demo) and TikTok's unaudited-app limit (public posts fail until set to Followers / Only me).
- Approval workflow with notifications, permissions (owner / manager / staff, reviewer list) and "request changes" notes.
- Placeholders (`{{order_link}}`, …) resolved at publish time.
- Demo photos are real food photos in `public/demo/` (Wikimedia Commons, CC0 / CC BY / CC BY-SA). Credits: `public/demo/CREDITS.md`. If you change the seed, bump `DB_VERSION` in `src/api/mock/seed.ts` so browsers reload the demo data.
- Channel sign-in: `accounts.authorize()` returns the pages/profiles the user manages, `accounts.connect()` adds the chosen ones.
