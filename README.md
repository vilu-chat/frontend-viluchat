# frontend-viluchat
Frontend of the chat app (Vue 3, Pinia, Tailwind/daisyUI).

## Runtime config

The app fetches `/config.json` when it starts, so the same build works in every environment.
Nothing is set at build time.

| Field | Meaning |
|---|---|
| `keycloak.url` | Keycloak base URL, without `/auth` and without a trailing slash |
| `keycloak.realm` | Realm (`chat`) |
| `keycloak.clientId` | Public client (`viluchat-frontend`) |
| `api.users` | Base URL of user-service, including `/api` |
| `api.messages` | Base URL of message-service, including `/api` |
| `wsUrl`, `vapidPublicKey` | Optional, not used yet |

- **`npm run dev`**: reads `public/config.json` (local values: deployed Keycloak, services on `localhost:8001` and `:8002`).
- **Docker / Kubernetes**: mount your own `config.json` over `/usr/share/nginx/html/config.json`
  (`compose.yaml` does this for local use; in the cluster it is a ConfigMap). See `config.prod.example.json`.

## Login

Login uses Keycloak (authorization code flow with PKCE, through `keycloak-js`); all of it is in `src/lib/auth.ts`.
The Keycloak client `viluchat-frontend` must be a public client with PKCE `S256`, an audience mapper for `chat-api`,
and these redirect URIs / web origins: the deployed frontend URL and `http://localhost:5173`, `:3000`, `:8080`.

The services need your frontend origin in `CORS_ALLOWED_ORIGINS`, because they live on other hosts than the frontend.

## Commands

```
npm ci
npm run dev
npm run build
npm run type-check
```
