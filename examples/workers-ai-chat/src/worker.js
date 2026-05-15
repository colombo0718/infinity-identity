// worker.js — II 投放引擎 LLM 路由原型
//
// 端點：
//   POST /chat   → 對話（支援雙路由）
//   GET  /       → 健康檢查
//
// 路由策略：
//   route='cheap'     → CF Workers AI（免費 10K Neurons/天）
//   route='expensive' → Anthropic Claude API（需設 ANTHROPIC_API_KEY secret）
//   route='auto'      → 訊息字數判斷：< 200 字走 cheap，否則 expensive

const SYSTEM_PROMPT = `你是 LeafLune 的客服精靈小葉。
LeafLune 是專注於 AI 教育、強化學習教學、Edutainment 內容的工作室。
旗下有 RR（強化教室）、DD（DataDojo 機器學習教學）、SS（Strategy Space 競技平台）等。
回答簡短、友善、用繁體中文。`;

const MODELS = {
  zh: '@cf/meta/llama-3.1-8b-instruct',
  en: '@cf/meta/llama-3.1-8b-instruct',
};

// CORS 白名單：限定 LL 自家來源
// 任何不在這份清單的 origin 都會收到 403
const ALLOWED_ORIGINS = [
  'https://leaflune.org',
  'https://www.leaflune.org',
  'http://localhost:8787',     // wrangler dev
  'http://localhost:5173',     // vite 預設
  'http://127.0.0.1:8787',
  'null',                      // test.html 雙擊本地打開時 origin 為 "null"
];

// 子網域允許清單：origin 結尾比對（leaflune.org 全家桶）
const ALLOWED_SUFFIXES = [
  '.leaflune.org',             // id / reinroom / datadojo / etc.
];

function buildCorsHeaders(origin) {
  const allowed =
    ALLOWED_ORIGINS.includes(origin) ||
    ALLOWED_SUFFIXES.some((suffix) => origin && origin.endsWith(suffix));

  return {
    'Access-Control-Allow-Origin': allowed ? origin : 'null',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    '_allowed': allowed,         // 內部用，發出時會被剝掉
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const corsRaw = buildCorsHeaders(origin);
    const allowed = corsRaw._allowed;
    const cors = { ...corsRaw };
    delete cors._allowed;

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors });
    }

    // 健康檢查（不檢查 origin，方便 curl / 監控）
    if (url.pathname === '/' || url.pathname === '/health') {
      return Response.json({
        ok: true,
        service: 'workers-ai-chat',
        models: MODELS,
        anthropic_configured: !!env.ANTHROPIC_API_KEY,
        your_origin: origin || '(none)',
        origin_allowed: allowed,
      }, { headers: cors });
    }

    // 主要端點：/chat —— 只允許白名單 origin
    if (url.pathname === '/chat' && request.method === 'POST') {
      if (!allowed) {
        return Response.json(
          { error: 'Origin not allowed', origin: origin || '(none)' },
          { status: 403, headers: cors }
        );
      }
      try {
        const body = await request.json();
        const result = await routeChat(body, env);
        return Response.json(result, { headers: cors });
      } catch (e) {
        return Response.json(
          { error: e.message, stack: e.stack },
          { status: 500, headers: cors }
        );
      }
    }

    return new Response('Not found', { status: 404, headers: cors });
  },
};

// ── 路由邏輯 ────────────────────────────────────────────────────────────
async function routeChat(body, env) {
  const message = (body.message || '').toString();
  const language = body.language === 'en' ? 'en' : 'zh';
  let route = body.route || 'auto';

  // auto 模式：依字數決定
  if (route === 'auto') {
    route = message.length < 200 ? 'cheap' : 'expensive';
  }

  // expensive 模式但沒設 key → 退回 cheap
  if (route === 'expensive' && !env.ANTHROPIC_API_KEY) {
    route = 'cheap';
  }

  if (route === 'expensive') {
    return await callAnthropic(message, env);
  } else {
    return await callWorkersAI(message, language, env);
  }
}

// ── CF Workers AI（便宜路徑）────────────────────────────────────────────
async function callWorkersAI(message, language, env) {
  const model = MODELS[language];

  const response = await env.AI.run(model, {
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: message },
    ],
    max_tokens: 512,
  });

  return {
    reply: response.response || response,
    model,
    route: 'cheap',
    free_tier: true,
  };
}

// ── Anthropic Claude API（貴路徑）────────────────────────────────────────
async function callAnthropic(message, env) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001', // Haiku 4.5：便宜+快，適合客服
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: message }],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Anthropic API error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return {
    reply: data.content[0].text,
    model: data.model,
    route: 'expensive',
    free_tier: false,
    usage: data.usage,
  };
}
