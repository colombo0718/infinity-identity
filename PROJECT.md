# PROJECT.md — Infinity Identity（II）

## 別名 / 搜尋關鍵字

搜尋會議紀錄或跨專案 reference 時、本專案可能以下列名稱出現：
- `infinity-identity`（repo 名）
- `II`（雙字母代號）
- `會員`、`身份`、`profile`、`OAuth`、`Widget`（功能脈絡）

---

## 這是什麼

LeafLune 宇宙的**身份中繼站 + 精準內容投放引擎**。II 是 LL 商業飛輪的核心，不是被動的會員資料庫。

**三件事一體：**
1. **身份吸納** — 任何管道進來的用戶都沉澱成統一 LL profile
2. **跨平台共享** — D1 是各平台的共享黑板，讓資料互相認識
3. **精準投放** — 客服 widget 在所有 LL 頁面浮動，把新內容主動推送給對的人

**核心價值：** II 是大海綿——LL 原生帳號、合作方（勁園、mosme）、Google OAuth，全部吸納成統一 LL profile。每個合作方的用戶進來，自動成為 LL 宇宙成員。II 的價值隨合作方增加而增值。

---

## 戰略原則：合作方付費不是必要條件

> **要做到的程度是，即便合作方無法給我錢，光是師生會員的流量紅利（廣告 / 訂閱 / 跨平台轉化）就讓 LL 有足夠收益。**

這個原則決定了 II 的角色定位：
- 合作方帶來的流量必須能被 LL 內部變現，否則 II 只是基礎設施
- 客服 widget 的「主動推薦 + 漏斗追蹤」是商業模式承載點，不是錦上添花
- LL 內部廣告 / 付費功能不能延後——它們是承載點，不是裝飾品

談判姿態因此優雅：合作費談得起當然好，談不起也不致命，因為合作本身對 LL 已經有獨立價值。

---

## 部署方式

- **網域**：`id.leaflune.org`
- **平台**：Cloudflare Pages（前端）+ CF Workers（API）+ CF D1（資料庫）
- **狀態**：規劃中，尚未部署

---

## CF 全家桶技術架構

```
身份來源（外部）
├── LL 原生帳號（email / password）
├── Google OAuth
├── 勁園教師系統   ──┐
└── mosme 學生系統 ──┤
                     ↓
              II（id.leaflune.org）
              吸納 → 產出統一 LL profile
              記錄 entry_source（從哪個管道進來）
                     ↓
         CF Worker 回傳 { user_id, tier, entry_source }
                     ↓
         各平台自己決定對應的功能開關
```

**設計原則：** 外部合作方是「身份來源」，不是「身份系統」。進入 II 之後就是 LL 的人，只是 `entry_source` 被記錄。各平台可針對不同來源給予不同待遇，但身份記錄統一在 II。

### Session 共享機制

```
用戶在 id.leaflune.org 登入（任何來源）
    ↓
Session token 寫進 .leaflune.org 父網域 Cookie
    ↓
reinroom / datadojo / tradetrail / strategyspace
各子網域自動讀到同一份 Cookie → 知道是誰 → 調出該平台權限
```

### D1 資料庫 Schema

```sql
-- 身份核心
users    (id, email, password_hash, tier, entry_source, created_at)
         -- entry_source: 'll' | 'google' | 'jingen' | 'mosme' | ...
sessions (token, user_id, expires_at)

-- 跨平台資產
assets   (user_id, game_id, asset_type, data, updated_at)
         -- asset_type: 'qtable' | 'replay' | 'stats'

-- 教室系統（雙層架構）
classes  (id, type, owner_id, name, code, mosme_class_id, created_at, expires_at)
         -- type: 'temporary'（LL 暫時班級）| 'mosme_linked'（綁 MOSME 永久班級）
         -- temporary 有 expires_at；mosme_linked 永久且帶 mosme_class_id
class_members (class_id, user_id, role, joined_at)
         -- role: 'teacher' | 'student'

-- 精準投放引擎
ll_content_catalog (id, platform, title, target_tags, cta_url, priority, active)
         -- 所有可被推薦的內容（新遊戲、新功能、新書、新課程）
         -- target_tags: ['edu', 'jingen', 'rl', 'ml', 'free', 'pro', ...]
recommendation_log (id, user_id, content_id, shown_at, clicked, converted_at)
         -- 量化漏斗效果：曝光、點擊、跨平台轉化
```

