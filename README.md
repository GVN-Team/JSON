# Cloudflare API

1. Install Node.js (if not already installed).
2. In this directory run:

```bash
npx wrangler deploy
```

On first use, Wrangler may ask you to sign in to Cloudflare in a browser. Sign in, then run the command again. The Durable Object SQLite namespace is declared in `wrangler.toml`; no D1 database or database ID is required.

After deployment, copy the Worker URL (for example `https://post-dictionary-api.<your-subdomain>.workers.dev`) into the Render Static Site environment variable `CLOUDFLARE_API_URL`, then redeploy the frontend.

Endpoints: `GET /health`, `GET /api/status`, `POST /api/setup`, authenticated `GET/PUT /api/records`, authenticated `POST /api/shortcuts`, and public `POST /api/lookup`.
