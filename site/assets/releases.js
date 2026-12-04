/* Page "UN Video releases": add UN Video mails, show them as cards in two frames (Released / Coming soon).
   Reading rules: assets/releases-parse.js + data/releases.json (config/releases.yaml). Videos are kept in this browser only. */
(function () {
  "use strict";
  var P = window.PartnerReleasesParse, KEY = "pf-releases-v1", cfg = null, items = [], today = P.todayISO();
  var $ = function (id) { return document.getElementById(id); };
  var typeOff = {};   // type -> true when switched off

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function load() { try { var v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); return true; } catch (e) { return false; } }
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
    draw();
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
  function row(dl, k, v) {
    if (v == null || v === "" || (v.nodeType == null && Array.isArray(v) && !v.length)) return;
    dl.appendChild(el("dt", "", k)); var dd = el("dd"); if (v.nodeType) dd.appendChild(v); else dd.textContent = Array.isArray(v) ? v.join(", ") : v; dl.appendChild(dd);
  }
  function card(it) {
    var li = el("li", "rel-card"), st = P.status(it, today);
    var top = el("div", "rel-top");
    top.appendChild(el("span", "rel-type", it.type || it.typeLabel || "Video"));
    var d = el("span", "rel-date" + (it.date ? "" : " tbd"), it.date ? P.niceDate(it.date) : "Date: TBD");
    top.appendChild(d);
    if (st === "coming" && it.date) { var n = P.daysBetween(it.date, today); top.appendChild(el("span", "rel-src", "in " + n + " day" + (n === 1 ? "" : "s"))); }
    top.appendChild(el("span", "rel-src", it.source === "both" ? "Daily mail + list" : it.source === "daily" ? "Daily mail" : "List"));
    if (it.occasion) top.appendChild(el("span", "rel-src", it.occasion));
    li.appendChild(top);
    li.appendChild(el("h4", "", it.title));
    if (it.description) li.appendChild(el("p", "rel-desc", it.description));
    var dl = el("dl", "rel-rows");
    row(dl, "Length", (it.lengths || []).join(" and "));
    row(dl, "Format", (it.formats || []).join(" + "));
    row(dl, "Subtitles", it.subtitles || []);
    if (it.links && it.links.length) {
      var span = el("span");
      it.links.forEach(function (l, i) {
        if (i) span.appendChild(document.createTextNode(", "));
        if (l.url && /^https?:/i.test(l.url)) { var a = el("a", "", l.label); a.href = l.url; a.target = "_blank"; a.rel = "noopener"; span.appendChild(a); }
        else span.appendChild(document.createTextNode(l.label));
      });
      row(dl, "Published on", span);
    }
    var c = it.contact || {};
    if (c.email || c.name) {
      var cs = el("span");
      if (c.name) cs.appendChild(document.createTextNode(c.name + (c.email ? " – " : "")));
      if (c.email) { var ma = el("a", "", c.email); ma.href = "mailto:" + c.email; cs.appendChild(ma); }
      row(dl, "Contact", cs);
    }
    if (it.listTitle && it.listTitle !== it.title) row(dl, "Title in the list", it.listTitle + (it.listDate ? " (planned " + P.niceDate(it.listDate) + ")" : ""));
    li.appendChild(dl);
    if (st === "released" && !it.fromDaily) li.appendChild(el("p", "rel-warn", "Only the list was read so far: length, format and links are missing until the daily mail of this video is added."));
    else if (st === "released" && it.fromDaily && !(it.links && it.links.length)) li.appendChild(el("p", "rel-warn", "The mail has no publication link yet."));
    if (st === "coming" && !it.date) li.appendChild(el("p", "rel-warn", "No release date yet (TBD)."));
    var stubs = el("div", "rel-stubs");
    ["Partners (max. 10 media)", "NGOs (max. 10)"].forEach(function (t) {
      var dt = el("details"); dt.appendChild(el("summary", "", t)); dt.appendChild(el("p", "hint", "Recommendations follow in the next step (R2).")); stubs.appendChild(dt);
    });
    li.appendChild(stubs);
    var act = el("div", "rel-actions"), rm = el("button", "btn-quiet", "Remove this video"); rm.type = "button";
    rm.addEventListener("click", function () { items = items.filter(function (x) { return x !== it && x.id !== it.id; }); save(); draw(); });
    act.appendChild(rm); li.appendChild(act);
    return li;
  }
  function fill(ul, list, emptyText) {
    ul.textContent = "";
    if (!list.length) { var li = el("li", "rel-empty", emptyText); ul.appendChild(li); return; }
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
    var rel = [], com = [];
    items.forEach(function (it) { if (!visible(it)) return; (P.status(it, today) === "released" ? rel : com).push(it); });
    rel.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.title < b.title ? -1 : 1; });
    com.sort(function (a, b) { if (!a.date && !b.date) return 0; if (!a.date) return 1; if (!b.date) return -1; return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    fill($("relReleased"), rel, items.length ? "No released video in this date range." : "Nothing yet. Add the daily mails above.");
    fill($("relComing"), com, items.length ? "No upcoming video in this date range." : "Nothing yet. Add the bi-weekly list above: its upcoming videos appear here.");
    $("relN1").textContent = "(" + rel.length + ")"; $("relN2").textContent = "(" + com.length + ")";
    $("relClear").hidden = !items.length;
    drawTypes();
    var def = !$("relTo").value && $("relFrom").value === P.addDays(today, -(cfg.default_days || 14));
    $("relNote").textContent = def ? "Released shows the last " + (cfg.default_days || 14) + " days. Change “From” and “To” to look further back." : "";
  }

  /* First visit only: show the example videos (data/releases-seed.json, see docs/RELEASES_PLAN.md).
     Also when an earlier visit stored an EMPTY list (e.g. after a text that was not recognised); not after "Remove all videos". */
  var SEEDED = "pf-releases-seeded";
  function firstVisit() {
    var skip = false; try { skip = localStorage.getItem(SEEDED) !== null || load().length > 0; } catch (e) { skip = true; }
    if (skip) return Promise.resolve([]);
    return fetch("data/releases-seed.json").then(function (r) { return r.json(); }).then(function (l) { return Array.isArray(l) ? l : []; }, function () { return []; });
  }
  function init(seed) {
    items = load();
    if (!items.length && seed && seed.length) { items = seed; save(); try { localStorage.setItem(SEEDED, "1"); } catch (e) {} }
    $("relFrom").value = P.addDays(today, -(cfg.default_days || 14));
    $("relReset").textContent = "Last " + (cfg.default_days || 14) + " days";
    ["relFrom", "relTo"].forEach(function (id) { $(id).addEventListener("change", draw); });
    $("relReset").addEventListener("click", function () { $("relFrom").value = P.addDays(today, -(cfg.default_days || 14)); $("relTo").value = ""; draw(); });
    $("relClear").addEventListener("click", function () { if (confirm("Remove all videos from this browser?")) { items = []; save(); try { localStorage.setItem(SEEDED, "1"); } catch (e) {} draw(); say(""); } });
    $("relRead").addEventListener("click", function () { readAll($("relFiles").files, $("relText").value); });
    $("relFiles").addEventListener("change", function () { if (this.files.length) readAll(this.files, $("relText").value); });
    var dz = $("relDrop");
    ["dragenter", "dragover"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("over"); }); });
    dz.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files.length) readAll(e.dataTransfer.files, ""); });
    $("relClearText").addEventListener("click", function () { $("relText").value = ""; $("relFiles").value = ""; say(""); });
    draw();
    window.PFR = { items: function () { return items; }, cfg: cfg, add: addParsed, draw: draw };   // for tests and the next steps
  }
  fetch("data/releases.json").then(function (r) { return r.json(); }).then(function (c) { cfg = c; return firstVisit(); }).then(init)
    .catch(function () { say("The reading rules could not be loaded (data/releases.json). Reload the page.", true); });
})();
