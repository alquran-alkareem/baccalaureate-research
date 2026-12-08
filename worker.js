/**
 * ابحاث البكالوريا — Cloudflare Worker
 * بيخزّن مفتاح Gemini كـ secret ويستدعي Gemini API مع Google Search grounding.
 * المفتاح عمره ما بيوصل للمتصفح.
 *
 * المسارات:
 *   GET  /api/health    → { ok: true, model }
 *   POST /api/research  → { topic, subject, grade, language, sourceCount }
 */

const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_TOPIC = 300;
const MAX_SOURCES = 10;
const MIN_SOURCES = 6;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return json({ ok: true, model: env.GEMINI_MODEL || DEFAULT_MODEL }, 200, env, request);
    }

    if (url.pathname === '/api/research' && request.method === 'POST') {
      return handleResearch(request, env);
    }

    return json({ error: { code: 'not_found', message: 'المسار غير موجود.' } }, 404, env, request);
  }
};

/* ------------------------------------------------------------------ */
/* CORS                                                                */
/* ------------------------------------------------------------------ */

function corsHeaders(env, request) {
  const configured = String(env.ALLOWED_ORIGIN || '*').trim();
  const origin = request.headers.get('Origin') || '';
  let allow = '*';
  if (configured !== '*') {
    const list = configured.split(',').map((s) => s.trim()).filter(Boolean);
    allow = list.includes(origin) ? origin : list[0] || 'null';
  }
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function json(body, status, env, request) {
  return new Response(JSON.stringify(body), {
    status,
    headers: Object.assign(
      { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      corsHeaders(env, request)
    )
  });
}

function fail(status, code, message, env, request) {
  return json({ error: { code, message } }, status, env, request);
}

/* ------------------------------------------------------------------ */
/* المعالجة                                                            */
/* ------------------------------------------------------------------ */

async function handleResearch(request, env) {
  const key = env.GEMINI_API_KEY;
  if (!key) {
    return fail(503, 'no_key', 'السيرفر شغال بس مفتاح Gemini مش مضبوط عليه. اتكلم مع اللي نصب الأداة.', env, request);
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return fail(400, 'bad_json', 'الطلب مش صالح.', env, request);
  }

  const topic = String(body.topic || '').trim().slice(0, MAX_TOPIC);
  if (topic.length < 3) {
    return fail(400, 'no_topic', 'اكتب موضوع البحث الأول.', env, request);
  }

  const language = body.language === 'en' ? 'en' : 'ar';
  const subject = String(body.subject || '').trim().slice(0, 60);
  const grade = String(body.grade || '').trim().slice(0, 60);
  const sourceCount = Math.min(MAX_SOURCES, Math.max(MIN_SOURCES, Number(body.sourceCount) || 8));

  const model = env.GEMINI_MODEL || DEFAULT_MODEL;
  const prompt = buildPrompt({ topic, subject, grade, language, sourceCount });

  let payload;
  try {
    payload = await callGemini({ key, model, prompt });
  } catch (err) {
    const status = err.status || 502;
    return fail(status, err.code || 'upstream', err.message || 'خدمة البحث مش بترد دلوقتي.', env, request);
  }

  const candidate = payload && payload.candidates && payload.candidates[0];
  const text = candidate && candidate.content && Array.isArray(candidate.content.parts)
    ? candidate.content.parts.map((p) => p.text || '').join('')
    : '';

  if (!text) {
    const reason = candidate && candidate.finishReason;
    const msg = reason === 'SAFETY'
      ? 'الموضوع اترفض من فلتر المحتوى. جرّب صياغة تانية.'
      : 'مفيش نتيجة راجعة من البحث. جرّب تاني.';
    return fail(502, 'empty', msg, env, request);
  }

  const meta = (candidate.groundingMetadata) || {};
  const chunks = await resolveChunks(meta.groundingChunks || []);
  const parsed = parseModelJson(text);

  if (!parsed) {
    return fail(502, 'bad_shape', 'الرد رجع بصيغة غير متوقعة. جرّب تاني.', env, request);
  }

  const result = normalize(parsed, {
    topic,
    language,
    subject,
    grade,
    sourceCount,
    chunks,
    supports: meta.groundingSupports || [],
    text,
    model
  });

  return json(result, 200, env, request);
}

/* ------------------------------------------------------------------ */
/* Gemini                                                              */
/* ------------------------------------------------------------------ */

function buildPrompt({ topic, subject, grade, language, sourceCount }) {
  const langLine = language === 'en'
    ? 'Write every string value in English.'
    : 'Write every string value in Arabic (Modern Standard Arabic, clear and simple).';

  return [
    'You are a research assistant for school students. You do NOT write the final essay; you gather real sources, summarise them, and outline the research.',
    '',
    'Topic: ' + topic,
    subject ? 'Subject: ' + subject : '',
    grade ? 'Grade: ' + grade : '',
    '',
    'Use Google Search to find real, current sources. Then answer with ONE JSON object and nothing else (no markdown, no code fences).',
    '',
    'Required JSON shape:',
    '{',
    '  "summary": "3 short paragraphs separated by \\n\\n, plain text",',
    '  "outline": [{ "title": "section title", "description": "one sentence" }],',
    '  "findings": [{ "claim": "one sentence with a concrete, verifiable fact", "sourceUrl": "exact URL from the search results", "sourceTitle": "page title", "unsupported": false }]',
    '}',
    '',
    'Rules that are not negotiable:',
    '1. "findings" must contain exactly ' + sourceCount + ' items.',
    '2. Every claim must be supported by a page you actually found through search. "sourceUrl" must be copied character for character from the search results. Never invent, shorten, prettify or guess a URL.',
    '3. If you cannot support a claim with a page you found, keep the claim short, set "sourceUrl" to "" and "unsupported" to true. It is fine to have one or two of these; it is not fine to attach a wrong link.',
    '4. Never state a number, date or statistic you did not read in a source. If you are unsure of a figure, leave the figure out.',
    '5. "outline" must contain 4 to 6 sections that follow a logical research order.',
    '6. The summary must stay faithful to the findings and must not add new claims.',
    langLine
  ].filter(Boolean).join('\n');
}

async function callGemini({ key, model, prompt }) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 4096, topP: 0.95 }
      })
    });
  } catch (e) {
    throw { status: 502, code: 'network', message: 'مش قادر أوصل لخدمة البحث. جرّب تاني بعد شوية.' };
  }

  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    if (res.status === 400 || res.status === 403) {
      throw { status: 502, code: 'bad_key', message: 'المفتاح مرفوض أو مش مفعّل عليه الموديل. راجع المفتاح في الإعدادات.' };
    }
    if (res.status === 429) {
      throw { status: 429, code: 'quota', message: 'الحصة اليومية من البحث خلصت. جرّب بعد شوية أو بكرة.' };
    }
    throw { status: 502, code: 'upstream', message: 'خدمة البحث رجّعت خطأ (' + res.status + '). جرّب تاني.' , detail: raw.slice(0, 200) };
  }

  return res.json();
}

