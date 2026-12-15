# Mock mode

Run the frontend with no backend, no Keycloak and no Docker. API calls are answered by
[MSW](https://mswjs.io) (Mock Service Worker) and login is replaced by a mock auth module.
The rest of the app (services, stores, components) runs the same code as against the real backend.

```bash
npm install
npm run dev:mock
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Real services and Keycloak (compose stack) |
| `npm run dev:mock` | Mock mode, nothing else needed |
| `npm run build` | Production build; fails if mock code leaked into `dist/` |

## Logging in

Add `?as=<user>` to any URL to be logged in as that user right away. It also switches user when you are already logged in:

```
http://localhost:5173/?as=bob
```

Seeded users: `anna`, `bob`, `cecilia`, `david`. Any user created in the mock database works too. Opening the app while logged out logs in as `anna` (or the `?as=` user if the param is in the URL).
Logging out clears the choice, so it logs you in as `anna` again.

Seed data (`src/mocks/seed.ts`): anna is a contact of bob and cecilia, david has a pending request to anna,
and there is one direct chat (anna and bob) and one group ("Project Vilu").

## User switcher and creating users

In mock mode a purple pill (`mock: bob`) sits in the bottom-right corner. Click it to:

- close it again with the ×, Esc, a click outside the panel, or the pill itself,
- see every user in the mock database and switch to one with a click,
- create a new user (username `a-z 0-9 _ . - @`, case ignored; if left empty it is taken from the display name) and log in as them,
- log out, or reset all data to the seed.

New users are stored in the mock database (`localStorage`), so they can be searched, added as friends and chatted with
from other users, and `?as=<username>` works for them. For permanent users that survive a reset, add them to
`seedUsers` in `src/mocks/seed.ts` (and to `MOCK_USER_IDS` in `src/mocks/session.ts` if you want a fixed id).
The panel lives in `src/mocks/panel.ts`.

## Useful URL flags and console helpers

| Flag | Effect |
| --- | --- |
| `?mock=slow` | Adds 2 s latency to every API call (test loading states) |
| `?mock=500` | Every API call fails with 500 (test error states) |
| `?mock-reset` | Resets the data to the seed on load |
| `?mock-crowd` | Resets the data and adds 30 users (20 of them anna's friends) and 5 groups |
| `?mock-download-ttl=5` | File download links expire after 5 s instead of 10 min (test the URL refresh) |

Uploaded file bytes are kept in memory only, so after a reload their messages stay but the files show a placeholder.

`__mockReset()` in the browser console does the same as `?mock-reset` and reloads.

Data is kept in `localStorage` (`mock.db.v2`), so it survives reloads. Mock mode needs no `public/config.json`.

## Layout

```
src/mocks/
  auth.mock.ts          replaces @/lib/auth in mock mode (Vite alias)
  authExportsMatchReal.ts  type guard: fails vue-tsc if its exports drift from the real auth module
  session.ts            which seeded user is logged in
  panel.ts              floating user switcher / user creator
  seed.ts               fake users, relations, conversations, messages
  db.ts                 in-memory database persisted to localStorage
  browser.ts            MSW worker
  handlers/
    index.ts            collects handlers, serves a fake /config.json
    users.ts            /api/v1/users/*
    conversations.ts    /api/v1/conversations/*
    responses.ts        error responses in the services' format, pagination
    withLoggedInCaller.ts  wraps every handler: simulated latency/failures, login check, gives `callerId`
```

## Adding a new endpoint

1. Agree on the shape (path, body, response) and note it in `design.md`.
2. Add the types in `src/types/api.ts`.
3. Add the service function in `src/services/*.ts`. This is real code and does not change later.
4. Add a handler in `src/mocks/handlers/` (and seed or `db` state if needed). Type it with the types from step 2.
   Use `*/api/...` as the URL so it matches any origin and wrap the resolver in `withLoggedInCaller(...)`
   to get `callerId`. Call `saveDb()` after changing data.
5. Build the UI and iterate with `npm run dev:mock`. A missing handler shows a warning in the console.
6. Implement the real endpoint in the backend service, then verify with `npm run dev` against the compose stack.
   If the real response differs, fix the types, the mock and the service so they agree.

No nginx or Traefik change is needed unless you add a new top-level prefix like `/api/v1/notifications`.

Keep mocks realistic: same error body (`code`, `status`, `message`), same 404/403/422 cases, same pagination.
Otherwise mock mode hides bugs that only show up against the real backend.

## How it stays out of production

- The auth alias in `vite.config.ts` and the dynamic import in `src/main.ts` only apply when `MODE === 'mock'`.
- `npm run build` runs `scripts/check-no-mocks.mjs`, which deletes `dist/mockServiceWorker.js` and fails
  if mock code is found in the bundle.
- Keep seed data fake. Never copy real users, emails or tokens into `src/mocks/`.

## Troubleshooting

- **Nothing is mocked / real requests fail:** make sure you started with `dev:mock` (not `dev`) and that
  `public/mockServiceWorker.js` exists. Regenerate it with `npx msw init public/ --save`.
- **Stale or odd data:** open a page with `?mock-reset`.
- **Not logged in as the user you expect:** check the console for MSW warnings; `localStorage` key `mock.userId` holds the logged-in user.
