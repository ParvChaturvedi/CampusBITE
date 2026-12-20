# Swiggy Fit

Mobile-first React prototype for student meal discovery and group ordering. Phase 0 includes routing and placeholder screens. The demo profile is stored in the browser.

## Local development

Use Node 24. In one PowerShell terminal at the repository root, start Express.

```powershell
cd server
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

In a second terminal at the repository root, start React.

```powershell
cd client
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

Open http://localhost:5173 and expand the header status to check the last response. API online confirms Express answered GET /api/health. It does not verify Swiggy connectivity. Use Get started and Continue with demo profile to access the protected routes.

Set VITE_USE_MOCK=true in client/.env for an offline health response. Set it to false to call VITE_API_URL (default local configuration http://127.0.0.1:5000). Restart Vite after changing configuration. Backend errors stay visible until a successful retry.

## Deployment

Set the Vercel root directory to `client`, choose Vite, and set `VITE_USE_MOCK=true`. The build command is `npm run build` and the output directory is `dist`. The rewrite in vercel.json lets React Router handle direct links.

## Project structure

- `client/src` contains the React app. Pages use `api/` for data, `store/` for shared state and `components/` for reusable UI.
- `server/src/index.js` starts Express and exposes the health endpoint.
- `server/src/routes/` will handle frontend requests.
- `server/src/services/` will handle meal ranking, nutrition estimates and budget filtering.
- `server/src/auth/` will manage Swiggy authorization.
- `server/src/mcp/` will connect to Swiggy and call Food tools.
- `server/src/models/` is for application data models.

Keep local configuration in each project's ignored `.env` file. Never put credentials in frontend variables.