### D1 是平台間的共享黑板

```
RR Worker  → 訓練紀錄存進 D1
DD Worker  → 從 D1 讀出分析結果
SS Worker  → 從 D1 讀 Q-table 參賽
```
各平台不需直接溝通，透過 D1 傳遞資料。

---

## 架構設計

```
id.leaflune.org
├── /login          # 統一登入頁（Google OAuth + email/password）
├── /register       # 註冊頁
├── /dashboard      # 用戶帳號管理（tier、算法資產、加入的班級一覽）
└── /chat           # 精準投放引擎（Claude API + 內容目錄）

CF Workers
├── 身份
│   ├── POST /auth/login
│   ├── POST /auth/register
│   └── GET  /auth/verify      # 各平台呼叫，驗證 token + 回傳 user info
├── 資產
│   ├── GET  /assets/:game_id  # 取得用戶在某遊戲的算法資產
│   └── POST /assets/:game_id  # 寫回（訓練完成、賽局結算）
├── 教室
│   ├── POST /classes               # 建班級（指定 type）
│   ├── POST /classes/:code/join    # 學生輸入碼加入
│   ├── GET  /classes/:id/members   # 老師端看名單
│   └── POST /classes/:id/sync-mosme # mosme_linked 類型回傳成績
└── 投放引擎
    ├── POST /chat                  # 客服 + 主動推薦
    ├── GET  /recommend             # 各平台浮動 widget 拉推薦清單
    └── POST /recommend/:id/track   # 點擊與轉化回報
```

---

## 權限架構（兩層）

```
II 管（global）：
  這個用戶是誰、是哪個 tier（free / pro / admin）

各專案管（local）：
  這個 tier 在我這裡能用什麼功能
```

### 權限控制維度（以 TT 為例）

| 維度 | free | pro |
|------|------|-----|
| 資料集範圍 | 只能載 TSLA | 全市場 |
| 功能開關 | 不能匯出策略 | 可下載 `.pp` |
| 使用量 | 每天 5 次訓練 | 無限 |

**設計原則：** 免費用戶體驗完整流程，只是資料受限（非功能殘缺）——降低付費門檻，同時保護商業價值。

**實作方式：** Worker 攔截請求 → 查 D1 確認 tier → 前端不做任何判斷，限制全在 Worker 層。

---

## 各平台接入方式

```js
// 1. 驗證登入狀態
const user = await fetch('https://id.leaflune.org/auth/verify', {
  headers: { Authorization: `Bearer ${token}` }
}).then(r => r.json());
// 回傳：{ user_id, tier, entry_source, name }

// 2. 各平台自己決定 tier + entry_source 對應什麼功能
if (user.entry_source === 'jingen') { unlockTeacherDashboard(); }
if (user.tier === 'pro') { unlockFullDataset(); }

// 3. 浮動投放引擎（一行嵌入，所有 LL 頁面共用）
<script src="https://id.leaflune.org/widget.js"></script>
```

### 投放引擎 widget 行為

不只是客服。它是 LL 自有的零成本曝光通路，所有 LL 平台共用同一個 widget。

#### 雙胞胎精靈設定：小葉 × 小月

widget 不是單一客服 AI，而是 **LL 雙胞胎精靈群組**。名字直接拆自 LeafLune（葉/月），是品牌人格化的延伸。

