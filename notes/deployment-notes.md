# II 部署踩坑紀錄

> 記錄 Cloudflare Workers / Pages / D1 / AI 部署過程中遇到的具體問題與解法。
> 每個條目格式：**現象 → 原因 → 解法**。

---

## 2026-05-08：workers-ai-chat 首次部署

### 坑 1：wrangler login 被舊 API token 卡住

**現象**：在 `c:\Users\USER\leaflune\` 目錄下跑 `wrangler login`，登入完成後 `wrangler whoami` 報錯：

```
You are logged in with an API Token. Unset the CLOUDFLARE_API_TOKEN
in the environment to log in via OAuth.

Failed to automatically retrieve account IDs for the logged in user.
```

**原因**：`leaflune/.env` 裡有一個舊的 `CLOUDFLARE_API_TOKEN`，wrangler 從 cwd 自動讀取 `.env`，會優先採用 token 而忽略 OAuth 登入結果。而那個舊 token 只有 zone-level 權限，沒 `account:read`，所以連 account ID 都拿不到。

**解法**：到沒有 `.env` 的目錄（例如 `infinity-identity/examples/workers-ai-chat/`）執行 `wrangler login`，OAuth 才會生效。

```powershell
Set-Location "C:\Users\USER\infinity-identity\examples\workers-ai-chat"
wrangler login
```

**長期解法（待考慮）**：
- 把 `leaflune/.env` 裡的舊 token 移除或改名（如果不再使用）
- 或統一用 OAuth，避免 .env 殘留 token 干擾後續工作

---

### 坑 2：CF Workers AI 模型名稱會過期

**現象**：`/chat` 端點呼叫返回：

```json
{"error":"5007: No such model @cf/qwen/qwen2.5-7b-instruct or task"}
```

**原因**：CF Workers AI 的免費模型清單會定期汰換，`@cf/qwen/qwen2.5-7b-instruct` 在 2026-05 前後下架。但 worker.js 裡是寫死的模型名稱。

**解法**：改用當下還在的模型。本次選 `@cf/meta/llama-3.1-8b-instruct`（已驗證能回繁體中文，雖然不如 Qwen 自然，但能用）。

```js
const MODELS = {
  zh: '@cf/meta/llama-3.1-8b-instruct',
  en: '@cf/meta/llama-3.1-8b-instruct',
};
```

**長期解法**：
- 部署後加自動 health check：呼叫一次每個模型，確認都能 run
- 或 worker.js 加 fallback chain：第一個模型 5007 失敗就試第二個
- 列入「3 min vibe coding 系列的 dated disclaimer 機制」實例：免費平台模型清單每季要 audit 一次

---

### 坑 3：test.html 寫死 localhost:8787

**現象**：雙擊打開 `public/test.html` 顯示「無法連到 http://localhost:8787」，因為實際 Worker 部署在 `*.workers.dev`。

**原因**：test.html 的 Worker URL 欄位預設是 `http://localhost:8787`（給 `wrangler dev` 本地開發用），部署後測試需要手動改成雲端 URL。

**解法**：在 test.html 的 Worker URL 欄位手動改成：
```
https://workers-ai-chat.colombo0718.workers.dev
```

**長期解法（待考慮）**：
- test.html 用 `localStorage` 記住上次填的 URL
- 或部署完成後 `wrangler deploy` 自動把 URL 寫進一個 `.deployed-url` 檔，test.html 啟動時讀取

---

## 部署完成的標準驗證流程（之後沿用）

每次 II 子模組部署完，至少跑這三步才算「真的通了」：

```bash
# 1. Health check
curl -s "https://<worker-url>/" | jq

# 2. /chat 中文測試
curl -s -X POST "https://<worker-url>/chat" \
  -H "Content-Type: application/json" \
  -d '{"message":"你好","route":"cheap","language":"zh"}'

# 3. /chat 英文測試
curl -s -X POST "https://<worker-url>/chat" \
  -H "Content-Type: application/json" \
  -d '{"message":"hello","route":"cheap","language":"en"}'
```

**通過條件**：三個都 200 OK + 回應合理內容。

---

## 模型可用性快照（每季更新）

| 日期 | 中文模型 | 英文模型 | 備註 |
|------|---------|---------|------|
| 2026-05-08 | `@cf/meta/llama-3.1-8b-instruct` | `@cf/meta/llama-3.1-8b-instruct` | Qwen 2.5 7B 已下架 |

---

## 相關資源

- CF Workers AI 當前模型清單：https://developers.cloudflare.com/workers-ai/models/
- wrangler 環境變數行為：https://developers.cloudflare.com/workers/wrangler/system-environment-variables/
- 本檔對應的 worker：`examples/workers-ai-chat/`
