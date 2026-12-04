/* Mail drafts for the page "UN Video releases" (step R3, owner 04.12.2026).
   Template: config/releases_mail.yaml (-> data/releases.json key "mail"). One mail per video and partner, English, no
   recipient, yellow gaps. Output: the mail as blocks of runs (for the preview), plain text, HTML and an .eml draft
   (X-Unsent: 1, like the UNIFIL examples) that opens in Outlook as a draft; also a small ZIP writer for "all mails".
   Works in the browser and in node (tests). */
(function (root) {
  "use strict";

  const raw = new Set(["link", "hook", "terms", "angle_gap"]);
  const clean = (s) => String(s == null ? "" : s).replace(/\*\*|==|<<|>>/g, "").replace(/\[/g, "(").replace(/\]/g, ")");

  /* inline markup -> runs: [{t, y: yellow, b: bold, href}] */
  function runs(s) {
    const out = [], re = /\{\{(.+?)\}\}|\*\*(.+?)\*\*|==(.+?)==|\[([^\]]+)\]|<<(.+?)\|(.+?)>>/g;
    let i = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > i) out.push({ t: s.slice(i, m.index) });
      if (m[1] != null) out.push({ t: m[1] });
      else if (m[2] != null) out.push({ t: m[2], b: 1 });
      else if (m[3] != null) out.push({ t: m[3], y: 1 });
      else if (m[4] != null) out.push({ t: "[" + m[4] + "]", y: 1 });
      else out.push({ t: m[5], href: m[6] });
      i = re.lastIndex;
    }
    if (i < s.length) out.push({ t: s.slice(i) });
    return out;
  }
  /* fills {name} from vals; values are made safe unless the name is in `raw` */
  function fill(text, vals) {
    return text.replace(/\{(\w+)\}/g, (all, k) => (k in vals ? (raw.has(k) ? vals[k] : clean(vals[k])) : all));
  }

  /* ctx: { kind: "media"|"ngo", type, title, length, languages: "English; subtitles: French", description, occasion,
            link: {url, labels[]}, topicPhrase, subjectTopic, angle (text or ""), } */
  function compose(T, ctx) {
    const K = T.kinds[ctx.kind] || T.kinds.media;
    const typeWord = T.type_words[ctx.type] || T.type_words.default || "video";
    const link = ctx.link && ctx.link.url ? `<<${ctx.link.url}|${ctx.link.url}>>`
      : (ctx.link && ctx.link.labels && ctx.link.labels.length ? `{{[link – ${ctx.link.labels.join(", ")}]}}` : "{{" + (T.link_gap || "[link]") + "}}");
    const hook = ctx.occasion ? clean(T.hook_occasion ? T.hook_occasion.replace("{occasion}", ctx.occasion) : ctx.occasion + " is coming up. ") : (T.hook_gap || "") + (T.hook_gap ? ". " : "");
    const A = T.angle_templates || {};
    const angle = ctx.angle || A.fallback || "[what this partner covers]";
    const vals = {
      type_word: typeWord, title: ctx.title, length: ctx.length || "[length]", languages: ctx.languages ? ", " + ctx.languages : "",
      description: ctx.description || "[short description of the video]", link: link, hook: hook,
      topic_phrase: ctx.topicPhrase || "[topic]", support: K.support, licence: K.licence, run: typeWord,
      terms: `<<${T.terms_text}|${T.terms_url}>>`, angle: angle, subject_topic: ctx.subjectTopic || ctx.title,
    };
    const body = fill(T.body, vals);
    const subject = fill(T.subject, vals).replace(/\s+/g, " ").trim();
    const blocks = body.trim().split(/\n\s*\n/).map((p) => {
      const lines = p.split("\n").map((l) => l.replace(/\s+$/, "")).filter((l) => l.trim());
      if (lines.every((l) => /^\s*•\s/.test(l))) return { list: lines.map((l) => runs(l.replace(/^\s*•\s/, ""))) };
      return { p: runs(lines.map((l) => l.trim()).join(" ")) };
    });
    return { subject: subject, blocks: blocks };
  }

  /* ---------------------------------------------------------------- outputs */
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function plainRuns(rs) { return rs.map((r) => (r.href && r.href !== r.t ? `${r.t} (${r.href})` : r.t)).join(""); }
  function toPlain(msg) {
    return msg.blocks.map((b) => (b.list ? b.list.map((l) => "• " + plainRuns(l)).join("\n") : plainRuns(b.p))).join("\n\n") + "\n";
  }
  function htmlRuns(rs) {
    return rs.map((r) => {
      let h = esc(r.t);
      if (r.href) h = `<a href="${esc(r.href)}">${h}</a>`;
      if (r.b) h = `<b>${h}</b>`;
      if (r.y) h = `<span style="background:yellow;mso-highlight:yellow">${h}</span>`;
      return h;
    }).join("");
  }
  function toHtml(msg) {
    const p = 'style="margin:0 0 12px 0"';
    const parts = msg.blocks.map((b) => (b.list
      ? `<ul style="margin-top:0;margin-bottom:12px">${b.list.map((l) => `<li style="margin-bottom:4px">${htmlRuns(l)}</li>`).join("")}</ul>`
      : `<p ${p}>${htmlRuns(b.p)}</p>`));
    return `<html><head><meta charset="utf-8"></head><body style="font-family:Aptos,Calibri,Arial,sans-serif;font-size:11pt;color:#000">${parts.join("")}</body></html>`;
  }

  /* ---------------------------------------------------------------- .eml */
  function utf8Bytes(s) {
    if (typeof TextEncoder !== "undefined") return Array.from(new TextEncoder().encode(s));
    return Array.from(Buffer.from(s, "utf8"));
  }
  /* quoted-printable (RFC 2045): lines of at most 76 characters, never splitting an =XX */
  function qp(text) {
    const out = [];
    text.replace(/\r\n/g, "\n").split("\n").forEach((line) => {
      let cur = "";
      utf8Bytes(line).forEach((b, idx, arr) => {
        const lastOfLine = idx === arr.length - 1;
        let tok = (b >= 33 && b <= 126 && b !== 61) || b === 32 || b === 9 ? String.fromCharCode(b) : "=" + b.toString(16).toUpperCase().padStart(2, "0");
        if ((b === 32 || b === 9) && lastOfLine) tok = "=" + b.toString(16).toUpperCase().padStart(2, "0");   // no space at the end of a line
        if (cur.length + tok.length > 75) { out.push(cur + "="); cur = ""; }
        cur += tok;
      });
      out.push(cur);
    });
    return out.join("\r\n");
  }
  function b64(bytes) {
    if (typeof btoa === "function") { let s = ""; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); }
    return Buffer.from(bytes).toString("base64");
  }
  function header(subject) {   // non-ASCII subjects as encoded words, folded
    if (/^[\x20-\x7e]*$/.test(subject)) return subject;
    const words = [];
    let cur = "";
    Array.from(subject).forEach((ch) => { if (utf8Bytes(cur + ch).length > 36) { words.push(cur); cur = ""; } cur += ch; });
    if (cur) words.push(cur);
    return words.map((w) => "=?utf-8?B?" + b64(utf8Bytes(w)) + "?=").join("\r\n ");
  }
  function toEml(msg, boundary) {
    const b = boundary || "===pf" + Math.random().toString(36).slice(2) + Date.now().toString(36) + "==";
    return ["X-Unsent: 1", "Subject: " + header(msg.subject), "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${b}"`, "",
      "--" + b, 'Content-Type: text/plain; charset="utf-8"', "Content-Transfer-Encoding: quoted-printable", "", qp(toPlain(msg)),
      "--" + b, 'Content-Type: text/html; charset="utf-8"', "Content-Transfer-Encoding: quoted-printable", "", qp(toHtml(msg)),
      "--" + b + "--", ""].join("\r\n");
  }

  /* ---------------------------------------------------------------- ZIP (stored, no compression) */
  let CRC = null;
  function crc32(bytes) {
    if (!CRC) { CRC = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const le = (n, len) => { const a = []; for (let i = 0; i < len; i++) a.push((n >>> (8 * i)) & 255); return a; };
  /* files: [{name, text}] -> Uint8Array of a .zip */
  function zip(files, when) {
    const d = when || new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const out = [], central = [];
    let offset = 0;
    files.forEach((f) => {
      const name = utf8Bytes(f.name), data = utf8Bytes(f.text), crc = crc32(data);
      const head = [].concat(le(0x04034b50, 4), le(20, 2), le(0x0800, 2), le(0, 2), le(time, 2), le(date, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(name.length, 2), le(0, 2), name);
      out.push(head, data);
      central.push([].concat(le(0x02014b50, 4), le(20, 2), le(20, 2), le(0x0800, 2), le(0, 2), le(time, 2), le(date, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(name.length, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(offset, 4), name));
      offset += head.length + data.length;
    });
    const cd = [].concat(...central);
    const end = [].concat(le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(cd.length, 4), le(offset, 4), le(0, 2));
    return Uint8Array.from([].concat(...out, cd, end));
  }
  const fileName = (s, max) => String(s).normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, max || 60) || "mail";

  const api = { compose, toPlain, toHtml, toEml, zip, qp, fileName, runs };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PartnerReleasesMail = api;
})(typeof window !== "undefined" ? window : this);
