# Swiggy Fit

Mobile-first React prototype for student meal discovery and group ordering. Phase 0 includes routing and placeholder screens. The demo profile is stored in the browser.

## Local development

From the repository root in PowerShell, run

```powershell
cd client
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run dev
```

Skip the copy if you already have a local .env file. Use Get started and Continue with demo profile to access the protected routes.

## Deployment

Set the Vercel root directory to `client`, choose Vite, and set `VITE_USE_MOCK=true`. The build command is `npm run build` and the output directory is `dist`. The rewrite in vercel.json lets React Router handle direct links.
