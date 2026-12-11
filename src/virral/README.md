# virral-shared (v1)

Shared look for every Virral app (Social, Content, later Website). Source of truth lives in
`~/Downloads/virral-shared/`; `sync.sh` copies it into each app. **Edit here, never the copies.**

| File | What it is |
|---|---|
| `theme.css` | Tailwind v4 `@theme` tokens: colours, font, radius, shadows. Also plain CSS variables. |
| `Logo.tsx` | `Logo` (the mark) and `Wordmark` ("virral"). Placeholder mark: "Repost loop". |
| `logo.svg` | The mark as a file (favicons, emails). |
| `module.ts` | `VirralModule` manifest type + `VIRRAL_APPS` (app switcher list). |

Where the copies go:
- Social: `src/virral/`
- Content: `client/src/virral/shared/`

Not shared yet (each app keeps its own until both use the same components): Button, Card, Sidebar, PageHeader.