```
小葉 (Leaf)  → 教學精靈
              ├── 觸發：被動為主（用戶卡住、首次用某功能、主動發問）
              ├── 內容：當前平台的操作指引、教學影片、概念解釋
              └── 性格：耐心、循序漸進、像家教

小月 (Lune)  → 漏斗精靈
              ├── 觸發：主動為主（關鍵節點、成就解鎖、新內容上架）
              ├── 內容：跨平台推薦、SS 擂台邀請、新書 / 新課程
              └── 性格：好奇、發現感、像玩伴
```

這兩個剛好是「冷啟動被動 + 關鍵節點主動」策略的兩個人格化身。使用者天然知道自己在跟誰講話、為什麼這個建議會出現。

#### 群組對話框形式

點 Logo 進入後，呈現「**雙胞胎一起在那等你**」的群組聊天介面：

```
[點 Logo]
    ↓
┌─────────────────────────────┐
│ 🌿 小葉 + 🌙 小月            │  ← 群組標頭
├─────────────────────────────┤
│ 🌿 小葉：歡迎回來！需要我帶  │
│         你看 DD 教學嗎？     │
│ 🌙 小月：你昨天訓練的 Q-table│
│         上 SS 排行榜了喔！   │
│ ──────────────────────       │
│ [輸入框]            [送出]    │
└─────────────────────────────┘
```

群組形式的好處：
- 群組聊天 UX 大家都熟（LINE / Discord 風）
- 單一 Logo 佔位小、外觀乾淨
- 兩個角色可以在同一畫面互動（小葉在教、小月在旁邊插話推薦），自然發生對話戲

> **待決：** 兩個角色的關係深度（各自獨立 / 偶爾互動 / 經常對話）、視覺風格（卡通 / 像素 / 極簡 / 動漫立繪）。記下來，等角色設計階段再定。



#### 嵌入方式

```html
<script src="https://id.leaflune.org/widget.js"></script>
```

一行嵌入，自動在右下角掛載 LL Logo。Shadow DOM 包裝（`mode: 'closed'`），樣式與宿主平台徹底隔離。Logo 可拖曳，位置存 `.leaflune.org` Cookie，跨子網域一致。

#### 視覺與互動規則（無論登入狀態，UX 統一）

> **核心原則：** 已登入 / 未登入只是會員身份的一種狀態，呈現邏輯完全一樣。差別只在訊息內容（未登入會被引導去登入；已登入會收到個人化推薦）。

**新訊息抵達時的展示節奏：**

```
[T = 0s]  Logo 旁彈出小氣泡框，顯示訊息預覽
[T = 3s]  氣泡框收起，Logo 上浮現「!」驚嘆號標記
[T = 3s+] 每隔幾秒輕微震動一次，提醒未讀
[user 點 Logo]
          → 展開完整對話框（LINE chatbot 風格）
          → 訊息標記為已讀，! 消失，震動停止
```

#### 訊息來源

| 場景 | 訊息內容 |
|------|---------|
| 未登入用戶首次到訪 | 「登入解鎖完整體驗」+ 一鍵登入 CTA |
| 用戶完成某動作（如訓練成功） | 「要不要把 Q-table 上傳到 SS 擂台？」|
| 跨平台推薦 | 「你在練 RL，要不要試試 DD 的監督學習？」|
| 系統公告 | 新平台 / 新書 / 新功能上線通知 |
| 用戶主動發問 | Claude API 回覆，帶用戶 context |

#### 推送策略：冷啟動被動 + 關鍵節點主動

- 平常不主動跳訊息，避免打擾
- 只在「關鍵節點」由宿主平台 `LLII.report()` 觸發推送：首次登入、訓練完成、購買後、首次到訪某平台
- **每日推送上限 2 次**，超過進佇列等次日
- 用戶手動關閉某類推薦 → 該類別 30 天內不再主動推

#### 宿主平台通訊協定：`window.LLII`

**核心原則：宿主平台主動 report，widget 不偷聽。** 隱私邊界乾淨，宿主對自己暴露什麼有完全控制權。

