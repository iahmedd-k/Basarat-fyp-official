# Basarat frontend

The Basarat web client is a React application built with Vite. It includes the public landing page, market and portfolio views, account flows, and the Privacy and Terms pages.

## Development

Requires Node.js and npm.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Set `VITE_API_URL` in `.env.local` to the backend API base ending in `/api/v1`. When unset, local development uses `http://localhost:8000/api/v1`.

## Available commands

```powershell
npm run dev      # Start the Vite development server
npm run build    # Create the production build in dist/
npm run preview  # Preview the production build locally
npm run lint     # Run Oxlint
```

There is no automated test runner configured in this frontend.

In production, API requests use the same-origin `/api/v1` path. The deployment must provide a reverse-proxy rewrite for that path.
