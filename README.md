# Render Static Site

RenderのRoot Directoryをこの `frontend` フォルダに設定します。

- Build Command: `node scripts/build-config.mjs`
- Publish Directory: `.`
- Environment Variable: `CLOUDFLARE_API_URL` = Cloudflare Worker URL

`index.html` はfrontend直下にあります。Cloudflare側の構築はZIP直下のREADMEと `backend/README.md` を参照してください。