```js
// 1. 宿主等 widget 就緒，拿身份
window.LLII.ready(user => {
  // user = { id, tier, entry_source, name } or null
  if (user?.entry_source === 'jingen') unlockTeacherDashboard();
});

// 2. 宿主主動回報用戶行為（widget 才知道用戶在做什麼）
window.LLII.report({
  action: 'training_started',
  context: { game: 'cartpole', algo: 'dqn' }
});

// 3. 宿主可主動觸發 widget 顯示訊息（關鍵節點推送）
window.LLII.notify({
  type: 'achievement',
  text: '訓練完成！要不要試試 SS 擂台？',
  cta: { label: '前往 SS', url: 'https://ss.leaflune.org/...' }
});

// 4. widget 反向廣播事件，宿主可監聽
window.addEventListener('ll-identity-change', e => {
  // 用戶在 widget 內登入/登出，宿主重新檢查權限
});
```

**Claude API system prompt 動態載入：**
```js
system: `你是 LeafLune 客服。
用戶：${user.name}，方案：${user.tier}，來源：${user.entry_source}
最近行為：${user.lastActivity}
LL 全平台地圖：${ll_content_catalog_filtered_by_user_profile}
推薦邏輯：勁園來的優先推教育向，Google 來的優先推 hobby 向`
```

#### LLM 混合 routing 策略：Workers AI + Claude API

**核心原則：便宜的事用便宜的工具，貴的事才燒貴 API。**

呼應「合作方付費不是必要條件」的戰略——成本要壓到合作方流量本身就能 cover。

```
使用者訊息進來
    ↓
路由判斷（Worker 層）
    ├── 簡單 / 通用 / 高頻
    │   ├── 登入引導 / 推薦觸發詞
    │   ├── FAQ
    │   ├── 短回答
    │   └── 中文問答（Qwen 中文強過 Llama）
    │       → Cloudflare Workers AI（免費 10K Neurons/天）
    │
    └── 複雜 / 深度 / tier=pro
        ├── 長 context（讀用戶完整資產與歷史）
        ├── 跨領域整合
        └── 付費功能保留高品質
            → Anthropic Claude API
```

**Workers AI 模型選擇：**

| 場景 | 模型 | 理由 |
|------|------|------|
| 中文客服主力 | `@cf/qwen/qwen2.5-7b` | 中文理解強，速度快 |
| 英文客服 / 國際使用者 | `@cf/meta/llama-3.1-8b-instruct` | 平衡速度與質量 |
| 推薦理由生成（量大） | `@cf/meta/llama-3.1-8b-instruct` | 短文本生成成本低 |
| 高品質長對話 | Anthropic Claude | 留給付費用戶或關鍵節點 |

**呼叫方式（Worker 裡一行）：**

```js
// 路由決策
async function routeChat(message, user, env) {
  if (shouldUseCheap(message, user)) {
    // Workers AI（免費、亞洲節點低延遲）
    return await env.AI.run('@cf/qwen/qwen2.5-7b-instruct', {
      messages: buildMessages(message, user)
    });
  } else {
    // Claude API（付費、高品質）
    return await callAnthropic(message, user, env.ANTHROPIC_API_KEY);
  }
}
```

**好處：**
1. 免費額度（10,000 Neurons/天）足以撐 90% 的客服流量
2. Workers AI 與 D1 / KV 同處 CF 邊緣節點，零網路費 + 低延遲
3. 只有真正有價值的對話才燒 Claude API，成本可控
4. 路由邏輯後期可微調（A/B test 哪些查詢適合走哪邊）

**何時動工：** Phase 5a（客服 widget 基礎版）開始時就導入這個 routing，不要等到 Phase 5b 才補——預期成本差異就在於是否一開始就分流。

**推薦素材自動更新：** 每個 LL 新產出（新遊戲 / 新平台 / 新書 / 新課程）寫進 `ll_content_catalog`，自動納入推薦範圍——不需要再花一次行銷預算去推。

---

## 雙層教室架構（簽約關鍵路徑）

II 必須同時支援兩種教室類型，是 DD / RR 落地教育機構的核心。

