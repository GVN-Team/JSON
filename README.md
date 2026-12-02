# Cloudflare API

## GitHub連携でデプロイ
Cloudflare DashboardでWorkers & PagesからGitHubリポジトリを接続し、Root directoryを `backend` に設定します。Build commandは空欄、Deploy commandは `npx wrangler deploy` にします。

## 管理者パスワードの設定（必須）
Cloudflare Dashboardで対象Workerを開き、**Settings → Variables and Secrets** からSecretを追加します。

- Type: **Secret**
- Variable name（Key）: `ADMIN_PASSWORD`
- Value: 管理者ログインに使うパスワード

保存後、Workerを再デプロイしてください。管理画面のログイン欄には同じパスワードを入力します。パスワードをGitHubやRenderの環境変数に登録する必要はありません。

Render Static Site側には `CLOUDFLARE_API_URL` を設定します（Worker URL、末尾の `/` なし）。

Endpoints: `GET /health`, `GET /api/status`, authenticated `GET/PUT /api/records`, authenticated `POST /api/shortcuts`, and public `POST /api/lookup`.
