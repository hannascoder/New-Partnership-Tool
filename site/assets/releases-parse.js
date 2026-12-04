/* Reads UN Video mails for the page "UN Video releases" (rules: config/releases.yaml -> data/releases.json).
   Works in the browser and in node (tests). No AI, nothing leaves the browser.
   Two kinds of text:
   - the daily "UN VIDEO UPDATE" (one video: type, date, contact, title, description, links, technical details)
   - the bi-weekly list "UPCOMING UN VIDEO RELEASES" (title, description, contact, release date; plus "LOOKING AHEAD" without dates)
   Input can be pasted text, an .eml file (decoded here) or the text of a PDF (built from pdf.js items). */
(function (root) {
  "use strict";

  var MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9,
    october: 10, november: 11, december: 12, jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9,
    oct: 10, nov: 11, dec: 12 };
  var MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
    "October", "November", "December"];
  var DE_MONTHS = { januar: 1, februar: 2, "märz": 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9,
    oktober: 10, november: 11, dezember: 12 };

  function rx(p, extra) {            // config patterns come from Python: remove the inline flag (?i)
    var flags = (extra || "");
    if (p.indexOf("(?i)") === 0) { p = p.slice(4); if (flags.indexOf("i") < 0) flags += "i"; }
    return new RegExp(p, flags);
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(y, m, d) {
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return y + "-" + pad(m) + "-" + pad(d);
  }
  function addDays(isoDate, n) {
    var p = isoDate.split("-"); var dt = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
    return dt.getUTCFullYear() + "-" + pad(dt.getUTCMonth() + 1) + "-" + pad(dt.getUTCDate());
  }
  function daysBetween(a, b) {
    var pa = a.split("-"), pb = b.split("-");
    return Math.round((Date.UTC(+pa[0], +pa[1] - 1, +pa[2]) - Date.UTC(+pb[0], +pb[1] - 1, +pb[2])) / 86400000);
  }
  function todayISO() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function niceDate(isoDate) {
    if (!isoDate) return "TBD";
    var p = isoDate.split("-"); return (+p[2]) + " " + MONTH_NAMES[+p[1] - 1] + " " + p[0];
  }

  /* "3 December 2026" | "December 1/2, 2026" | "Dec 1-2, 2026" | "December 2026" (no day -> null) -> first day */
  function parseDate(s) {
    s = String(s || "").replace(/\s+/g, " ").trim();
    var m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\.?,?\s+(\d{4})/);
    if (m && MONTHS[m[2].toLowerCase()]) return iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
    m = s.match(/([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*[\/–—-]\s*\d{1,2})?,?\s+(\d{4})/);
    if (m && MONTHS[m[1].toLowerCase()]) return iso(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
    m = s.match(/(\d{1,2})\.\s*([A-Za-zä]+)\s+(\d{4})/);   // German mail header (only a fallback)
    if (m && DE_MONTHS[m[2].toLowerCase()]) return iso(+m[3], DE_MONTHS[m[2].toLowerCase()], +m[1]);
    return null;
  }

  /* ---------- text helpers ---------- */
  function norm(s) { return String(s || "").replace(/[ ​]/g, " ").replace(/[ \t]+/g, " ").trim(); }
  function lines(text) {
    return String(text || "").replace(/\r/g, "").split("\n").map(norm).filter(function (l) { return l; });
  }
  function unspace(s) {   // letter-spaced capitals of a printed mail: "N E W S" -> "NEWS"
    return s.replace(/(^|\s)((?:[A-Z] ){2,}[A-Z])(?=\s|$)/g, function (_, a, b) { return a + b.replace(/ /g, ""); });
  }
  function stripMarkdown(s) {
    return s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*([^*]*)\*\*/g, "$1").replace(/^#+\s*/, "");
  }
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60); }

  /* A printed PDF repeats the title (3x) and its last line: "A B C A B C A B C" -> "A B C" (only 2+ word blocks) */
  function dedupeRepeat(s) {
    var w = norm(s).split(" "), changed = true;
    while (changed) {
      changed = false;
      for (var k = Math.floor(w.length / 2); k >= 2; k--) {
        var a = w.slice(w.length - k).join(" "), b = w.slice(w.length - 2 * k, w.length - k).join(" ");
        if (a === b) { w = w.slice(0, w.length - k); changed = true; break; }
      }
    }
    return w.join(" ");
  }
  function sameText(a, b) { return norm(a).toLowerCase().replace(/[^a-z0-9]/g, "") === norm(b).toLowerCase().replace(/[^a-z0-9]/g, ""); }

  /* ---------- .eml decoding ---------- */
  function utf8(bin) {
    try { return decodeURIComponent(escape(bin)); } catch (e) { return bin; }
  }
  function decodeQP(s) {
    return s.replace(/=\r?\n/g, "").replace(/=([0-9A-Fa-f]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); });
  }
  function decodeBase64(s) {
    try { return typeof atob === "function" ? atob(s.replace(/\s+/g, "")) : Buffer.from(s, "base64").toString("binary"); }
    catch (e) { return ""; }
  }
  function splitHeaders(part) {
    var i = part.search(/\r?\n\r?\n/);
    var head = i < 0 ? part : part.slice(0, i), body = i < 0 ? "" : part.slice(i).replace(/^\r?\n\r?\n/, "");
    head = head.replace(/\r?\n[ \t]+/g, " ");
    var h = {};
    head.split(/\r?\n/).forEach(function (l) { var m = l.match(/^([A-Za-z0-9-]+):\s*(.*)$/); if (m) h[m[1].toLowerCase()] = m[2]; });
    return { h: h, body: body };
  }
  function decodeWords(s) {   // =?utf-8?q?...?= in headers
    return String(s || "").replace(/=\?([^?]+)\?([QqBb])\?([^?]*)\?=/g, function (_, cs, enc, t) {
      var raw = enc.toLowerCase() === "q" ? decodeQP(t.replace(/_/g, " ")) : decodeBase64(t);
      return utf8(raw);
    }).replace(/\?=\s*=\?[^?]+\?[QqBb]\?/g, "");
  }
  function collectParts(raw, out) {
    var p = splitHeaders(raw), ct = p.h["content-type"] || "text/plain", cte = (p.h["content-transfer-encoding"] || "").toLowerCase();
    var b = ct.match(/boundary="?([^";\s]+)"?/i);
    if (/^multipart\//i.test(ct) && b) {
      p.body.split("--" + b[1]).forEach(function (seg, i) {
        if (i === 0 || /^--/.test(seg)) return;
        collectParts(seg.replace(/^\r?\n/, ""), out);
      });
      return;
    }
    var body = p.body;
    if (cte === "quoted-printable") body = decodeQP(body); else if (cte === "base64") body = decodeBase64(body);
    var cs = (ct.match(/charset="?([^";\s]+)/i) || [])[1] || "utf-8";
    body = /utf-?8/i.test(cs) ? utf8(body) : body;
    out.push({ type: ct.split(";")[0].trim().toLowerCase(), body: body });
  }
  function htmlToText(html) {
    var links = [];
    var s = String(html || "")
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
      .replace(/<a\b[^>]*href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, function (_, href, inner) {
        var t = inner.replace(/<[^>]+>/g, "").trim();
        if (t) links.push({ text: norm(t), href: href });
        return "\n" + inner + "\n";
      })
      .replace(/<(br|\/p|\/div|\/h\d|\/li|\/tr|\/table)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); });
    return { text: s.split("\n").map(norm).filter(Boolean).join("\n"), links: links };
  }
  /* raw .eml text (bytes as a binary string) -> { subject, text, links } */
  function readEml(raw) {
    var top = splitHeaders(raw), subject = decodeWords(top.h["subject"] || "");
    var parts = []; collectParts(raw, parts);
    var plain = parts.filter(function (p) { return p.type === "text/plain" && norm(p.body); })[0];
    var html = parts.filter(function (p) { return p.type === "text/html"; })[0];
    var h = html ? htmlToText(html.body) : { text: "", links: [] };
    // the HTML part keeps the links; the plain part (if it exists) keeps the order of lines best
    return { subject: subject, text: (h.text && html && (!plain || h.text.length >= plain.body.length * 0.5)) ? h.text : (plain ? plain.body : h.text), links: h.links };
  }

  /* ---------- PDF text (pdf.js text items of one page -> lines) ---------- */
  function itemsToText(items) {
    // bold text in printed mails is drawn 2-4 times at nearly the same place: keep one
    var out = [], cur = "", lastY = null, seen = [];
    items.forEach(function (it) {
      if (typeof it.str !== "string") return;
      var x = it.transform ? it.transform[4] : null, y = it.transform ? Math.round(it.transform[5]) : null;
      if (it.str.trim() && x !== null) {
        for (var q = 0; q < seen.length; q++) {
          if (seen[q].s === it.str && Math.abs(seen[q].x - x) <= 2.5 && Math.abs(seen[q].y - y) <= 2) return;
        }
        seen.push({ s: it.str, x: x, y: y });
        if (seen.length > 400) seen.shift();
      }
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 3 && cur) { out.push(cur); cur = ""; }
      cur += (cur && it.str && !/\s$/.test(cur) && !/^\s/.test(it.str) ? " " : "") + it.str;
      if (it.hasEOL) { out.push(cur); cur = ""; }
      if (y !== null) lastY = y;
    });
    if (cur) out.push(cur);
    return out.map(norm).filter(Boolean).join("\n").replace(/([A-Za-z])[?>](?=[a-z])/g, "$1ff");   // the ligature "ff" comes out as ? or >
  }

  /* ---------- kinds ---------- */
  function detectKind(text, cfg) {
    if (new RegExp(cfg.list_heading, "i").test(text)) return "list";
    if (new RegExp(cfg.daily_heading, "i").test(text)) return "daily";
    return null;
  }
  function isNoise(line, cfg) {
    return (cfg.noise_lines || []).some(function (p) { return rx(p).test(line); });
  }
  function typeGuess(title, cfg) {
    var g = cfg.type_guess || [];
    for (var i = 0; i < g.length; i++) if (rx(g[i].pattern).test(title)) return g[i].type;
    return "";
  }
  function emailIn(s) { var m = String(s || "").match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/); return m ? m[0].toLowerCase() : ""; }

  function findSubject(str) {
    var ls = lines(str), found = "";
    ls.forEach(function (l) {
      var m = unspace(l).match(/UN Video\s+[^\w|]*?\s*([A-Z][A-Z ]{2,20}?)\s*\|\s*(.+)$/);
      if (m) found = "UN Video " + m[1] + " | " + m[2];
    });
    return found;
  }

  /* ---------- the daily mail ---------- */
  function parseDaily(text, cfg, ctx) {
    ctx = ctx || {};
    var all = lines(text).map(stripMarkdown).map(unspace);
    var subject = ctx.subject || "";
    if (!subject) {   // printed PDF: "Betreff: UN Video <flag> NEWS | Title" (the flag emoji is lost)
      for (var s = 0; s < all.length; s++) {
        var ms = all[s].match(/UN Video\s+[^\w|]*?\s*([A-Z][A-Z ]{2,20}?)\s*\|\s*(.+)$/);
        if (ms) { subject = "UN Video " + ms[1] + " | " + ms[2]; break; }
      }
    }
    var subj = subject.match(/UN Video\s+[^\w|]*?\s*([A-Z][A-Z ]{2,20}?)\s*\|\s*(.+)$/);
    var subjType = subj ? subj[1].trim() : "", subjTitle = subj ? norm(subj[2]) : "";

    var head = new RegExp(cfg.daily_heading, "i"), start = -1;
    for (var i = 0; i < all.length; i++) if (head.test(all[i])) { start = i; break; }
    if (start < 0) return null;
    var L = [];
    for (i = start + 1; i < all.length; i++) {
      if ((cfg.footer_markers || []).some(function (m) { return all[i].indexOf(m) >= 0; }) && !/^TECHNICAL/i.test(all[i])) {
        // the footer ends the mail, but the line "*Translations ..." can also sit inside the technical block: stop either way
        break;
      }
      if (head.test(all[i])) break;      // next mail in the same text
      if (!isNoise(all[i], cfg) || /^Download the video$/i.test(all[i])) L.push(all[i]);
    }
    // meta: type, date, contact (the PDF puts them on one line, an HTML mail on several)
    var metaIdx = -1, flat = "";
    for (i = 0; i < Math.min(L.length, 6); i++) {
      flat += " " + L[i];
      if (/Contact:/i.test(L[i])) { metaIdx = i; break; }
    }
    if (metaIdx < 0) { for (i = 0; i < Math.min(L.length, 6); i++) if (parseDate(L[i])) { metaIdx = i; break; } flat = L.slice(0, metaIdx + 1).join(" "); }
    if (metaIdx < 0) return null;
    var date = parseDate(flat);
    var mt = flat.match(/([A-Z]{3,}(?: [A-Z]{3,})?)\s+\d{1,2}\s+[A-Za-z]+\s+\d{4}/);
    var type = subjType || (mt ? mt[1] : "");
    var contact = emailIn(flat);

    var dl = -1;
    for (i = metaIdx + 1; i < L.length; i++) if (/^Download the video/i.test(L[i])) { dl = i; break; }
    var tech = -1;
    for (i = metaIdx + 1; i < L.length; i++) if (/^TECHNICAL ?DETAILS/i.test(L[i])) { tech = i; break; }
    var pub = -1;
    for (i = metaIdx + 1; i < L.length; i++) if (/^PUBLICATION ?LINKS?/i.test(L[i])) { pub = i; break; }
    var blockEnd = dl >= 0 ? dl : (pub >= 0 ? pub : (tech >= 0 ? tech : L.length));
    var block = L.slice(metaIdx + 1, blockEnd).filter(function (l) { return !/^Download the video/i.test(l); });

    // title and description
    var title = "", desc = "", ti = 0;
    if (subjTitle) {
      var acc = "", found = false;
      for (ti = 0; ti < block.length; ti++) {
        acc += (acc ? " " : "") + block[ti];
        if (sameText(dedupeRepeat(acc), subjTitle)) { ti++; found = true; break; }
      }
      if (!found) ti = 0;   // no line group fits the subject: nothing is cut off (was an endless loop)
      title = subjTitle;
      desc = block.slice(ti).join(" ");
    } else if (block.length) {
      title = block[0]; ti = 1;
      if (dedupeRepeat(block[0]) !== block[0]) title = dedupeRepeat(block[0]);
      else while (ti < block.length && dedupeRepeat(block[ti]) !== block[ti]) { title += " " + dedupeRepeat(block[ti]); ti++; }
      desc = block.slice(ti).join(" ");
    }
    title = dedupeRepeat(norm(title)); desc = norm(desc);
    if (!title) return null;

    // publication links
    var labels = cfg.publication_labels || [], links = [];
    if (pub >= 0) {
      var ptxt = L.slice(pub + 1, tech >= 0 ? tech : L.length).join(" ");
      labels.forEach(function (lb) {
        if (ptxt.indexOf(lb) >= 0) {
          var hit = (ctx.links || []).filter(function (k) { return k.text.toLowerCase() === lb.toLowerCase(); })[0];
          links.push({ label: lb, url: hit ? hit.href : "" });
        }
      });
    }
    // technical details
    var versions = [], subtitles = [], formats = [], lengths = [];
    if (tech >= 0) {
      var ttxt = L.slice(tech + 1).join(" ");
      var arrays = ttxt.match(/\[[^\]]*\]/g) || [];
      function quoted(a) { var r = [], m, re = /"([^"]*)"/g; while ((m = re.exec(a))) r.push(norm(m[1])); return r; }
      if (arrays[0]) versions = quoted(arrays[0]);
      if (arrays[1]) {
        quoted(arrays[1]).forEach(function (q) {
          q.split(",").forEach(function (x) {
            x = norm(x.replace(/\(SRT file\)/i, ""));
            if (x && !/^none$/i.test(x) && subtitles.indexOf(x) < 0) subtitles.push(x);
          });
        });
      }
      var after = ttxt.slice(ttxt.lastIndexOf("]") + 1);
      var f, fr = /\b(square|horizontal|vertical)\b/gi;
      while ((f = fr.exec(after))) { var fv = f[1][0].toUpperCase() + f[1].slice(1).toLowerCase(); if (formats.indexOf(fv) < 0) formats.push(fv); }
      var lm, lr = /\b(\d{1,2}):(\d{2})\b/g;
      while ((lm = lr.exec(after))) { var lv = (+lm[1]) + ":" + lm[2]; if (lengths.indexOf(lv) < 0) lengths.push(lv); }
    }
    return {
      id: "d-" + slug(title), source: "daily", title: title, description: desc, type: type, date: date,
      contact: { name: "", email: contact }, links: links, versions: versions, subtitles: subtitles,
      formats: formats, lengths: lengths
    };
  }

  /* ---------- the bi-weekly list ---------- */
  function parseList(text, cfg) {
    var all = lines(text).map(stripMarkdown);
    var start = -1, i;
    var lh = new RegExp(cfg.list_heading, "i"), ah = new RegExp("^" + cfg.looking_ahead_heading, "i");
    for (i = 0; i < all.length; i++) if (lh.test(all[i])) { start = i + 1; break; }
    if (start < 0) return [];
    if (all[start] && /^[A-Z][a-z]+ \d{4}\s*[–—-]/.test(all[start])) start++;   // "December 2026 – A selection of ..."
    var items = [], buf = [], i2, listBatchDate = null;
    var end = all.length;
    for (i = start; i < all.length; i++) if (ah.test(all[i])) { end = i; break; }
    for (i = start; i < end; i++) {
      var l = all[i];
      if (/^Release date:/i.test(l)) {
        var rd = l.replace(/^Release date:\s*/i, "");
        var contactLine = "", rest = [];
        buf.forEach(function (b) { if (/^Contact:/i.test(b)) contactLine = b.replace(/^Contact:\s*/i, ""); else rest.push(b); });
        if (rest.length) {
          var title = rest[0], label = "", from = 1;
          if (rest.length > 2 && rest[1].split(" ").length <= (cfg.list_label_max_words || 4) && !/[.!?]$/.test(rest[1])) { label = rest[1]; from = 2; }
          var name = norm(contactLine.replace(/\(.*$/, "")), email = emailIn(contactLine);
          items.push({
            id: "l-" + slug(title) + "-" + (parseDate(rd) || "tbd"), source: "list", title: title,
            description: norm(rest.slice(from).join(" ")), type: typeGuess(title, cfg), typeLabel: label,
            date: /tbd|tba|to be/i.test(rd) ? null : parseDate(rd), contact: { name: name, email: email },
            links: [], versions: [], subtitles: [], formats: [], lengths: []
          });
        }
        buf = [];
      } else buf.push(l);
    }
    // LOOKING AHEAD: bullets without date, under a group line
    if (end < all.length) {
      var group = "", cur = null;
      for (i2 = end + 1; i2 < all.length; i2++) {
        var b = all[i2];
        if (/^(Release date:|Contact:)/i.test(b)) continue;
        var bm = b.match(/^[*•\-–]\s+(.*)$/);
        if (bm) {
          var ci = bm[1].indexOf(":");
          var t = ci > 0 ? bm[1].slice(0, ci) : bm[1], d = ci > 0 ? bm[1].slice(ci + 1) : "";
          cur = { id: "l-" + slug(t) + "-tbd", source: "list", title: norm(t), description: norm(d), type: typeGuess(t, cfg),
            typeLabel: "", date: null, occasion: group, contact: { name: "", email: "" }, links: [], versions: [],
            subtitles: [], formats: [], lengths: [] };
          items.push(cur);
        } else if (!cur) {
          group = b.replace(/\s*[–—-]\s*Upcoming Productions\s*$/i, "");
        } else cur.description = norm(cur.description + " " + b);
      }
    }
    return items;
  }

  /* text (+ optional subject / links from .eml) -> { kind, items } */
  function parseText(text, cfg, ctx) {
    var kind = detectKind(text, cfg);
    if (kind === "list") return { kind: kind, items: parseList(text, cfg) };
    if (kind === "daily") {
      // one text can hold several daily mails: cut at every heading; the subject line of a printed mail
      // ("Betreff: UN Video NEWS | Title") sits just before its heading
      var items = [], chunks = String(text).split(new RegExp("(?=" + cfg.daily_heading + ")", "i")), prev = "";
      chunks.forEach(function (c) {
        var isMail = new RegExp("^" + cfg.daily_heading, "i").test(c);
        if (isMail) {
          var subj = (ctx || {}).subject || findSubject(prev);
          var it = parseDaily(c, cfg, { subject: subj, links: (ctx || {}).links });
          if (it) items.push(it);
        }
        prev = c;
      });
      return { kind: kind, items: items };
    }
    return { kind: null, items: [] };
  }

  /* ---------- status and merge ---------- */
  function status(item, today) { return item.date && item.date <= (today || todayISO()) ? "released" : "coming"; }

  function tokens(item, mc) {
    var stop = {}; (mc.stopwords || []).forEach(function (w) { stop[w] = 1; });
    function toks(s) {
      var out = {}; String(s || "").toLowerCase().replace(/[^a-zà-ɏ ]+/g, " ").split(" ").forEach(function (w) {
        if (w.length >= (mc.min_word_length || 4) && !stop[w]) out[w.replace(/(ies|es|s)$/, "")] = 1;
      });
      return out;
    }
    return { title: toks(item.title), all: toks(item.title + " " + item.description) };
  }
  function matchScore(a, b, mc, idf) {
    var ta = tokens(a, mc), tb = tokens(b, mc), common = 0, wc = 0, wa = 0, wb = 0, k;
    for (k in ta.title) if (tb.title[k]) common++;
    for (k in ta.all) { wa += idf(k); if (tb.all[k]) wc += idf(k); }
    for (k in tb.all) wb += idf(k);
    var score = Math.min(wa, wb) ? wc / Math.min(wa, wb) : 0;
    return { score: score, titleCommon: common };
  }

  /* Adds new items to the stored ones. A list entry and a daily mail of the same video become ONE item (the daily
     mail wins: its title, date and details are the real ones). New list = the old list's entries without a daily mail
     that are still in the future or undated are replaced (so removed or moved videos disappear). */
  function merge(existing, incoming, cfg, today) {
    var mc = cfg.merge || {}, items = existing.map(function (x) { return JSON.parse(JSON.stringify(x)); });
    var res = { added: 0, updated: 0, merged: 0 };
    today = today || todayISO();
    var newList = incoming.filter(function (i) { return i.source === "list"; });
    if (newList.length) {   // a new list replaces the pending entries of the old one
      items = items.filter(function (x) { return !(x.source === "list" && !x.fromDaily && (!x.date || x.date > today)); });
    }
    // document frequency for rare-word weighting
    var df = {}, n = 0;
    function countDoc(it) { n++; var t = tokens(it, mc).all; for (var k in t) df[k] = (df[k] || 0) + 1; }
    items.forEach(countDoc); incoming.forEach(countDoc);
    function idf(k) { return Math.log(1 + (n + 1) / (1 + (df[k] || 0))); }

    var pool = items.slice();
    incoming.forEach(function (inc) {
      var same = items.filter(function (x) { return x.id === inc.id || (x.source === inc.source && sameText(x.title, inc.title) && x.date === inc.date); })[0];
      if (same) { var keep = same.addedAt; Object.assign(same, inc); same.addedAt = keep; res.updated++; return; }
      // the same list entry again: its video is already a merged card (listTitle remembers the list title)
      var again = inc.source === "list" ? items.filter(function (x) { return x.listTitle && sameText(x.listTitle, inc.title); })[0] : null;
      if (again) { res.updated++; return; }
      // look for the twin from the other source
      var best = null;
      items.forEach(function (x) {
        if (x.source === inc.source && !x.fromDaily && !x.fromList) return;
        var isDaily = inc.source === "daily" ? !x.fromDaily && x.source !== "daily" : !x.fromList && x.source !== "list";
        if (!isDaily) return;
        if (inc.date && x.date && Math.abs(daysBetween(inc.date, x.date)) > (mc.window_days || 7)) return;
        var m = matchScore(inc, x, mc, idf);
        var ok = m.titleCommon >= (mc.title_words || 2) || m.score >= (mc.min_score || 0.34);
        if (!inc.date || !x.date) ok = ok && (m.titleCommon >= (mc.title_words || 2) || m.score >= 0.5);
        if (ok) { var s = m.score + m.titleCommon; if (!best || s > best.s) best = { x: x, s: s }; }
      });
      if (best) {
        var tw = best.x, daily = inc.source === "daily" ? inc : tw, list = inc.source === "daily" ? tw : inc;
        var merged = Object.assign({}, daily);
        merged.listTitle = list.title; merged.listDate = list.date; merged.occasion = list.occasion || daily.occasion || "";
        merged.typeLabel = list.typeLabel || "";
        merged.type = daily.type || list.type;
        merged.contact = { name: list.contact.name || daily.contact.name, email: daily.contact.email || list.contact.email };
        if (!merged.description) merged.description = list.description;
        merged.fromDaily = true; merged.fromList = true; merged.source = "both";
        merged.id = daily.id; merged.addedAt = tw.addedAt || today;
        items[items.indexOf(tw)] = merged; res.merged++;
        // later entries must be able to match other twins: the merged one is done
        return;
      }
      inc = Object.assign({}, inc); inc.addedAt = today;
      if (inc.source === "daily") inc.fromDaily = true; else inc.fromList = true;
      items.push(inc); res.added++;
    });
    res.items = items;
    return res;
  }

  var api = {
    parseDate: parseDate, niceDate: niceDate, addDays: addDays, daysBetween: daysBetween, todayISO: todayISO,
    readEml: readEml, htmlToText: htmlToText, itemsToText: itemsToText, detectKind: detectKind, parseText: parseText,
    parseDaily: parseDaily, parseList: parseList, merge: merge, status: status, dedupeRepeat: dedupeRepeat
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PartnerReleasesParse = api;
})(typeof window !== "undefined" ? window : this);
