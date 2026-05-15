# workers-ai-chat — CF Workers AI 最小範例

> II 投放引擎 widget 的 LLM 後端原型。展示 Workers AI 的呼叫方式 + 雙路由策略（便宜 vs 貴）。
> 這是練習版，可獨立部署測試，不依賴 D1 / 身份系統。

---

## 這個範例做什麼

```
test.html（你的瀏覽器）
    ↓ POST /chat { message, route, language }
worker.js（部署在 CF Workers）
    ├── route='cheap'  → CF Workers AI（免費）
    │   ├── language='zh' → Qwen 2.5 7B（中文強）
    │   └── language='en' → Llama 3.1 8B
    │
    └── route='expensive' → Anthropic Claude API
        （需要設 ANTHROPIC_API_KEY secret，否則會回退到 cheap）
```

---

## 部署步驟

### 1. 安裝 wrangler（如果還沒有）

```bash
npm install -g wrangler
```

### 2. 登入 Cloudflare

```bash
wrangler login
```

瀏覽器會打開 CF 登入頁，授權後關掉即可。

### 3. （選配）設定 Anthropic API key

如果要測「貴路徑」，先把 key 加為 secret：

```bash
cd examples/workers-ai-chat
wrangler secret put ANTHROPIC_API_KEY
# 提示時貼你的 sk-ant-... key
```

不設也沒關係，貴路徑會自動退回便宜路徑。

### 4. 部署 Worker

```bash
wrangler deploy
```

部署成功會顯示一個網址，例如：
```
https://workers-ai-chat.your-subdomain.workers.dev
```

### 5. 測試

打開 `public/test.html`（雙擊或丟進瀏覽器），把上面那個網址貼進「Worker URL」欄位，就能開始對話。

---

## 本地開發（不部署）

```bash
cd examples/workers-ai-chat
wrangler dev
```

會在 `http://localhost:8787` 起本地 Worker，連 CF 拿 AI 推理結果（仍走 CF 邊緣，只是程式碼跑在本機方便 debug）。

---

## 程式碼結構

```
src/worker.js     主程式（路由 + 模型呼叫）
public/test.html  簡易測試頁
wrangler.toml     CF 部署設定（含 AI binding）
```

---

## 對應到 II 哪個 Phase

| 階段 | 用途 |
|------|------|
| Phase 5a 客服 widget 基礎版 | 把這個 worker.js 的核心邏輯搬進去 |
| Phase 5b 推薦引擎 | 補上 D1 catalog query + recommendation log |

這個範例不寫 D1、不做身份判斷，純粹驗證「LLM 路由」這件事跑得起來。
