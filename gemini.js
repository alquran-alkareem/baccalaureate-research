/* ابحاث البكالوريا — الاتصال المباشر بـ Gemini من المتصفح.
 *
 * المفتاح بيتحفظ في localStorage على جهاز الزائر بس، وبيتبعت لجوجل في هيدر الطلب.
 * مفيش سيرفر وسيط في النسخة دي. الاتصال بـ generativelanguage.googleapis.com
 * مسموح من المتصفح (CORS متأكد منه: preflight بيرجع الدومين، وردود الخطأ كذلك).
 *
 * كل التحقق من المصادر بيحصل هنا قبل العرض: أي رابط مش موجود في نتائج البحث
 * اللي جوجل رجّعها بيتشال، والنقطة بتتعلّم «غير موثّقة».
 */
(function (root) {
  'use strict';

  var KEY_STORE = 'abhath-gemini-key';
  var MODEL = 'gemini-2.5-flash';
  var ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent';
  var TIMEOUT_MS = 60000;

  /* ---------------- المفتاح ---------------- */

  function getKey() {
    try { return String(localStorage.getItem(KEY_STORE) || '').trim(); } catch (e) { return ''; }
  }
  function setKey(k) {
    try { localStorage.setItem(KEY_STORE, String(k || '').trim()); return true; } catch (e) { return false; }
  }
  function clearKey() {
    try { localStorage.removeItem(KEY_STORE); } catch (e) {}
  }

  /* ---------------- أدوات ---------------- */

  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function normUrl(u) {
    try {
      var x = new URL(String(u));
      return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase();
    } catch (e) { return ''; }
  }
  function isRedirectHost(u) {
    try {
      var h = new URL(u).hostname;
      return h === 'vertexaisearch.cloud.google.com' || h.endsWith('.vertexaisearch.cloud.google.com');
    } catch (e) { return false; }
  }

  function buildPrompt(p) {
    var langLine = p.language === 'en'
      ? 'Write every string value in English.'
      : 'Write every string value in Arabic (Modern Standard Arabic, clear and simple).';

    return [
      'You are a research assistant for school students. You do NOT write the final essay; you gather real sources, summarise them, and outline the research.',
      '',
      'Topic: ' + p.topic,
      p.subject ? 'Subject: ' + p.subject : '',
      p.grade ? 'Grade: ' + p.grade : '',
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
      '1. "findings" must contain exactly ' + p.sourceCount + ' items.',
      '2. Every claim must be supported by a page you actually found through search. "sourceUrl" must be copied character for character from the search results. Never invent, shorten, prettify or guess a URL.',
      '3. If you cannot support a claim with a page you found, keep the claim short, set "sourceUrl" to "" and "unsupported" to true. One or two of these is fine; a wrong link is not.',
      '4. Never state a number, date or statistic you did not read in a source. If you are unsure of a figure, leave the figure out.',
      '5. "outline" must contain 4 to 6 sections that follow a logical research order.',
      '6. The summary must stay faithful to the findings and must not add new claims.',
      langLine
    ].filter(Boolean).join('\n');
  }

  function parseModelJson(text) {
    var cleaned = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(cleaned); } catch (e) {}
    var start = cleaned.indexOf('{');
    var end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { return JSON.parse(cleaned.slice(start, end + 1)); } catch (e) {}
    }
    return null;
  }

  /* مواضع الدعم في الرد بتيجي بإزاحات بايت (UTF-8) مش حروف، فبنقارن بايتات. */
  function byteIndexOf(haystackBytes, needleBytes) {
    outer:
    for (var i = 0; i <= haystackBytes.length - needleBytes.length; i++) {
      for (var j = 0; j < needleBytes.length; j++) {
        if (haystackBytes[i + j] !== needleBytes[j]) continue outer;
      }
      return i;
    }
    return -1;
  }

  function chunkForClaim(claim, text, supports, chunks) {
    if (!text || !supports || !supports.length) return null;
    var enc = new TextEncoder();
    var textBytes = enc.encode(text);
    var pos = byteIndexOf(textBytes, enc.encode(claim.slice(0, 40)));
    if (pos < 0) return null;
    for (var i = 0; i < supports.length; i++) {
      var s = supports[i];
      var seg = s && s.segment;
      if (!seg || typeof seg.startIndex !== 'number') continue;
      if (pos >= seg.startIndex && pos < seg.endIndex) {
        var idx = Array.isArray(s.groundingChunkIndices) ? s.groundingChunkIndices[0] : null;
        if (idx != null && chunks[idx]) return chunks[idx];
      }
    }
    return null;
  }

  function readChunks(meta) {
    var raw = (meta && meta.groundingChunks) || [];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var w = raw[i] && raw[i].web;
      if (!w || !w.uri) continue;
      out.push({
        url: w.uri,
        title: String(w.title || '').trim() || hostOf(w.uri),
        temporary: isRedirectHost(w.uri)
      });
    }
    var seen = {};
    return out.filter(function (c) {
      var k = normUrl(c.url);
      if (!k || seen[k]) return false;
      seen[k] = 1;
      return true;
    });
  }

  function normalize(parsed, ctx) {
    var chunks = ctx.chunks;
    var byNorm = {};
    chunks.forEach(function (c) { byNorm[normUrl(c.url)] = c; });

    var findings = (Array.isArray(parsed.findings) ? parsed.findings : []).slice(0, 10).map(function (f) {
      var claim = String((f && f.claim) || '').trim();
      var claimedUrl = String((f && f.sourceUrl) || '').trim();
      var chunk = claimedUrl ? byNorm[normUrl(claimedUrl)] : null;
      if (!chunk && claim) chunk = chunkForClaim(claim, ctx.text, ctx.supports, chunks);

      if (chunk) {
        return {
          claim: claim,
          grounded: true,
          source: { title: chunk.title, url: chunk.url, temporary: !!chunk.temporary }
        };
      }
      return {
        claim: claim,
        grounded: false,
        source: null,
        note: 'مفيش مصدر مؤكد للجملة دي في نتائج البحث. راجعها أو شيلها.'
      };
    }).filter(function (f) { return f.claim; });

    var used = {};
    findings.forEach(function (f) { if (f.source) used[normUrl(f.source.url)] = 1; });
    var sources = chunks.slice().sort(function (a, b) {
      return (used[normUrl(b.url)] ? 1 : 0) - (used[normUrl(a.url)] ? 1 : 0);
    }).map(function (c) { return { title: c.title, url: c.url, temporary: !!c.temporary }; });

    var outline = (Array.isArray(parsed.outline) ? parsed.outline : []).map(function (s) {
      return { title: String((s && s.title) || '').trim(), description: String((s && s.description) || '').trim() };
    }).filter(function (s) { return s.title; }).slice(0, 8);

    var groundedCount = findings.filter(function (f) { return f.grounded; }).length;
    var notices = [];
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
      model: MODEL,
      summary: String(parsed.summary || '').trim(),
      outline: outline,
      findings: findings,
      sources: sources,
      notices: notices
    };
  }

  /* ---------------- النداء ---------------- */

  function apiError(status, body) {
    var detail = '';
    try {
      detail = (body.error.details || []).map(function (d) { return d.reason || ''; }).join(',');
    } catch (e) {}
    if (status === 400 && /API_KEY_INVALID|API key not valid/i.test((body && body.error && body.error.message) || '') ) {
      return 'المفتاح مرفوض. اتأكد إنك نسخته كامل، أو اعمل مفتاح جديد من Google AI Studio.';
    }
    if (status === 400) return 'الطلب مرفوض من جوجل. جرّب تغيّر صياغة الموضوع.';
    if (status === 403) return 'المفتاح مش مفعّل عليه الموديل ده (' + MODEL + '). جرّب مفتاح تاني من مشروع تاني.';
    if (status === 429) return 'الحصة اليومية خلصت أو في ضغط على المفتاح. استنى شوية أو جرّب بكرة.';
    if (status >= 500) return 'خدمة جوجل وقعت مؤقتًا (' + status + '). جرّب تاني بعد شوية.';
    return 'خطأ من جوجل (' + status + ')' + (detail ? ': ' + detail : '') + '.';
  }

  function research(params) {
    var key = getKey();
    if (!key) return Promise.reject(new Error('مفيش مفتاح محفوظ. حط مفتاحك في إعدادات المفتاح.'));
    if (!params || !params.topic) return Promise.reject(new Error('الموضوع فاضي.'));

    var payload = {
      contents: [{ role: 'user', parts: [{ text: buildPrompt(params) }] }],
      tools: [{ googleSearch: {} }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 4096, topP: 0.95 }
    };

    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;

    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    }).catch(function (err) {
      if (err && err.name === 'AbortError') throw new Error('الطلب أخد وقت طويل (' + (TIMEOUT_MS / 1000) + ' ثانية) واتوقف. جرّب تاني.');
      throw new Error('مش قادر أوصل لجوجل من المتصفح. اتأكد إن النت شغال، وإن مفيش مانع بيمنع الاتصال.');
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) throw new Error(apiError(res.status, body));
        return body;
      });
    }).then(function (body) {
      var cand = body && body.candidates && body.candidates[0];
      var text = cand && cand.content && Array.isArray(cand.content.parts)
        ? cand.content.parts.map(function (p) { return p.text || ''; }).join('')
        : '';
      if (!text) {
        if (cand && cand.finishReason === 'SAFETY') throw new Error('الموضوع اترفض من فلتر المحتوى. جرّب صياغة تانية.');
        if (body && body.promptFeedback && body.promptFeedback.blockReason) throw new Error('الطلب اترفض من فلتر المحتوى. جرّب صياغة تانية.');
        throw new Error('مفيش نتيجة راجعة من البحث. جرّب تاني.');
      }
      var parsed = parseModelJson(text);
      if (!parsed) throw new Error('الرد رجع بصيغة غير متوقعة. جرّب تاني.');

      var meta = cand.groundingMetadata || {};
      return normalize(parsed, {
        topic: params.topic,
        subject: params.subject,
        grade: params.grade,
        language: params.language === 'en' ? 'en' : 'ar',
        sourceCount: params.sourceCount,
        chunks: readChunks(meta),
        supports: meta.groundingSupports || [],
        text: text
      });
    }).then(function (out) {
      if (timer) clearTimeout(timer);
      return out;
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  root.abhathGemini = {
    MODEL: MODEL,
    ENDPOINT: ENDPOINT,
    getKey: getKey,
    setKey: setKey,
    clearKey: clearKey,
    research: research,
    // معروضة للتجربة والاختبار
    _internal: { buildPrompt: buildPrompt, normalize: normalize, parseModelJson: parseModelJson, readChunks: readChunks }
  };
})(window);