### Type A：LL 獨立模式（temporary）

```
老師打開 RR / DD → 開教室 → II 發暫時班級碼
    ↓
學生輸入碼 → class_members 寫入 → 透過 D1 形成臨時班級
    ↓
上課過程資料寫進 D1
    ↓
下課後老師可下載 log → 教室結束（expires_at 到期釋放）
```

**價值：** 不需 MOSME 也能用——補習班、社大、自學社群皆可。

### Type B：MOSME 整合模式（mosme_linked）

```
MOSME 永久班級已存在
    ↓
老師在 MOSME 啟動「進入 RR / DD 上課」
    ↓
II 自動建 mosme_linked 類型 class（綁 mosme_class_id）
學生身份從 MOSME 帶入，不需手動輸入班級碼
    ↓
上課資料寫進 D1
    ↓
下課時 sync-mosme → 回傳成績進 MOSME 長期統計
```

**MOSME 在這裡：** 身份來源 + 長期數據儲存倉
**LL 平台在這裡：** 互動現場 + 即時資料採集

兩者不衝突，是疊加關係。LL 不取代 MOSME，是補上 MOSME 沒有的「即時互動 + 暫時組班」彈性。

### 教室 log 上傳機制

教室規模（1 老師 × 30 學生）撞到 PeerJS 連線天花板，所以分流：

| 場景 | 拓撲 | 通訊機制 |
|------|------|---------|
| 教室 log 上傳 | Server-relay | 學生寫 D1 / Durable Object，老師端訂閱 |
| 1v1 對戰 | P2P 直連 | PeerJS / WebRTC（賽局類才用） |

班級碼由 II 發放（綁老師帳號、持久或暫時），不等於 Peer ID。Peer ID 是底層通訊細節，不外露給學生。

---

## RR / SS / 遊戲 三角關係

```
        遊戲本體（window.LLGB）
        不知道自己在哪個平台
               ↑
    ┌──────────┴──────────┐
    │                     │
   RR                    SS
教室系統               賽局系統
老師建教室              SS 建賽局
學生輸入班級代碼         玩家透過配對進入
主軸：學習              主軸：競技 / 排名
```

### RR 教室系統 vs SS 賽局系統

| | RR 教室 | SS 賽局 |
|--|---------|---------|
| 建立者 | 老師手動建 | SS 配對系統自動建 |
| 加入方式 | 學生輸入班級代碼 | 玩家透過 SS 配對 |
| 脈絡 | 教育、學習導向 | 競技、排名導向 |
| 老師功能 | 控制大家玩什麼遊戲、觀看狀態 | 無（SS 是競技制） |
| 對戰 | 可以，教室內配對 | 可以，賽局核心玩法 |

**SS 的雙重角色：**
1. **遊戲庫**——收納所有 LL 遊戲的入口
2. **賽局管理系統**——跟 RR 教室系統平行，但目的是競技排名，不是教學

同一個遊戲，掛在 RR 下是教室體驗，掛在 SS 下是賽局體驗，遊戲本身不需要改。

### 資產流動路徑

```
RR 訓練 Q-table
    ↓ 同步到 D1（II 的共享黑板）
SS 賽局讀取 Q-table 參賽
    ↓
天梯排名更新 → 回寫 D1
    ↓
用戶在 id.leaflune.org/dashboard 看到所有資產
```

**II 的 D1 是 RR 與 SS 之間的資產中繼站。**

---

## 開發路線

> **時程壓力：** 勁園 DD 書合約即將簽訂，簽約前必須能展示 RR / DD 兩平台的教室模式雛形。II 從「慢慢做」變「簽約關鍵路徑」。

