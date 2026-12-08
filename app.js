/* ابحاث البكالوريا — منطق الواجهة. بدون مكتبات. */
(function () {
  'use strict';

  var cfg = Object.assign({ mode: 'auto' }, window.ABHATH_CONFIG || {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var state = { lang: 'ar', data: null, busy: false };

  /* ---------------- أدوات ---------------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function safeUrl(u) {
    try {
      var x = new URL(String(u), location.href);
      return (x.protocol === 'http:' || x.protocol === 'https:') ? x.href : '';
    } catch (e) { return ''; }
  }

  function domainOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  function toast(msg) {
    var t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  var G = window.abhathGemini || null;

  function hasKey() { return !!(G && G.getKey()); }

  function isDemo() {
    if (cfg.mode === 'demo') return true;
    return !hasKey();
  }

  function slug(s) {
    return String(s || 'research').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-').slice(0, 40) || 'research';
  }

  /* ---------------- الثيم ---------------- */

  (function theme() {
    var saved = null;
    try { saved = localStorage.getItem('abhath-theme'); } catch (e) {}
    var dark = saved ? saved === 'dark' : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  })();

  function syncThemeBtn() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var btn = $('#themeToggle');
    btn.setAttribute('aria-pressed', String(dark));
    btn.setAttribute('aria-label', dark ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الليلي');
  }

  /* ---------------- النموذج ---------------- */

  function bindForm() {
    $('#themeToggle').addEventListener('click', function () {
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      var next = dark ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('abhath-theme', next); } catch (e) {}
      syncThemeBtn();
    });
    syncThemeBtn();

    Array.prototype.forEach.call(document.querySelectorAll('#examples .chip'), function (chip) {
      chip.addEventListener('click', function () {
        $('#topic').value = chip.getAttribute('data-topic');
        $('#topic').focus();
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('#langGroup .seg'), function (seg) {
      seg.addEventListener('click', function () {
        state.lang = seg.getAttribute('data-lang');
        Array.prototype.forEach.call(document.querySelectorAll('#langGroup .seg'), function (s) {
          var on = s === seg;
          s.classList.toggle('is-active', on);
          s.setAttribute('aria-checked', String(on));
        });
      });
    });

    var range = $('#srcCount');
    range.addEventListener('input', function () { $('#srcCountOut').textContent = range.value; });

    $('#searchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.busy) return;
      var topic = $('#topic').value.trim();
      if (topic.length < 3) {
        $('#topic').focus();
        toast('اكتب الموضوع الأول (٣ حروف على الأقل).');
        return;
      }
      run({
        topic: topic,
        subject: $('#subject').value,
        grade: $('#grade').value,
        language: state.lang,
        sourceCount: Number(range.value)
      });
    });

    var hint = $('#modeHint');
    void hint;
    bindKey();
  }

  /* ---------------- إعدادات المفتاح ---------------- */

  function updateMode() {
    var demo = isDemo();
    var hint = $('#modeHint');
    if (demo) {
      hint.textContent = 'مفيش مفتاح محفوظ، فهتشتغل في الوضع التجريبي ببيانات عيّنة.';
      hint.classList.add('hint--warn');
    } else {
      hint.textContent = 'المفتاح محفوظ على الجهاز ده، والبحث بيروح لجوجل مباشرة.';
      hint.classList.remove('hint--warn');
    }
    var pill = $('#keyState');
    if (pill) {
      pill.textContent = hasKey() ? 'مفتاح محفوظ' : 'مفيش مفتاح';
      pill.classList.toggle('pill--ok', hasKey());
    }
    var input = $('#apiKey');
    if (input) {
      input.value = '';
      input.placeholder = hasKey() ? 'مفتاح محفوظ ✓ — الصق مفتاح جديد للتغيير' : 'الصق المفتاح هنا (AIza…)';
    }
  }

  function bindKey() {
    var input = $('#apiKey');
    var box = $('#settings');

    $('#saveKey').addEventListener('click', function () {
      var k = String(input.value || '').trim();
      if (!k) { toast('الصق المفتاح الأول.'); input.focus(); return; }
      if (k.length < 20) { toast('المفتاح قصير أوي، اتأكد إنك نسخته كامل.'); input.focus(); return; }
      if (!G || !G.setKey(k)) { toast('المتصفح مش سامح بالتخزين (تصفح متخفي؟).'); return; }
      updateMode();
      if (box) box.open = false;
      toast('المفتاح اتحفظ على الجهاز ده.');
    });

    $('#clearKey').addEventListener('click', function () {
      if (G) G.clearKey();
      updateMode();
      toast('المفتاح اتمسح. رجعنا للوضع التجريبي.');
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('#saveKey').click(); }
    });

    if (box && !hasKey()) box.open = true;
    updateMode();
  }

  /* ---------------- التشغيل ---------------- */

  var stepsAr = ['بنبعت الموضوع للبحث', 'بنجمع المصادر ونتأكد من الروابط', 'بنرتّب النقاط والملخص'];

  function showLoading(demo) {
    var box = $('#status');
    box.hidden = false;
    $('#results').hidden = true;
    var rows = (demo ? [stepsAr[0]] : stepsAr).map(function (t, i) {
      return '<div class="status__row' + (i === 0 ? ' is-on is-live' : '') + '" data-step="' + i + '">'
        + '<span class="status__dot"></span><span>' + esc(t) + '</span></div>';
    }).join('');
    box.innerHTML = '<div class="card status__card">'
      + '<p class="status__title">' + (demo ? 'بنجهّز العيّنة' : 'البحث شغال…') + '</p>'
      + rows
      + '<div class="skeleton"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>'
      + '<p class="status__body">' + (demo ? 'ثانية واحدة.' : 'ده ممكن ياخد من ١٠ لـ٣٠ ثانية حسب عدد المصادر.') + '</p>'
      + '</div>';
    return function advance(i) {
      Array.prototype.forEach.call(box.querySelectorAll('.status__row'), function (r, idx) {
        r.classList.toggle('is-on', idx <= i);
        r.classList.toggle('is-live', idx === i);
      });
    };
  }

  function showError(msg, onRetry) {
    var box = $('#status');
    box.hidden = false;
    box.innerHTML = '<div class="card alert">'
      + '<h3>البحث مكمّلش</h3>'
      + '<p>' + esc(msg) + '</p>'
      + '<button class="btn btn--ghost" type="button" id="retryBtn">جرّب تاني</button>'
      + '</div>';
    var b = $('#retryBtn');
    if (b) b.addEventListener('click', onRetry);
  }

  function clearStatus() { var b = $('#status'); b.hidden = true; b.innerHTML = ''; }

  function run(params) {
    state.busy = true;
    $('#goBtn').disabled = true;
    var demo = isDemo();
    var advance = showLoading(demo);
    var timers = [];
    if (!demo) {
      timers.push(setTimeout(function () { advance(1); }, 4000));
      timers.push(setTimeout(function () { advance(2); }, 12000));
    }
    var done = function () {
      timers.forEach(clearTimeout);
      state.busy = false;
      $('#goBtn').disabled = false;
    };

    var finish = function (data) {
      done();
      clearStatus();
      state.data = data;
      render(data, params);
    };
    var fail = function (msg) {
      done();
      showError(msg, function () { run(params); });
    };

    if (demo) {
      setTimeout(function () {
        var d = JSON.parse(JSON.stringify(window.ABHATH_DEMO));
        d.meta = Object.assign({}, d.meta, { subject: params.subject, grade: params.grade, language: params.language });
        finish(d);
      }, 700);
      return;
    }

    if (!G) { fail('موديول البحث مش محمّل. حدّث الصفحة.'); return; }
    if (!hasKey()) { fail('مفيش مفتاح محفوظ. افتح «مفتاح Gemini» فوق وحط مفتاحك.', function () { var s = $('#settings'); if (s) { s.open = true; s.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }); return; }

    G.research(params).then(function (body) {
      if (!body || !Array.isArray(body.findings)) throw new Error('شكل الرد غير متوقع.');
      finish(body);
    }).catch(function (err) {
      fail(err && err.message ? err.message : 'مش قادر أوصل لخدمة البحث.');
    });
  }

  /* ---------------- العرض ---------------- */

  function render(data, params) {
    var host = $('#results');
    var findings = Array.isArray(data.findings) ? data.findings : [];
    var sources = Array.isArray(data.sources) ? data.sources : [];
    var groundedCount = findings.filter(function (f) { return f.grounded && f.source && safeUrl(f.source.url); }).length;
    var meta = data.meta || params || {};

    var metaChips = [];
    if (meta.subject) metaChips.push(meta.subject);
    if (meta.grade) metaChips.push(meta.grade);
    metaChips.push((meta.language === 'en') ? 'English' : 'العربية');
    metaChips.push(findings.length + ' نقطة');
    metaChips.push(sources.length + ' مصدر');

    var html = '';

    html += '<div class="card result-head">'
      + (data.demo ? '<span class="badge-demo">وضع تجريبي — عيّنة محفوظة</span>' : '')
      + '<h2 dir="auto">' + esc(data.topic || '') + '</h2>'
      + '<div class="meta">' + metaChips.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') + '</div>'
      + (Array.isArray(data.notices) && data.notices.length
          ? '<p class="status__body">' + data.notices.map(esc).join(' ') + '</p>' : '')
      + '</div>';

    if (data.summary) {
      html += '<div class="card">'
        + '<div class="section__head"><h3>الملخص</h3>'
        + '<button class="btn btn--ghost" type="button" data-copy="summary">نسخ الملخص</button></div>'
        + '<div class="summary-text">' + String(data.summary).split(/\n{2,}/).map(function (p) {
            return '<p dir="auto">' + esc(p.trim()) + '</p>';
          }).join('') + '</div>'
        + '</div>';
    }

    if (Array.isArray(data.outline) && data.outline.length) {
      html += '<div class="card">'
        + '<div class="section__head"><h3>مخطط البحث</h3><small>' + data.outline.length + ' أقسام</small></div>'
        + '<ol class="outline">' + data.outline.map(function (s) {
            return '<li><div><strong dir="auto">' + esc(s.title) + '</strong>'
              + (s.description ? '<p dir="auto">' + esc(s.description) + '</p>' : '') + '</div></li>';
          }).join('') + '</ol></div>';
    }

    if (findings.length) {
      html += '<div class="card">'
        + '<div class="section__head"><h3>النقاط الأساسية</h3><small>'
        + groundedCount + ' من ' + findings.length + ' موثّقة بمصدر</small></div>'
        + '<ol class="findings">' + findings.map(function (f, i) {
            var url = f.grounded && f.source ? safeUrl(f.source.url) : '';
            var ok = !!url;
            var out = '<li class="finding' + (ok ? '' : ' finding--open') + '">'
              + '<div class="finding__top"><span class="finding__num">' + (i + 1) + '</span>'
              + '<span class="flag ' + (ok ? 'flag--ok">موثّق' : 'flag--open">غير موثّق') + '</span></div>'
              + '<p class="finding__claim" dir="auto">' + esc(f.claim) + '</p>';
            if (ok) {
              out += '<a class="source" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">'
                + '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M14 4h6v6M20 4l-8.5 8.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
                + '<span class="source__body"><span class="source__title" dir="auto">' + esc(f.source.title || domainOf(url)) + '</span>'
                + '<span class="source__url">' + esc(domainOf(url)) + '</span></span></a>';
            } else {
              out += '<p class="finding__note">' + esc(f.note || 'النموذج مقدرش يربط الجملة دي بمصدر في نتائج البحث، فمتستخدمهاش كحقيقة.') + '</p>';
            }
            return out + '</li>';
          }).join('') + '</ol></div>';
    }

    if (sources.length) {
      html += '<div class="card">'
        + '<div class="section__head"><h3>المصادر</h3><small>روابط حقيقية من نتائج البحث</small></div>'
        + '<ul class="source-list">' + sources.map(function (s) {
            var url = safeUrl(s.url);
            if (!url) return '';
            return '<li><a class="source" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">'
              + '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M14 4h6v6M20 4l-8.5 8.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
              + '<span class="source__body"><span class="source__title" dir="auto">' + esc(s.title || domainOf(url)) + '</span>'
              + '<span class="source__url">' + esc(url.replace(/^https?:\/\//, '')) + '</span></span></a></li>';
          }).join('') + '</ul></div>';
    }

    html += '<div class="card">'
      + '<div class="section__head"><h3>خُد النتيجة معاك</h3></div>'
      + '<div class="export-bar">'
      + '<button class="btn btn--ghost" type="button" data-export="copyall">نسخ الكل</button>'
      + '<button class="btn btn--ghost" type="button" data-export="txt">تحميل نص</button>'
      + '<button class="btn btn--ghost" type="button" data-export="docx">تحميل Word</button>'
      + '</div></div>';

    host.innerHTML = html;
    host.hidden = false;
    host.scrollIntoView({ behavior: 'smooth', block: 'start' });

    host.addEventListener('click', function (e) {
      var copyBtn = e.target.closest('[data-copy="summary"]');
      if (copyBtn) { copyText(String(data.summary || '')); return; }
      var exp = e.target.closest('[data-export]');
      if (!exp) return;
      var kind = exp.getAttribute('data-export');
      if (kind === 'copyall') copyText(toText(data));
      else if (kind === 'txt') download(new Blob([toText(data)], { type: 'text/plain;charset=utf-8' }), 'abhath-' + slug(data.topic) + '.txt');
      else if (kind === 'docx') downloadDocx(data);
    });
  }

  /* ---------------- النسخ والتصدير ---------------- */

  function copyText(text) {
    var ok = function () { toast('اتنسخ.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('النسخ مش متاح في المتصفح ده.'); }
      document.body.removeChild(ta);
    }
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
    toast('بينزل الملف…');
  }

  function downloadDocx(data) {
    if (!window.buildDocxBytes) { toast('مُصدِّر Word مش محمّل.'); return; }
    try {
      var bytes = window.buildDocxBytes(data);
      download(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'abhath-' + slug(data.topic) + '.docx');
    } catch (e) {
      toast('مقدرتش أبني ملف Word.');
    }
  }

  function toText(data) {
    var L = [];
    L.push('ابحاث البكالوريا — مساعد المصادر والتلخيص');
    L.push(data.topic || '');
    var m = data.meta || {};
    L.push([m.subject, m.grade, (m.language === 'en' ? 'English' : 'العربية')].filter(Boolean).join(' · '));
    L.push('');
    if (data.summary) { L.push('— الملخص —'); L.push(data.summary); L.push(''); }
    if (Array.isArray(data.outline) && data.outline.length) {
      L.push('— مخطط البحث —');
      data.outline.forEach(function (s, i) { L.push((i + 1) + '. ' + s.title); if (s.description) L.push('   ' + s.description); });
      L.push('');
    }
    L.push('— النقاط الأساسية —');
    (data.findings || []).forEach(function (f, i) {
      L.push((i + 1) + '. ' + f.claim);
      if (f.grounded && f.source && f.source.url) L.push('   المصدر: ' + f.source.title + ' — ' + f.source.url);
      else L.push('   بدون مصدر مؤكد — راجعها قبل الاستخدام.');
    });
    L.push('');
    L.push('— المصادر —');
    (data.sources || []).forEach(function (s, i) { L.push('[' + (i + 1) + '] ' + s.title); L.push('    ' + s.url); });
    L.push('');
    L.push('الأداة دي بتجمع مصادر وتلخصها. الكتابة النهائية بأسلوبك، والمصادر كلها مفتوحة تراجعها بنفسك.');
    return L.join('\n');
  }

  /* ---------------- بدء ---------------- */

  bindForm();
})();
