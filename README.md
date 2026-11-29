# Church Hub

Removing the headaches of coordination across teams in one app.

Volunteer scheduling for church teams. This started as a copy of the Medes Media Schedule site and is where the multi-church version is being built and tested. The live Medes site runs from a separate repository and Vercel project, and nothing here affects it.

A React app (TypeScript, Vite, Tailwind) in `src/`, with Node serverless functions in `api/`, hosted on Vercel (project `church-hub`), with data in that project's own Vercel Blob store.

## Layout

- `shared/roles.js` holds the roles, groups and ministry teams. The API and the web app both import it, so a new role only needs adding there.
- `api/` holds the serverless functions. `api/leader.js` serves the Production dashboard, `api/member.js` the volunteer pages, `api/kids.js` Kids Ministry, `api/band.js` the Band, and `api/ping.js` the change stamp that lets open pages refresh. `api/_lib/busy.js` stops anyone being scheduled in two ministries on the same day.
- `src/lib/` has the API client, date helpers, types and role colours.
- `src/components/` has shared building blocks; `src/components/ui/` holds generic ones like Button, Card, Badge and the calendar grid.
- `src/features/member/` is the volunteer side, and `src/features/auth/` the sign-in screens.
- `src/features/kids/` is Kids Ministry: `parent/` for parents checking in their children, `staff/` for the Kids Team (rooms and pickup, check-in desk, print station, families, messages, schedule and setup), and `shared/` for labels, QR codes, the chat box and family forms.
- `src/features/kids/stations/` holds the full-screen check-in stations under `/station/…`: the self check-in kiosk, staffed desk, pickup, print station and live board. Leaders launch them from Kids › Check-in › Stations, which also sets an optional staff exit code on the device.
- `src/features/band/` is the Band (setlists, songs and charts, members), and `src/features/diaconado/` the Diaconado lineup.
- `src/components/AppShell.tsx` is the frame every dashboard shares: ministry switcher, colour themes, refresh and sign out.
- `src/features/leader/` is the dashboard: `LeaderContext.tsx` loads the data, `selectors.ts` holds the scheduling logic (who can serve, statuses, team health), `nav.ts` lists the pages, and each page has its own file under `pages/`, `pastoral/` or `reminder/`.

## Working on it

```bash
npm install
npm run dev        # the web app only; API calls need `vercel dev` instead
npm run typecheck
npm run build
```

Vercel runs `npm run build` and serves `dist/` (see `vercel.json`). Old links like `/#leader`, `/#parent`, `/#kids` and `/#band` redirect to the new pages, so printed door posters still work.

The leader code and session secret are Vercel environment variables and never belong in this repository.

Sign-in codes by text turn on once these Vercel environment variables are set: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and either `TWILIO_FROM` (the church's texting number, like `+15551234567`) or `TWILIO_MESSAGING_SERVICE_SID`. After that, admins, volunteers and parents get a 6-digit code by text each time they sign in, and leaders can give out a one-time code when a text doesn't arrive. Until they're set, sign-in works with the password alone. The Terms and Conditions (`/terms`) and Privacy Policy (`/privacy`) name the church from `VITE_CHURCH_NAME` and give `VITE_CHURCH_CONTACT` (an email or phone number) for questions; the church name also starts each sign-in text. Set both in Vercel, then redeploy. For local testing only, `SMS_TEST=1` shows the code on screen instead of texting it (it's ignored on the live site). `api/_lib/seed.js` holds made-up sample volunteers for testing. Never commit real names, member numbers or children's details here.

Pushing to `main` publishes the test site.
