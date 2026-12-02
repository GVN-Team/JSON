# Frontend (Render Static Site)

Create a Render Static Site from this `frontend` directory. Set the environment variable `CLOUDFLARE_API_URL` to the deployed Worker URL (without a trailing slash). Build command: `node scripts/build-config.mjs`; publish directory: `.`.

The generated `config.js` contains the API endpoint used by the browser.