/* ------------------------------------------------------------------ */
/* المصادر: تحويل روابط جوجل المؤقتة لروابط حقيقية                      */
/* ------------------------------------------------------------------ */

function isRedirectHost(u) {
  try {
    const h = new URL(u).hostname;
    return h === 'vertexaisearch.cloud.google.com' || h.endsWith('.vertexaisearch.cloud.google.com');
  } catch (e) { return false; }
}

async function resolveChunks(rawChunks) {
  const out = [];
  for (const c of rawChunks) {
    const web = c && c.web;
    if (!web || !web.uri) continue;
    let url = web.uri;
    let temporary = false;
    if (isRedirectHost(url)) {
      const real = await followRedirect(url);
      if (real) url = real;
      else temporary = true;
    }
    out.push({
      url,
      title: (web.title || '').trim() || hostOf(url),
      originalUrl: web.uri,
      temporary
    });
  }
  // إزالة التكرار مع الحفاظ على الترتيب
  const seen = new Set();
  return out.filter((s) => {
    const k = normUrl(s.url);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

async function followRedirect(url) {
  try {
    const res = await fetch(url, { method: 'GET', redirect: 'manual', headers: { 'user-agent': 'abhath-research/1.0' } });
    const loc = res.headers.get('location');
    if (loc && /^https?:\/\//i.test(loc)) return loc;
    return null;
  } catch (e) {
    return null;
  }
}

function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
}

function normUrl(u) {
  try {
    const x = new URL(String(u));
    return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase();
  } catch (e) {
    return '';
  }
}

/* ------------------------------------------------------------------ */
/* قراءة رد النموذج والتحقق منه                                        */
/* ------------------------------------------------------------------ */

function parseModelJson(text) {
  const cleaned = String(text).trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (e) { /* جرّب استخراج أول كائن JSON */ }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch (e) { /* لا شيء */ }
  }
  return null;
}

function normalize(parsed, ctx) {
  const chunks = ctx.chunks || [];
  const byNorm = new Map();
  chunks.forEach((c) => { byNorm.set(normUrl(c.url), c); byNorm.set(normUrl(c.originalUrl), c); });

  const findings = (Array.isArray(parsed.findings) ? parsed.findings : []).slice(0, MAX_SOURCES).map((f, i) => {
    const claim = String((f && f.claim) || '').trim();
    const claimedUrl = String((f && f.sourceUrl) || '').trim();
    let chunk = claimedUrl ? byNorm.get(normUrl(claimedUrl)) : null;

    // لو النموذج مدّش رابط صالح، نحاول نلاقي دعم من groundingSupports لنفس الجملة
    if (!chunk && claim) {
      chunk = chunkForClaim(claim, ctx);
    }

    if (chunk) {
      return {
        claim,
        grounded: true,
        source: { title: chunk.title || hostOf(chunk.url), url: chunk.url, temporary: !!chunk.temporary }
      };
    }
    return {
      claim,
      grounded: false,
      source: null,
      note: 'مفيش مصدر مؤكد للجملة دي في نتائج البحث. راجعها أو شيلها.'
    };
  }).filter((f) => f.claim);

  // المصادر: اللي اتستخدمت فعلاً الأول، وبعدها الباقي من نتائج البحث
  const used = new Set();
  findings.forEach((f) => { if (f.source) used.add(normUrl(f.source.url)); });
  const sources = chunks
    .slice()
    .sort((a, b) => (used.has(normUrl(b.url)) ? 1 : 0) - (used.has(normUrl(a.url)) ? 1 : 0))
    .map((c) => ({ title: c.title || hostOf(c.url), url: c.url, temporary: !!c.temporary }));

  const outline = (Array.isArray(parsed.outline) ? parsed.outline : [])
    .map((s) => ({ title: String((s && s.title) || '').trim(), description: String((s && s.description) || '').trim() }))
    .filter((s) => s.title)
    .slice(0, 8);

  const groundedCount = findings.filter((f) => f.grounded).length;
  const notices = [];
  if (!sources.length) {
    notices.push('البحث مارجّعش روابط مصادق عليها، فكل النقاط معروضة كغير موثّقة.');
  } else if (groundedCount < findings.length) {
    notices.push('في ' + (findings.length - groundedCount) + ' نقطة بدون مصدر مؤكد، ومعلّمة بوضوح.');
  }

  return {
    demo: false,
    topic: ctx.topic,
    meta: { subject: ctx.subject, grade: ctx.grade, language: ctx.language, sourceCount: ctx.sourceCount },
    generatedAt: new Date().toISOString(),
    model: ctx.model,
    summary: String(parsed.summary || '').trim(),
    outline,
    findings,
    sources,
    notices
  };
}

function chunkForClaim(claim, ctx) {
  const text = ctx.text || '';
  const needle = claim.slice(0, 40);
  const pos = text.indexOf(needle);
  if (pos < 0) return null;
  const supports = ctx.supports || [];
  for (const s of supports) {
    const seg = s && s.segment;
    if (!seg || typeof seg.startIndex !== 'number') continue;
    if (pos >= seg.startIndex && pos < seg.endIndex) {
      const idx = Array.isArray(s.groundingChunkIndices) ? s.groundingChunkIndices[0] : null;
      if (idx != null && ctx.chunks[idx]) return ctx.chunks[idx];
    }
  }
  return null;
}
