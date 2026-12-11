/* Page "Monthly outreach list" (owner, 11.12.2026). The list itself is a frozen snapshot made by pipeline/outreach/build.py
   (data/outreach/<YYYY-MM>.json: 60 partners + 20 reserve). This page only shows it, lets the colleague say Yes / No / Contacted and exports the file for Salesforce.
   - "No" = never proposed again: the partner moves to "Removed" and the next reserve of the same kind moves up (calculated, nothing else is stored).
   - Yes / No / Contacted are shared through the Worker (/api/outreach, assets/outreach-marks.js) when the private store is switched on; until then they are kept in this browser.
   - The assignment to colleagues is done in Salesforce (owner, 11.12.2026): no names here. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const O = () => window.PF_OUTREACH;
  const KINDS = [["media", "Media", "index.html", "Media"], ["ngo", "Organisations & NGOs", "ngos.html", "Organisation & NGO"], ["other", "Other partners", "other.html", "Other partner"]];
  const BUCKET = {
    lead: ["Lead", "A lead in Salesforce: check it and follow up"],
    former: ["Former partner", "Was a partner once: reactivate"],
    dormant: ["Not contacted", "In Salesforce as Potential or without status, no recent contact"],
    new: ["New", "Not in Salesforce yet"],
  };
  const lName = {};
  let CFG = null, IDX = null, L = null, FILTER = "all", ONLY_YES = false;
  const today = () => new Date().toISOString().slice(0, 10);
  const lm = () => L.month + (L.test ? "s" : "");   // decisions on a sample list are marked with "s": they do not count (the generator ignores them)

  function dec(id) { return O().state(id).dec; }
  /* what is shown: per kind the list without the "No" ones, plus replacements from the reserve; removed; reserve that is left */
  function view() {
    const out = {};
    KINDS.forEach(([k]) => {
      const main = L.items.filter((i) => i.k === k && !i.r), res = L.items.filter((i) => i.k === k && i.r);
      let need = main.filter((i) => dec(i.i) === "no").length;
      const repl = [];
      res.forEach((r) => { if (dec(r.i) !== "no" && need > 0) { repl.push(Object.assign({}, r, { rep: 1 })); need--; } });
      out[k] = {
        shown: main.filter((i) => dec(i.i) !== "no").concat(repl),
        removed: main.filter((i) => dec(i.i) === "no").concat(res.filter((r) => dec(r.i) === "no")),
        reserve: res.filter((r) => dec(r.i) !== "no" && !repl.some((x) => x.i === r.i)),
      };
    });
    return out;
  }
  const shownAll = (V) => [].concat(...KINDS.map(([k]) => V[k].shown));
  const decided = (i) => O().state(i.i);

  function card(i) {
    const s = decided(i), b = BUCKET[i.b] || [i.b, ""], reg = i.rg ? ` <span class="ot-note">(${esc(i.rg)})</span>` : "";
    const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`;
    const web = i.w ? link(/^https?:/.test(i.w) ? i.w : "http://" + i.w, i.w.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) : "";
    const contact = [i.em ? `<a href="mailto:${esc(i.em)}">${esc(i.em)}</a>` : "", i.cp ? link(i.cp, "contact page") : ""].filter(Boolean).join(" · ");
    const langs = (i.l || []).map((l) => lName[l] || l).join(", ");
    const kind = KINDS.find((x) => x[0] === i.k);
    const q = `${kind[2]}#q=${encodeURIComponent(i.n)}${i.k === "other" ? "" : "&qa=1"}`;
    const persons = (i.ct || []).map((p) => `<li>${esc(p.n || "(no name)")}${p.t ? ", " + esc(p.t) : ""} · <a href="mailto:${esc(p.e)}">${esc(p.e)}</a></li>`).join("");
    return `<li class="ot-card om-card${s.dec === "yes" ? " om-yes" : ""}${s.contacted ? " om-done" : ""}" data-id="${esc(i.i)}">
      <div class="card-top"><h3>${esc(i.n)}</h3><span class="badge om-b om-b-${esc(i.b)}" title="${esc(b[1])}">${esc(b[0])}</span>${i.rep ? `<span class="badge om-rep" title="Someone was removed with No: this partner moved up from the reserve">From the reserve</span>` : ""}<span class="om-fit" title="Fit = size + UN fit + Salesforce stage + contact way. Higher = more likely to be drawn.">Fit ${i.fit.toFixed(1)}</span></div>
      <p class="ot-line"><span class="lbl">What to do:</span> ${esc(i.a)}${i.st ? ` · <span class="lbl">Salesforce:</span> ${esc(i.st)}` : ` · <span class="lbl">Salesforce:</span> not in Salesforce yet`}${i.lc ? ` <span class="ot-note">(last contact ${esc(i.lc)})</span>` : i.st ? ` <span class="ot-note">(no contact date known)</span>` : ""}</p>
      <p class="ot-line"><span class="lbl">Why this one:</span> ${(i.why || []).map((w) => `<span class="mchip">${esc(w)}</span>`).join(" ")}</p>
      <p class="ot-line"><span class="lbl">Based in:</span> ${i.cn ? `<b>${esc(i.cn)}</b>${reg}` : `<span class="ot-note">country not known</span>`}${langs ? ` · <span class="lbl">Languages:</span> ${esc(langs)}` : ""}${i.ty ? ` · <span class="lbl">Type:</span> ${esc(i.ty.join(", "))}` : ""}</p>
      ${web || contact ? `<p class="ot-line">${web ? `<span class="lbl">Website:</span> ${web}` : ""}${web && contact ? " · " : ""}${contact ? `<span class="lbl">Contact:</span> ${contact}` : ""}</p>` : ""}
      ${persons ? `<details class="sfct"><summary>Contact persons in Salesforce</summary><ul>${persons}</ul></details>` : ""}
      <p class="ot-line om-actions">
        <button type="button" class="btn-quiet om-btn om-yes-btn" data-act="yes" aria-pressed="${s.dec === "yes"}">✓ Yes</button>
        <button type="button" class="btn-quiet om-btn om-no-btn" data-act="no" title="${L.test ? "Sample list: only a trial" : "Never proposed again"}">✕ No</button>
        <button type="button" class="btn-quiet om-btn" data-act="con" aria-pressed="${!!s.contacted}"${L.test ? ' disabled title="Only on the real list"' : ""}>${s.contacted ? "Contacted " + esc(O().dayLabel(s.contacted)) + " (undo)" : "Mark as contacted"}</button>
        <a href="${esc(q)}">Open with all its details →</a></p></li>`;
  }
  function small(i, act) {
    return `<li class="om-small" data-id="${esc(i.i)}"><span><b>${esc(i.n)}</b> <span class="ot-note">${esc(i.cn || "")} · ${esc((BUCKET[i.b] || [i.b])[0])} · fit ${i.fit.toFixed(1)}</span></span>
      <button type="button" class="btn-quiet om-btn" data-act="${act}">${act === "undo" ? "Undo" : "✕ No"}</button></li>`;
  }

  function keep(i) {
    const s = decided(i);
    return FILTER === "all" || (FILTER === "todo" && !s.dec && !s.contacted) || (FILTER === "yes" && s.dec === "yes") || (FILTER === "done" && s.contacted);
  }
  function render() {
    if (!L) return;
    const V = view(), all = shownAll(V), n = (f) => all.filter(f).length;
    const yes = n((i) => decided(i).dec === "yes"), done = n((i) => decided(i).contacted), no = KINDS.reduce((a, [k]) => a + V[k].removed.length, 0);
    $("omSum").textContent = `${all.length} partners · ${yes} confirmed (Yes) · ${done} contacted · ${no} removed (No)`;
    $("omSample").hidden = !L.test;
    $("omMode").textContent = O().mode() === "shared" ? "Yes / No / Contacted are saved for everyone who uses this page. A “No” is never proposed again." : "Yes / No / Contacted are kept only in this browser for now (the shared store is not switched on yet).";
    const f = $("omFilter"); f.innerHTML = "";
    [["all", "All", all.length], ["todo", "Still to decide", n((i) => !decided(i).dec && !decided(i).contacted)], ["yes", "Yes", yes], ["done", "Contacted", done]].forEach(([id, label, c]) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.setAttribute("aria-pressed", FILTER === id); b.innerHTML = `${esc(label)} <span class="sdg">${c}</span>`;
      b.addEventListener("click", () => { FILTER = id; render(); }); f.append(b);
    });
    $("omLists").innerHTML = KINDS.map(([k, label]) => {
      const list = V[k].shown.filter(keep);
      return `<section class="allgroup"><h3 class="allh">${esc(label)} <span class="sdg">${V[k].shown.length}</span></h3>
        <ul class="ot-cards">${list.map(card).join("") || `<li class="hint">Nothing here with this filter.</li>`}</ul>
        ${V[k].reserve.length ? `<details class="om-more"><summary>Reserve for “${esc(label)}” (${V[k].reserve.length}): the next ones if you say No</summary><ul class="om-smalls">${V[k].reserve.map((i) => small(i, "no")).join("")}</ul></details>` : ""}
        ${V[k].removed.length ? `<details class="om-more"><summary>Removed with No (${V[k].removed.length})</summary><ul class="om-smalls">${V[k].removed.map((i) => small(i, "undo")).join("")}</ul></details>` : ""}</section>`;
    }).join("");
    const pool = L.pool || {}, tot = (b) => Object.keys(pool).filter((x) => x.endsWith("/" + b)).reduce((a, x) => a + pool[x], 0);
    $("omPool").textContent = `Candidates that could be drawn in ${O().monthLabel(L.month)}: ${tot("lead")} leads, ${tot("former")} former partners, ${tot("dormant")} partners without recent contact, ${tot("new").toLocaleString("en")} not in Salesforce. The leads run out after a few months; then the list is filled from the other groups.`;
  }

  /* ---------- export for Salesforce ---------- */
  const COLS = [
    ["Account Name", (i) => i.n, 34], ["Type of partner", (i) => KINDS.find((x) => x[0] === i.k)[3], 18], ["Website", (i) => i.w || "", 30],
    ["Country", (i) => i.cn || "", 18], ["Country code", (i) => i.c || "", 10], ["Region", (i) => i.rg || "", 24],
    ["Languages", (i) => (i.l || []).map((l) => lName[l] || l).join("; "), 20], ["E-mail", (i) => i.em || "", 28], ["Contact page", (i) => i.cp || "", 30],
    ["Contact persons", (i) => (i.ct || []).map((p) => [p.n, p.t, p.e].filter(Boolean).join(", ")).join(" | "), 40],
    ["Salesforce status now", (i) => i.st || "Not in Salesforce", 22], ["Last contact in Salesforce", (i) => i.lc || "", 16],
    ["Suggested action", (i) => i.a, 28], ["Why proposed", (i) => (i.why || []).join("; "), 60], ["Group", (i) => (BUCKET[i.b] || [i.b])[0], 16], ["Fit", (i) => i.fit.toFixed(1), 7],
    ["Outreach list", (i) => L.month, 12], ["Outreach mark", (i) => "Potential partner, proposed " + L.month, 36],
    ["Confirmed (Yes)", (i) => (decided(i).dec === "yes" ? "Yes" : ""), 12], ["Contacted in (month)", (i) => (decided(i).contacted || "").slice(0, 7), 16], ["Partner Finder ID", (i) => i.i, 18],
  ];
  function rows() {
    const V = view();
    return shownAll(V).filter((i) => !ONLY_YES || decided(i).dec === "yes").map((i) => COLS.map(([, f]) => String(f(i))));
  }
  const fname = (ext) => `partner-outreach_${L.month}${L.test ? "_sample" : ""}.${ext}`;
  function save(blob, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function csv() {
    const q = (v) => (/[",\n\r;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v), r = rows();
    save(new Blob(["﻿" + [COLS.map((c) => q(c[0]))].concat(r.map((x) => x.map(q))).map((x) => x.join(",")).join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" }), fname("csv"));
    $("omMsg").textContent = `${r.length} partners saved as CSV (UTF-8).`;
  }
  let exceljs = null;
  async function xlsx() {
    try {
      if (!window.ExcelJS) { exceljs = exceljs || new Promise((ok, fail) => { const s = document.createElement("script"); s.src = "assets/vendor/exceljs-4.4.0.min.js"; s.onload = ok; s.onerror = () => fail(new Error("Could not load Excel library")); document.head.appendChild(s); }); await exceljs; }
      const wb = new window.ExcelJS.Workbook(); wb.creator = "Partner Finder";
      const ws = wb.addWorksheet("Outreach " + L.month), r = rows();
      ws.columns = COLS.map((c) => ({ header: c[0], key: c[0], width: c[2] }));
      ws.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF003D6B" } }; c.alignment = { vertical: "middle", wrapText: true }; });
      r.forEach((x) => ws.addRow(x));
      ws.views = [{ state: "frozen", ySplit: 1 }]; ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLS.length } };
      const buf = await wb.xlsx.writeBuffer();
      save(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fname("xlsx"));
      $("omMsg").textContent = `${r.length} partners saved as Excel.`;
    } catch (e) { $("omMsg").textContent = "Excel could not be made: " + e.message + " (the CSV works without it)."; }
  }

  /* ---------- load ---------- */
  function onClick(e) {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const li = b.closest("[data-id]"), id = li.dataset.id, a = b.dataset.act, s = O().state(id);
    if (a === "yes") O().decide(id, s.dec === "yes" ? "" : "yes", lm());
    else if (a === "no") O().decide(id, "no", lm());
    else if (a === "undo") O().decide(id, "", "");
    else if (a === "con" && !L.test) O().contacted(id, s.contacted ? "" : today());
  }
  async function loadMonth(m) {
    const r = await fetch(`data/outreach/${m}.json`, { cache: "no-cache" });
    if (!r.ok) throw new Error("list not found");
    L = await r.json(); FILTER = "all"; history.replaceState(null, "", "#m=" + m); render();
  }
  async function start() {
    const [cfg] = await Promise.all([fetch("data/config.json").then((r) => r.json()), O().ready]);
    CFG = cfg; cfg.languages.concat(cfg.language_buttons).forEach((l) => { lName[l.code] = l.name; });
    IDX = O().index();
    const months = (IDX.months || []).slice().sort((a, b) => (a.m < b.m ? 1 : -1));
    if (!months.length) { $("omLoading").textContent = "No list has been made yet. The first one is made automatically on the 1st of the month."; return; }
    const sel = $("omMonth");
    sel.innerHTML = months.map((x) => `<option value="${esc(x.m)}">${esc(O().monthLabel(x.m))}${x.test ? " (sample)" : ""}</option>`).join("");
    const want = new URLSearchParams(location.hash.slice(1)).get("m"), now = new Date().toISOString().slice(0, 7);
    const pick = (months.find((x) => x.m === want) || months.find((x) => x.m === now) || months.find((x) => x.m <= now) || months[months.length - 1]).m;
    sel.value = pick;
    sel.addEventListener("change", () => loadMonth(sel.value));
    $("omLists").addEventListener("click", onClick);
    $("omCsv").addEventListener("click", csv); $("omXlsx").addEventListener("click", xlsx);
    $("omOnlyYes").addEventListener("change", (e) => { ONLY_YES = e.target.checked; });
    document.addEventListener("pf-outreach", render);
    document.addEventListener("pf-outreach-error", () => { $("omMsg").textContent = O().error(); });
    await loadMonth(pick);
    $("omLoading").hidden = true; $("omMain").hidden = false;
  }
  start().catch((e) => { $("omLoading").textContent = "The list could not be loaded: " + e.message; });
})();
