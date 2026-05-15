# TODO.md — Infinity Identity（II）

---

## ⬡ MM 同步

| title | status | importance | energy | effort | due | next_action | tags |
|-------|--------|------------|--------|--------|-----|-------------|------|
| Phase 1：D1 schema + seed 假會員 | active | 1 | m | 90 | | 建立 schema.sql + seed.sql | II,db |
| Phase 2：auth API（register/login/verify） | active | 1 | h | 240 | | PBKDF2 + D1 session token | II,worker |
| Phase 3：登入頁面 UI | queued | 1 | m | 180 | | login.html + register.html | II,frontend |
| Phase 4a：教室 API（簽約必備） | queued | 1 | h | 300 | | 建班 / 加入 / log 上傳 | II,classroom |
| Cloudflare Tunnel 設定 | queued | 2 | l | 30 | | Phase 1-3 跑通後再設 | II,devops |
| Google OAuth 整合 | queued | 2 | m | 120 | | 需先建 GCP 專案 | II,oauth |
| Phase 4b：MOSME 整合 | idea | 2 | h | 360 | | 簽約後對接 | II,mosme |
| Phase 5a：客服 widget 基礎版 | idea | 2 | h | 240 | | Shadow DOM + LINE 風對話框 | II,widget |
| Phase 5b：推薦引擎 + 漏斗追蹤 | idea | 3 | h | 480 | | content_catalog + recommend API | II,widget,funnel |

---

## Phase 1：資料庫設計（簽約前必備）

- [ ] 建 `schema.sql`
  - `users (id, email, password_hash, tier, entry_source, created_at)`
  - `sessions (token, user_id, expires_at)`
  - `assets (user_id, game_id, asset_type, data, updated_at)`
  - `classes (id, type, owner_id, name, code, mosme_class_id, created_at, expires_at)`
  - `class_members (class_id, user_id, role, joined_at)`
- [ ] 建 `seed.sql` — 假會員陣容
  - `teacher_ll@demo.ll`（pro / ll）
  - `teacher_jingen@demo.ll`（pro / jingen）
  - `student_a@demo.ll`（free / mosme）
  - `student_b@demo.ll`（free / google）
  - `admin@demo.ll`（admin / ll）
- [ ] `wrangler.toml` 配 D1 database
- [ ] `wrangler d1 execute` 本機建表 + seed

---

## Phase 2：Worker API（簽約前必備）

- [ ] `POST /auth/register`
  > PBKDF2 hash 密碼，迭代 100,000 次
- [ ] `POST /auth/login`
  > 驗證密碼 → 建 session → 寫 cookie（雙模式）
- [ ] `GET /auth/verify`
  > 各平台最常呼叫的端點，需快速。回傳 `{ user_id, tier, entry_source, name }`
- [ ] `POST /auth/logout`
  > 砍 D1 session 紀錄

---

## Phase 3：登入頁面 UI（簽約前必備）

- [ ] `id.leaflune.org/login` — 登入頁
  - email + password 表單
  - Google OAuth 按鈕（先 stub）
  - 連結到 register
- [ ] `id.leaflune.org/register` — 註冊頁
  - email + password + 確認密碼
- [ ] `id.leaflune.org/dashboard` — 帳號管理頁
  - 查看 tier / entry_source
  - 修改密碼
  - 加入的班級一覽（Phase 4a 後）

---

## Phase 4a：教室 API（簽約展示用）

- [ ] `POST /classes` — 建班（type='temporary'，發班級碼）
- [ ] `POST /classes/:code/join` — 學生輸入碼加入
- [ ] `GET  /classes/:id/members` — 老師端看名單
- [ ] 教室 log 上傳機制
  > 待選技術：D1 直寫 vs Durable Object
- [ ] 老師端訂閱機制
  > 待選技術：SSE vs 輪詢 vs Durable Object WebSocket

---

## Phase 4b：MOSME 整合（簽約後）

- [ ] `POST /classes/:id/sync-mosme` — 回傳成績進 MOSME
- [ ] entry_source='mosme' 學生自動建 mosme_linked 班級
- [ ] 與 MOSME 對接協定文件（簽約後定）

---

## Phase 5a：客服 widget 基礎版

- [ ] `widget.js` — Shadow DOM 包裝，右下角 Logo
- [ ] 群組對話框 UI（小葉 + 小月）
- [ ] `window.LLII` 通訊協定實作
  - `LLII.ready(callback)`
  - `LLII.report({action, context})`
  - `LLII.notify({type, text, cta})`
- [ ] `POST /chat` — Claude API + 用戶 context

---

## Phase 5b：推薦引擎 + 漏斗追蹤

- [ ] `ll_content_catalog` 表 + 推薦規則
- [ ] `GET /recommend` — 個人化推薦清單
- [ ] `POST /recommend/:id/track` — 點擊與轉化回報
- [ ] 推送策略實作（每日 2 次上限、關鍵節點觸發）

---

## Phase 6：各平台接入

- [ ] TradeTrail 接入（最急，需 tier 判斷付費牆）
- [ ] ReinRoom 接入
- [ ] DataDojo 接入
- [ ] CubicCraft 接入
- [ ] StrategySpace 接入

---

## DevOps

- [ ] CF Pages 部署設定
- [ ] CF DNS：`id.leaflune.org` + `dev-id.leaflune.org`
- [ ] Cloudflare Tunnel 設定（Phase 1-3 跑通後）
- [ ] CF 升級 $5/月方案（解鎖 D1 完整功能 + Durable Objects）

---

## 角色設計（待決）

- [ ] 小葉 / 小月關係深度（各自獨立 / 偶爾互動 / 經常對話）
- [ ] 視覺風格（卡通 / 像素 / 極簡 / 動漫立繪）
- [ ] 角色立繪 / 動畫
  > 不阻塞 Phase 1-4，文字 chatbot 先跑
