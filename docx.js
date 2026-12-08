/* مُصدِّر DOCX بسيط يعمل في المتصفح من غير أي مكتبات.
 * بيبني ملف Word صالح (Office Open XML) ويضغطه كـ zip بطريقة store (بدون ضغط).
 * بيتعرض على window.buildDocxBytes(data) ويرجّع Uint8Array.
 * الملف ده مستقل عن الـ DOM عشان ينفع يتجرب من غير متصفح.
 */
(function (root) {
  'use strict';

  var enc = new TextEncoder();

  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function isArabic(s) { return /[\u0600-\u06FF]/.test(String(s || '')); }

  function crc32(u8) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) {
      crc ^= u8[i];
      for (var k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function zipStore(files) {
    var chunks = [], central = [], offset = 0, centralSize = 0;
    var dosDate = ((2026 - 1980) << 9) | (12 << 5) | 8;
    var dosTime = (12 << 11);

    files.forEach(function (f) {
      var nameBytes = enc.encode(f.name);
      var data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      var crc = crc32(data);

      var local = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);        // أسماء الملفات UTF-8
      lv.setUint16(8, 0, true);             // طريقة التخزين
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      chunks.push(local, data);

      var cd = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);

      offset += local.length + data.length;
      centralSize += cd.length;
    });

    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    var total = offset + centralSize + 22;
    var out = new Uint8Array(total);
    var pos = 0;
    chunks.concat(central, [eocd]).forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }

  /* ---------- أجزاء الـ docx ---------- */

  function para(text, o) {
    o = o || {};
    var rtl = o.rtl !== undefined ? o.rtl : isArabic(text);
    var rPr = '<w:rPr>'
      + '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>'
      + (o.bold ? '<w:b/><w:bCs/>' : '')
      + (o.color ? '<w:color w:val="' + o.color + '"/>' : '')
      + '<w:sz w:val="' + (o.size || 24) + '"/><w:szCs w:val="' + (o.size || 24) + '"/>'
      + (rtl ? '<w:rtl/>' : '')
      + '</w:rPr>';
    var pPr = '<w:pPr>'
      + (o.bidi === false ? '' : '<w:bidi/>')
      + '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after === undefined ? 160 : o.after) + '" w:line="288" w:lineRule="auto"/>'
      + '</w:pPr>';
    var runs = String(text).split('\n').map(function (line, i) {
      return (i ? '<w:br/>' : '') + '<w:t xml:space="preserve">' + xmlEsc(line) + '</w:t>';
    }).join('');
    return '<w:p>' + pPr + '<w:r>' + rPr + runs + '</w:r></w:p>';
  }

  function heading(text, level) {
    return para(text, {
      bold: true,
      size: level === 1 ? 36 : (level === 2 ? 30 : 26),
      color: level === 1 ? '0E7C66' : '14211F',
      before: level === 1 ? 320 : 240,
      after: 120
    });
  }

  function buildDocument(data) {
    var body = [];
    var lang = (data.meta && data.meta.language) || 'ar';

    body.push(para('ابحاث البكالوريا — مساعد المصادر والتلخيص', { size: 20, color: '6B7A76', after: 60 }));
    body.push(para(data.topic || 'نتيجة البحث', { bold: true, size: 40, after: 120 }));

    var metaLine = [];
    if (data.meta && data.meta.subject) metaLine.push('المادة: ' + data.meta.subject);
    if (data.meta && data.meta.grade) metaLine.push('الصف: ' + data.meta.grade);
    metaLine.push('اللغة: ' + (lang === 'en' ? 'English' : 'العربية'));
    if (data.generatedAt) {
      var d = new Date(data.generatedAt);
      if (!isNaN(d.getTime())) {
        var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        metaLine.push('التاريخ: ' + String.fromCharCode(0x2066) + iso + String.fromCharCode(0x2069));
      }
    }
    body.push(para(metaLine.join(' · '), { size: 20, color: '6B7A76', after: 240 }));

    body.push(heading('الملخص', 2));
    String(data.summary || '').split(/\n{2,}/).forEach(function (p) {
      if (p.trim()) body.push(para(p.trim()));
    });

    body.push(heading('مخطط البحث', 2));
    (data.outline || []).forEach(function (s, i) {
      body.push(para((i + 1) + '. ' + s.title, { bold: true, size: 26, before: 120, after: 40 }));
      if (s.description) body.push(para(s.description, { size: 24, color: '3D4A47', after: 120 }));
    });

    body.push(heading('النقاط الأساسية ومصادرها', 2));
    (data.findings || []).forEach(function (f, i) {
      body.push(para((i + 1) + '. ' + f.claim, { size: 26, before: 120, after: 40 }));
      if (f.grounded && f.source && f.source.url) {
        body.push(para('المصدر: ' + f.source.title + ' — ' + f.source.url, { size: 20, color: '146F57', after: 120 }));
      } else {
        body.push(para('بدون مصدر مؤكد: الجملة دي مش مربوطة بمصدر في نتائج البحث، راجعها قبل الاستخدام.', { size: 20, color: '9A5A0C', after: 120 }));
      }
    });

    body.push(heading('المصادر', 2));
    (data.sources || []).forEach(function (s, i) {
      body.push(para('[' + (i + 1) + '] ' + s.title, { size: 22, after: 20 }));
      body.push(para(s.url, { size: 20, color: '0E7C66', bidi: false, rtl: false, after: 120 }));
    });

    body.push(heading('ملاحظة', 2));
    body.push(para('الأداة دي بتجمع مصادر وتلخصها وتساعدك تعمل مخطط. الكتابة النهائية بأسلوبك، والمصادر كلها مفتوحة تراجعها بنفسك.', { size: 20, color: '6B7A76' }));

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
      + 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + '<w:body>' + body.join('') 
      + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
      + '<w:pgMar w:top="1440" w:right="1247" w:bottom="1440" w:left="1247" w:header="708" w:footer="708" w:gutter="0"/>'
      + '<w:bidi/></w:sectPr>'
      + '</w:body></w:document>';
  }

  function buildStyles() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
      + '<w:docDefaults><w:rPrDefault><w:rPr>'
      + '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>'
      + '<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault>'
      + '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault>'
      + '</w:docDefaults></w:styles>';
  }

  var CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + '</Types>';

  var ROOT_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '</Relationships>';

  var DOC_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    + '</Relationships>';

  function buildDocxBytes(data) {
    return zipStore([
      { name: '[Content_Types].xml', data: CONTENT_TYPES },
      { name: '_rels/.rels', data: ROOT_RELS },
      { name: 'word/_rels/document.xml.rels', data: DOC_RELS },
      { name: 'word/document.xml', data: buildDocument(data) },
      { name: 'word/styles.xml', data: buildStyles() }
    ]);
  }

  root.buildDocxBytes = buildDocxBytes;
  if (typeof module !== 'undefined' && module.exports) module.exports = { buildDocxBytes: buildDocxBytes };
})(typeof window !== 'undefined' ? window : globalThis);
