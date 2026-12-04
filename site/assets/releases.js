/* Page "UN Video releases": add UN Video mails, show them as cards in two frames (Released / Coming soon).
   Reading rules: assets/releases-parse.js + data/releases.json (config/releases.yaml). Videos are kept in this browser, and in the shared private store when the Worker has it (R4a). */
(function () {
  "use strict";
  var P = window.PartnerReleasesParse, KEY = "pf-releases-v1", cfg = null, items = [], today = P.todayISO();
  var $ = function (id) { return document.getElementById(id); };
  var typeOff = {};   // type -> true when switched off

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function load() { try { var v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function save() { shared.push(); try { localStorage.setItem(KEY, JSON.stringify(items)); return true; } catch (e) { return false; } }
  /* Shared list (R4): the Worker keeps the videos in a private store so all colleagues see the same cards.
     Without the Worker (local test, not set up) everything stays in this browser as before. */
  var shared = {
    on: false, v: 0, seeded: false, timer: 0, busy: false, again: false,
    get: function () {
      return fetch("/api/releases", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !Array.isArray(j.items)) return null; shared.on = true; shared.v = j.v; shared.seeded = !!j.seeded; return j;
      }, function () { return null; });
    },
    push: function () {
      if (!shared.on) return;
      clearTimeout(shared.timer); shared.timer = setTimeout(shared.send, 600);
    },
    send: function () {
      if (shared.busy) { shared.again = true; return; }
      shared.busy = true; shared.again = false;
      var body = JSON.stringify({ v: shared.v, seeded: true, items: items });
      fetch("/api/releases", { method: "PUT", headers: { "content-type": "application/json" }, body: body }).then(function (r) {
        return r.json().then(function (j) { return { status: r.status, j: j }; });
      }).then(function (x) {
        if (x.status === 200) { shared.v = x.j.v; shared.seeded = true; }
        else if (x.status === 409 && x.j.state) {   // someone else saved first: take their list, keep nothing silently
          shared.v = x.j.state.v; items = x.j.state.items; try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
          refresh(); say("A colleague changed the list at the same time. The page now shows the shared list; please add your mail again.", true);
        } else say("The shared list could not be saved (" + (x.j && x.j.error || x.status) + "). It is kept in this browser.", true);
      }, function () { say("The shared list could not be saved (no connection). It is kept in this browser.", true); })
        .then(function () { shared.busy = false; if (shared.again) shared.send(); });
    }
  };
  function say(text, bad) { var m = $("relMsg"); m.textContent = text; m.className = "rel-msg" + (bad ? " bad" : ""); }

  /* ---------- reading ---------- */
  function binaryString(buf) {
    var u = new Uint8Array(buf), out = "", step = 8192;
    for (var i = 0; i < u.length; i += step) out += String.fromCharCode.apply(null, u.subarray(i, i + step));
    return out;
  }
  function loadScript(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { fail(new Error("Could not load " + src)); };
      document.head.appendChild(s);
    });
  }
  function readPdf(buf) {
    var base = "assets/vendor/pdfjs-3.11.174/";
    return (window.pdfjsLib ? Promise.resolve() : loadScript(base + "pdf.min.js")).then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.js";
      return window.pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    }).then(function (doc) {
      var pages = [], chain = Promise.resolve();
      for (var n = 1; n <= doc.numPages; n++) (function (n) {
        chain = chain.then(function () { return doc.getPage(n); }).then(function (pg) { return pg.getTextContent(); })
          .then(function (c) { pages.push(P.itemsToText(c.items)); });
      })(n);
      return chain.then(function () { return { text: pages.join("\n") }; });
    });
  }
  function readFile(file) {
    var name = file.name || "file", ext = (name.split(".").pop() || "").toLowerCase();
    return new Promise(function (ok, fail) {
      var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { fail(r.error); }; r.readAsArrayBuffer(file);
    }).then(function (buf) {
      if (ext === "pdf" || file.type === "application/pdf") return readPdf(buf);
      var bin = binaryString(buf);
      if (ext === "eml" || /^(Received|From|Subject|Date|MIME-Version|X-Unsent|Content-Type|Message-ID):/m.test(bin.slice(0, 2000))) {
        var e = P.readEml(bin); return { text: e.text, subject: e.subject, links: e.links };
      }
      var txt; try { txt = decodeURIComponent(escape(bin)); } catch (e) { txt = bin; }
      if (ext === "html" || ext === "htm") { var h = P.htmlToText(txt); return { text: h.text, links: h.links }; }
      return { text: txt };
    });
  }

  function addParsed(list) {   // list: [{name, text, subject, links}]
    var added = 0, updated = 0, merged = 0, bad = [], seen = 0;
    list.forEach(function (f) {
      var r = P.parseText(f.text || "", cfg, { subject: f.subject, links: f.links });
      if (!r.items.length) { bad.push(f.name); return; }
      var m = P.merge(items, r.items, cfg, today);
      items = m.items; added += m.added; updated += m.updated; merged += m.merged; seen += r.items.length;
    });
    var saved = save();
    refresh();
    var parts = [seen + " video" + (seen === 1 ? "" : "s") + " read: " + added + " new" + (updated ? ", " + updated + " already known (updated)" : "") + (merged ? ", " + merged + " matched with the other kind of mail" : "") + "."];
    if (bad.length) parts.push("Not recognised as a UN Video mail: " + bad.join(", ") + ".");
    if (!saved) parts.push("The browser could not store the videos; they are lost when you close this page.");
    say(parts.join(" "), bad.length > 0 && !seen);
  }
  function readAll(files, pasted) {
    say("Reading …");
    var jobs = Array.prototype.map.call(files || [], function (f) {
      return readFile(f).then(function (r) { r.name = f.name; return r; }, function (e) { return { name: f.name + " (" + e.message + ")", text: "" }; });
    });
    Promise.all(jobs).then(function (list) {
      if (pasted && pasted.trim()) list.push({ name: "pasted text", text: pasted });
      if (!list.length) { say("Nothing to read: drop a file or paste a text first.", true); return; }
      addParsed(list);
      $("relText").value = ""; $("relFiles").value = "";
    });
  }

  /* ---------- partner lists (releases-match.js) ---------- */
  var M = window.PartnerReleasesMatch, ready = false, RES = {}, EXTRA = {}, ALSO = {}, ADDON_MSG = {};
  function recKey(it) { return it.id + "|" + it.title + "|" + (it.subtitles || []).join(","); }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function computeAll(progress) {   // one video after the other, so the page stays usable
    var todo = items.filter(function (it) { return !RES[it.id] || RES[it.id].key !== recKey(it); }), n = 0;
    var chain = Promise.resolve();
    todo.forEach(function (it) {
      chain = chain.then(tick).then(function () {
        var r = M.recommend(it, cfg.recommend); r.key = recKey(it); RES[it.id] = r; n++;
        if (progress) progress("Finding partners for the videos (" + n + " of " + todo.length + ") …");
      });
    });
    return chain.then(function () {
      ALSO = {};   // partner id -> titles of the videos it is suggested for
      items.forEach(function (it) {
        var r = RES[it.id]; if (!r) return;
        r.media.concat(r.ngos).forEach(function (c) { (ALSO[c.o.i] || (ALSO[c.o.i] = [])).push(it); });
      });
    });
  }

  /* ---------- drawing ---------- */
  function fromDate() { return $("relFrom").value || P.addDays(today, -(cfg.default_days || 14)); }
  function toDate() { return $("relTo").value || ""; }
  function visible(it) {
    var t = it.type || it.typeLabel || "";
    if (t && typeOff[t]) return false;
    var f = fromDate(), to = toDate();
    if (!it.date) return true;                                // TBD: always shown
    if (it.date < f) return false;
    if (to && it.date > to) return false;
    return true;
  }
  function linkTo(href, text) { var a = el("a", "", text); a.href = href; a.target = "_blank"; a.rel = "noopener"; return a; }
  var MAIL = window.PartnerReleasesMail;
  function mailFor(it, o) {
    var res = RES[it.id], T = cfg.mail, mi = M.mailInfo(it, res.read, o, T), ng = !!o.ng;
    var links = (it.links || []).filter(function (l) { return l.url; });
    var lens = it.lengths || [], subs = (it.subtitles || []).filter(function (x) { return !/^english$/i.test(x); }), langs = ["English"].concat(subs.length ? ["subtitles: " + subs.join(", ")] : []);
    return MAIL.compose(T, {
      kind: ng ? "ngo" : "media", type: it.type, title: it.title, length: lens[0] || "", languages: langs.join("; "),
      description: it.description, occasion: it.occasion || "",
      link: links.length ? { url: links[0].url } : { labels: [] },
      topicPhrase: mi.topicPhrase, subjectTopic: mi.subjectTopic, angle: mi.angle
    });
  }
  function mailFile(it, o, msg) { return MAIL.fileName(((it.date || "tbd") + "_" + it.title).slice(0, 40) + "_" + o.n, 90) + ".eml"; }
  function saveBlob(name, bytes, type) {
    var url = URL.createObjectURL(new Blob([bytes], { type: type })), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function runsNode(rs) {
    var f = document.createDocumentFragment();
    rs.forEach(function (r) {
      var n = r.href ? linkTo(r.href, r.t) : document.createTextNode(r.t);
      if (r.b) { var b = el("b"); b.appendChild(n); n = b; }
      if (r.y) { var y = el("mark"); y.appendChild(n); n = y; }
      f.appendChild(n);
    });
    return f;
  }
  function openMail(it, o) {
    var dlg = $("relMailDlg"), msg = mailFor(it, o), body = $("relMailBody");
    $("relMailTitle").textContent = "Mail to " + o.n;
    $("relMailSubject").textContent = msg.subject;
    body.textContent = "";
    msg.blocks.forEach(function (b) {
      if (b.list) { var ul = el("ul"); b.list.forEach(function (l) { var li = el("li"); li.appendChild(runsNode(l)); ul.appendChild(li); }); body.appendChild(ul); }
      else { var p = el("p"); p.appendChild(runsNode(b.p)); body.appendChild(p); }
    });
    $("relMailDl").onclick = function () { saveBlob(mailFile(it, o, msg), MAIL.toEml(msg), "message/rfc822"); };
    $("relMailCopy").onclick = function () {
      var html = MAIL.toHtml(msg), plain = MAIL.toPlain(msg), done = function () { $("relMailMsg").textContent = "Copied. Paste it into a new mail."; };
      try {
        if (window.ClipboardItem) navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]).then(done, function () { navigator.clipboard.writeText(plain).then(done); });
        else navigator.clipboard.writeText(plain).then(done);
      } catch (e) { $("relMailMsg").textContent = "Copying is not possible here. Use the download."; }
    };
    $("relMailMsg").textContent = "";
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }
  function partnerRow(o, why, it, note, url) {
    var i = M.info(o), li = el("li", "rel-p");
    var l1 = el("div", "rel-p1"); l1.appendChild(el("b", "", i.name)); l1.appendChild(el("span", "rel-p-c", i.country)); var mb = el("button", "btn-quiet rel-mailbtn", "Mail"); mb.type = "button"; mb.title = "Mail draft for this video and partner";
    mb.addEventListener("click", function () { openMail(it, o); }); l1.appendChild(mb); li.appendChild(l1);
    var texts = (why || []).map(M.whyText).filter(Boolean);
    if (note) texts.push(note);
    if (texts.length) li.appendChild(el("div", "rel-p2", texts.join(" · ")));
    var l3 = el("div", "rel-p3"), parts = [];
    if (i.email) { var a = el("a", "", i.email); a.href = "mailto:" + i.email; parts.push(a); }
    else if (i.contact && /^https?:/i.test(i.contact)) parts.push(linkTo(i.contact, "Contact page"));
    if (i.website && /^https?:|^[\w.-]+\.[a-z]{2,}/i.test(i.website)) parts.push(linkTo(/^https?:/i.test(i.website) ? i.website : "http://" + i.website, "Website"));
    if (url && /^https?:/i.test(url)) parts.push(linkTo(url, "Article"));
    parts.forEach(function (x, k) { if (k) l3.appendChild(document.createTextNode(" · ")); l3.appendChild(x); });
    var also = (ALSO[o.i] || []).filter(function (v) { return v.id !== it.id; });
    if (also.length) l3.appendChild(el("span", "rel-also", (parts.length ? " · " : "") + "Also suggested for: " + also.slice(0, 3).map(function (v) { return v.title.length > 40 ? v.title.slice(0, 38) + "…" : v.title; }).join("; ") + (also.length > 3 ? " (+" + (also.length - 3) + ")" : "")));
    if (l3.childNodes.length) li.appendChild(l3);
    return li;
  }
  function partnerBox(it, kind) {   // kind: "media" | "ngos"
    var res = RES[it.id], d = el("details", "rel-pbox");
    var list = res ? res[kind] : [], extra = kind === "media" ? (EXTRA[it.id] || []) : [];
    var s = el("summary", "", (kind === "media" ? "Media" : "NGOs") + (res ? " (" + (list.length + extra.length) + ")" : ""));
    d.appendChild(s);
    if (!res) { d.appendChild(el("p", "hint", "The partner lists are not available (the data could not be loaded).")); return d; }
    var ul = el("ul", "rel-plist");
    list.forEach(function (c) { ul.appendChild(partnerRow(c.o, c.why, it)); });
    extra.forEach(function (x) { ul.appendChild(partnerRow(x.o, [["recent", x.note]], it, "", x.url)); });
    if (!list.length && !extra.length) ul.appendChild(el("li", "rel-empty", "No " + (kind === "media" ? "outlet" : "NGO") + " fits this video well enough."));
    d.appendChild(ul);
    if (kind === "media") {
      var box = el("div", "rel-addon"), b = el("button", "btn-quiet", "Also: outlets reporting on it right now (live)"); b.type = "button";
      var msg = el("span", "hint", ADDON_MSG[it.id] || "");
      b.addEventListener("click", function () {
        b.disabled = true; msg.textContent = " Asking the open news database GDELT … (a few seconds)";
        M.addon(it, res, cfg.recommend).then(function (r) {
          EXTRA[it.id] = r.list; ADDON_MSG[it.id] = r.list.length ? "" : " Nothing new found: no other outlet of the lists wrote about it in the last 7 days.";
          d.dataset.open = "1"; draw();
        }, function (e) { msg.textContent = " " + e.message; b.disabled = false; });
      });
      box.appendChild(b); box.appendChild(msg); box.appendChild(el("p", "hint", "Sends only search words (country and topic words) to gdeltproject.org from your browser, not the text of the video."));
      d.appendChild(box);
    }
    return d;
  }
  function exportBox(it) {
    var res = RES[it.id], d = el("details", "rel-exp"); d.appendChild(el("summary", "", "Export"));
    var row = el("div", "rel-exp-row");
    [["pdf", "PDF"], ["xlsx", "Excel"], ["docx", "Word"]].forEach(function (f) {
      var b = el("button", "btn-quiet", f[1]); b.type = "button";
      b.addEventListener("click", function () {
        var what = { media: $("relShowMedia").checked, ngos: $("relShowNgo").checked };
        if (!what.media && !what.ngos) { say("Tick Media or NGOs to export.", true); return; }
        var old = b.textContent; b.textContent = "…"; b.disabled = true;
        window.PartnerExport.download(f[0], M.exportList(it, res, what, EXTRA[it.id]), { orientation: $("relPortrait").checked ? "portrait" : "landscape" })
          .catch(function (e) { say("The file could not be made (" + (e && e.message || "unknown error") + ").", true); })
          .then(function () { b.textContent = old; b.disabled = false; });
      });
      row.appendChild(b);
    });
    var zb = el("button", "btn-quiet", "Mails (.zip)"); zb.type = "button"; zb.title = "One mail draft (.eml) per partner of the ticked lists";
    zb.addEventListener("click", function () {
      var what = { media: $("relShowMedia").checked, ngos: $("relShowNgo").checked }, files = [], seen = {};
      if (!what.media && !what.ngos) { say("Tick Media or NGOs to export.", true); return; }
      var add = function (c) {
        var nm = mailFile(it, c.o), k = nm, n = 2; while (seen[k]) k = nm.replace(/\.eml$/, "_" + (n++) + ".eml");
        seen[k] = 1; files.push({ name: k, text: MAIL.toEml(mailFor(it, c.o)) });
      };
      if (what.media) res.media.forEach(add);
      if (what.ngos) res.ngos.forEach(add);
      if (!files.length) { say("No partners to make mails for.", true); return; }
      saveBlob(MAIL.fileName(it.title, 40) + "_mails.zip", MAIL.zip(files), "application/zip");
    });
    row.appendChild(zb);
    d.appendChild(row);
    return d;
  }
  function card(it) {
    var li = el("li", "rel-card"), st = P.status(it, today);
    li.dataset.vid = it.id;
    var top = el("div", "rel-top");
    top.appendChild(el("span", "rel-type", it.type || it.typeLabel || "Video"));
    top.appendChild(el("span", "rel-date" + (it.date ? "" : " tbd"), it.date ? P.niceDate(it.date) : "Date: TBD"));
    if (st === "coming" && it.date) { var n = P.daysBetween(it.date, today); top.appendChild(el("span", "rel-src", "in " + n + " day" + (n === 1 ? "" : "s"))); }
    top.appendChild(el("span", "rel-src", it.source === "both" ? "Mail + list" : it.source === "daily" ? "Mail" : "List"));
    if (it.occasion) top.appendChild(el("span", "rel-src", it.occasion));
    var rm = el("button", "rel-x", "×"); rm.type = "button"; rm.title = "Remove this video"; rm.setAttribute("aria-label", "Remove this video");
    rm.addEventListener("click", function () { items = items.filter(function (x) { return x !== it && x.id !== it.id; }); delete RES[it.id]; save(); draw(); });
    top.appendChild(rm);
    li.appendChild(top);
    li.appendChild(el("h4", "", it.title));
    if (it.description) {
      var ds = el("p", "rel-desc", it.description); ds.title = "Click to read all";
      ds.addEventListener("click", function () { ds.classList.toggle("open"); });
      li.appendChild(ds);
    }
    var facts = [(it.lengths || []).join(" + "), (it.formats || []).join(" + "), (it.subtitles || []).length ? "Subtitles: " + it.subtitles.join(", ") : ""].filter(Boolean);
    var meta = el("p", "rel-meta"); if (facts.length) meta.appendChild(document.createTextNode(facts.join(" · ")));
    (it.links || []).forEach(function (l, k) {
      meta.appendChild(document.createTextNode((facts.length || k ? " · " : "")));
      if (l.url && /^https?:/i.test(l.url)) meta.appendChild(linkTo(l.url, l.label)); else meta.appendChild(document.createTextNode(l.label));
    });
    if (meta.childNodes.length) li.appendChild(meta);
    if (it.listTitle && it.listTitle !== it.title) li.appendChild(el("p", "rel-meta", "Title in the list: " + it.listTitle + (it.listDate ? " (planned " + P.niceDate(it.listDate) + ")" : "")));
    if (st === "released" && !it.fromDaily) li.appendChild(el("p", "rel-warn", "Only the list was read: length, format and links are missing until the daily mail is added."));
    else if (st === "released" && it.fromDaily && !(it.links && it.links.length)) li.appendChild(el("p", "rel-warn", "The mail has no publication link yet."));
    var res = RES[it.id];
    if (res) { var rt = M.readText(res.read); li.appendChild(el("p", "rel-meta rel-read", rt ? "Partners chosen for: " + rt : "No country or topic found in the text: no partners suggested.")); }
    var boxes = el("div", "rel-pboxes");
    if ($("relShowMedia").checked) boxes.appendChild(partnerBox(it, "media"));
    if ($("relShowNgo").checked) boxes.appendChild(partnerBox(it, "ngos"));
    if (res && boxes.childNodes.length) boxes.appendChild(exportBox(it));
    if (boxes.childNodes.length) li.appendChild(boxes);
    return li;
  }
  function fill(ul, list, emptyText) {
    ul.textContent = "";
    if (!list.length) { ul.appendChild(el("li", "rel-empty", emptyText)); return; }
    list.forEach(function (it) { ul.appendChild(card(it)); });
  }
  function drawTypes() {
    var box = $("relTypes"), types = {};
    items.forEach(function (i) { var t = i.type || i.typeLabel; if (t) types[t] = 1; });
    box.textContent = "";
    Object.keys(types).sort().forEach(function (t) {
      var b = el("button", "chip", t); b.type = "button"; b.setAttribute("aria-pressed", typeOff[t] ? "false" : "true");
      b.addEventListener("click", function () { typeOff[t] = !typeOff[t]; draw(); });
      box.appendChild(b);
    });
  }
  function draw() {
    var rel = [], com = [], openIds = {};
    Array.prototype.forEach.call(document.querySelectorAll(".rel-card"), function (c) {   // keep opened lists open
      Array.prototype.forEach.call(c.querySelectorAll("details.rel-pbox"), function (d, k) { if (d.open) openIds[c.dataset.vid + "|" + k] = 1; });
    });
    items.forEach(function (it) { if (!visible(it)) return; (P.status(it, today) === "released" ? rel : com).push(it); });
    rel.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.title < b.title ? -1 : 1; });
    com.sort(function (a, b) { if (!a.date && !b.date) return 0; if (!a.date) return 1; if (!b.date) return -1; return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    fill($("relReleased"), rel, items.length ? "No released video in this date range." : "Nothing yet. Add the daily mails above.");
    fill($("relComing"), com, items.length ? "No upcoming video in this date range." : "Nothing yet. Add the bi-weekly list above: its upcoming videos appear here.");
    Array.prototype.forEach.call(document.querySelectorAll(".rel-card"), function (c) {
      Array.prototype.forEach.call(c.querySelectorAll("details.rel-pbox"), function (d, k) { if (openIds[c.dataset.vid + "|" + k] || (d.dataset.open === "1")) d.open = true; });
    });
    $("relN1").textContent = "(" + rel.length + ")"; $("relN2").textContent = "(" + com.length + ")";
    $("relClear").hidden = !items.length;
    drawTypes();
    var def = !$("relTo").value && $("relFrom").value === P.addDays(today, -(cfg.default_days || 14));
    $("relNote").textContent = def ? "Released shows the last " + (cfg.default_days || 14) + " days. Change “From” and “To” to look further back." : "";
  }
  /* after new videos were added: find their partners, then draw */
  function refresh() {
    draw();
    if (!ready) return Promise.resolve();
    return computeAll(function (t) { $("relNote").textContent = t; }).then(draw);
  }

  /* First visit only: show the example videos (data/releases-seed.json, see docs/RELEASES_PLAN.md).
     Also when an earlier visit stored an EMPTY list (e.g. after a text that was not recognised); not after "Remove all videos". */
  var SEEDED = "pf-releases-seeded";
  function firstVisit() {
    return shared.get().then(function (st) {
      if (st) {   // shared list available: it is the truth; the example videos only when nobody ever used the page
        if (st.items.length) return { shared: st.items };
        if (st.seeded) return { shared: [] };
        try { if (load().length) return {}; } catch (e) {}   // videos kept in this browser before: they become the shared list
        return fetch("data/releases-seed.json").then(function (r) { return r.json(); }).then(function (l) { return { seed: Array.isArray(l) ? l : [] }; }, function () { return { seed: [] }; });
      }
      var skip = false; try { skip = localStorage.getItem(SEEDED) !== null || load().length > 0; } catch (e) { skip = true; }
      if (skip) return {};
      return fetch("data/releases-seed.json").then(function (r) { return r.json(); }).then(function (l) { return { seed: Array.isArray(l) ? l : [] }; }, function () { return {}; });
    });
  }
  /* Mail inbox (R4b): mails forwarded by the script in the mail box wait in the private store; read them here with the same rules. */
  function readInbox() {
    if (!shared.on) return;
    fetch("/api/releases/inbox", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.mails || !j.mails.length) return;
      var list = [], keys = [];
      j.mails.forEach(function (m) {
        try { var e = P.readEml(m.raw); list.push({ name: "forwarded mail", text: e.text, subject: e.subject, links: e.links }); keys.push(m.key); } catch (e) {}
      });
      if (list.length) addParsed(list);
      if (keys.length) fetch("/api/releases/inbox/clear", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ keys: keys }) });
    }, function () {});
  }
  function init(start) {
    start = start || {};
    items = start.shared ? start.shared : load();
    if (start.shared) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} }
    else if (!items.length && start.seed && start.seed.length) { items = start.seed; save(); try { localStorage.setItem(SEEDED, "1"); } catch (e) {} }
    else if (shared.on && items.length) save();   // first fill of the shared list
    $("relFrom").value = P.addDays(today, -(cfg.default_days || 14));
    $("relReset").textContent = "Last " + (cfg.default_days || 14) + " days";
    ["relFrom", "relTo"].forEach(function (id) { $(id).addEventListener("change", draw); });
    $("relReset").addEventListener("click", function () { $("relFrom").value = P.addDays(today, -(cfg.default_days || 14)); $("relTo").value = ""; draw(); });
    $("relClear").addEventListener("click", function () { if (confirm(shared.on ? "Remove all videos for everyone who uses this page?" : "Remove all videos from this browser?")) { items = []; save(); try { localStorage.setItem(SEEDED, "1"); } catch (e) {} draw(); say(""); } });
    $("relRead").addEventListener("click", function () { readAll($("relFiles").files, $("relText").value); });
    $("relFiles").addEventListener("change", function () { if (this.files.length) readAll(this.files, $("relText").value); });
    var dz = $("relDrop");
    ["dragenter", "dragover"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("over"); }); });
    dz.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files.length) readAll(e.dataTransfer.files, ""); });
    $("relClearText").addEventListener("click", function () { $("relText").value = ""; $("relFiles").value = ""; say(""); });
    ["relShowMedia", "relShowNgo"].forEach(function (id) { $(id).addEventListener("change", draw); });
    // the yellow partner pages are shown while the partner lists load; then the frames appear
    var lt = $("relLoaderText");
    M.load(function (t) { lt.textContent = t; }).then(function () {
      ready = true;
      return computeAll(function (t) { lt.textContent = t; });
    }).catch(function (e) { ready = false; $("relNote").textContent = "The partner lists could not be loaded (" + e.message + "). The videos are shown without partner suggestions. Reload the page to try again."; })
      .then(function () { $("relLoader").remove(); $("relFrames").hidden = false; draw(); readInbox(); });
    window.PFR = { items: function () { return items; }, cfg: cfg, add: addParsed, draw: draw };   // for tests and the next steps
  }
  fetch("data/releases.json").then(function (r) { return r.json(); }).then(function (c) { cfg = c; return firstVisit(); }).then(init)
    .catch(function () { say("The reading rules could not be loaded (data/releases.json). Reload the page.", true); });
})();
