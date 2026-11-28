# Church Hub

Removing the headaches of coordination across teams in one app.

Volunteer scheduling for church teams. This started as a copy of the Medes Media Schedule site and is where the multi-church version is being built and tested. The live Medes site runs from a separate repository and Vercel project, and nothing here affects it.

A React app (TypeScript, Vite, Tailwind) in `src/`, with Node serverless functions in `api/`, hosted on Vercel (project `church-hub`), with data in that project's own Vercel Blob store.

## Layout

- `shared/roles.js` holds the roles, groups and ministry teams. The API and the web app both import it, so a new role only needs adding there.
- `api/` holds the serverless functions. `api/leader.js` serves the dashboard, `api/member.js` the volunteer pages, and `api/ping.js` the change stamp that lets open pages refresh.
- `src/lib/` has the API client, date helpers, types and role colours.
- `src/components/` has shared building blocks; `src/components/ui/` holds generic ones like Button, Card, Badge and the calendar grid.
- `src/features/member/` is the volunteer side, and `src/features/auth/` the sign-in screens.
- `src/features/leader/` is the dashboard: `LeaderContext.tsx` loads the data, `selectors.ts` holds the scheduling logic (who can serve, statuses, team health), `nav.ts` lists the pages, and each page has its own file under `pages/`, `pastoral/` or `reminder/`.

## Working on it

```bash
npm install
npm run dev        # the web app only; API calls need `vercel dev` instead
npm run typecheck
npm run build
```

Vercel runs `npm run build` and serves `dist/` (see `vercel.json`). Old `/#leader` links redirect to `/leader`.

The leader code and session secret are Vercel environment variables and never belong in this repository. `api/_lib/seed.js` holds made-up sample volunteers for testing. Never commit real names, member numbers or children's details here.

Pushing to `main` publishes the test site.