| 階段 | 工作 | 狀態 |
|------|------|------|
| Phase 1 | D1 schema 設計（users / sessions / assets / classes / class_members） | 簽約前必備 |
| Phase 2 | Worker：身份 + 資產 API | 簽約前必備 |
| Phase 3 | 登入頁面 UI（id.leaflune.org） | 簽約前必備 |
| Phase 4a | 教室 API（建班 / 加入 / log 上傳） | 簽約前必備（演示用） |
| Phase 4b | MOSME 整合（mosme_linked + sync-mosme） | 簽約後對接 |
| Phase 5a | 投放引擎基礎客服 widget | Q3 |
| Phase 5b | 內容目錄 + 推薦引擎 + 漏斗追蹤 | Q3-Q4 |
| Phase 6 | 各平台接入（TT 付費牆優先） | Phase 5 後 |

### 簽約前最小可用版本

需要展示「老師指派任務 → 學生操作 → 老師端看到行為 log」的完整 demo：

1. II Phase 1–3：身份系統 + 簡易班級碼（temporary 類型）
2. DD 教室端：學生 log 即時上傳 D1 + 老師端訂閱
3. RR 教室端：同上
4. 測驗模式雛形（DD）：reset 機制 + 一道示範題

> Phase 1–4a 完成後 CF 需升級至 $5/月方案，解鎖 D1 完整功能與 Durable Objects。

---

## 技術選型（已定案）

### 密碼雜湊：PBKDF2

Workers 內建 Web Crypto API 直接支援，迭代 100,000 次。bcrypt 不可用（需 Node.js APIs）。未來要換 scrypt / Argon2 容易。

### Session 機制：純 D1 session token

不用 JWT。用 D1 存 session 紀錄，每次驗證查 D1。優點是可即時撤銷、可監控誰在線、改 tier 立刻生效。LL 規模 D1 查詢延遲非問題。

### Cookie 策略：雙模式自動切換

```js
const isProd = url.hostname.endsWith('.leaflune.org');
setCookie('session', token, {
  domain: isProd ? '.leaflune.org' : undefined,
  sameSite: 'Lax',
  httpOnly: true,
  secure: isProd,
  maxAge: 30 * 24 * 60 * 60,  // 30 天
});
```

**線上四個安全標配：**
- `Domain=.leaflune.org` — 跨子網域 SSO
- `SameSite=Lax` — 防 CSRF
- `HttpOnly` — 防 JS 偷 token
- `Secure` — 強制 HTTPS

本機開發自動降低限制，免設定。

---

## 開發環境策略

### 工作流：localhost + Cloudflare Tunnel 雙管齊下

```
80% 時間：localhost:8788
          ├── auth API、D1 query、UI 改動
          └── 快速迭代

20% 時間：Cloudflare Tunnel → dev-id.leaflune.org → localhost
          ├── 測 SSO 跨子網域
          ├── 測 Google OAuth（localhost 會被擋）
          ├── 測 widget 嵌到 reinroom 等子網域
          └── 多裝置 / demo
```

### 子網域規劃

| 網域 | 用途 |
|------|------|
| `id.leaflune.org` | 正式 II 服務 |
| `dev-id.leaflune.org` | Cloudflare Tunnel 開發接入點 |

### Cloudflare Tunnel 設定

```powershell
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:8788 --hostname dev-id.leaflune.org
```

Phase 1 最小骨架跑通後再設 Tunnel（不阻塞早期開發）。

---

## 多用戶測試策略

教室系統需要老師 / 學生並行測試。不同情境用不同工具：

| 情境 | 工具 | 用途 |
|------|------|------|
| 日常 coding（2 人） | Chrome + 無痕視窗 / 兩個瀏覽器 | 1v1 師生互動驗證 |
| 功能驗收（3–10 人） | Firefox Multi-Account Containers | 多視窗同時看師生兩端 |
| 簽約 demo / 壓力測試（30 人） | Playwright `new_context()` | 滿員教室自動化測試與錄影 |

簽約展示需 Playwright 跑「30 人滿員教室」demo——視覺震撼是手動測試做不到的。

---

## 相關專案

- 付費牆最急：`tradetrail/`
- SS 教室 API：`strategy-space/`（前提：RR 教室模式先完成）
- 所有需接入的平台：reinroom、datadojo、cubiccraft、strategyspace
