# Cloudflare Worker API

このフォルダをCloudflare Workersのプロジェクトとして使用します。
`wrangler.toml` のD1 `database_id` を設定し、`wrangler secret put ADMIN_PASSWORD`、`wrangler d1 migrations apply post-dictionary-db --remote`、`wrangler deploy` の順に実行してくださいね。
