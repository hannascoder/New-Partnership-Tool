/* Page "Other partners" (owner 08.12.2026): Salesforce accounts that fit neither the media page nor the NGO page.
   Data: data/partners-other.json (public); assets/partners.js loads it (window.PF_SF_OTHER) together with sf-details.json.
   Area names: data/other-areas.json (from config/salesforce_areas.yaml). Country, region, language: data/config.json. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PAGE = 60;
  let CFG = null, AREAS = [], ALL = [], shown = PAGE;
  const S = { sf: false, loa: false, cat: new Set(), area: new Set(), region: "", country: "", lang: "", q: "" };
  const areaLabel = {}, cName = {}, cReg = {}, lName = {};

  const catOf = (o) => (window.PF_SFCAT ? window.PF_SFCAT.of(o) : o.sf ? "current" : "none");
  const regionOf = (iso) => { const c = cName[iso]; return c ? [c.region, c.intermediate_region || c.subregion].filter(Boolean).join(" · ") : ""; };

  function chip(label, pressed, on, cls) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip" + (cls ? " " + cls : ""); b.innerHTML = label; b.setAttribute("aria-pressed", !!pressed);
    b.addEventListener("click", () => { on(); build(); draw(); });
    return b;
  }
  const toggle = (set, v) => () => { set.has(v) ? set.delete(v) : set.add(v); };

  function counts(key, fn) { const c = {}; ALL.forEach((o) => { if (match(o, key)) { const v = fn(o); if (v) c[v] = (c[v] || 0) + 1; } }); return c; }
  function match(o, skip) {   // all filters except `skip` (so the numbers on a button follow the other filters)
    if (skip !== "area" && S.area.size && !S.area.has(o.a)) return false;
    if (skip !== "cat" && S.cat.size && !S.cat.has(catOf(o))) return false;
    if (S.region && !(cName[o.c] && cName[o.c].region === S.region)) return false;
    if (S.country && o.c !== S.country) return false;
    if (S.lang && !(o.l || []).includes(S.lang)) return false;
    if (S.q && !o.n.toLowerCase().includes(S.q)) return false;
    if (S.sf && !o.sf) return false;
    if (S.loa && !(o.x && o.x.loa)) return false;
    return true;
  }

  function build() {   // buttons with numbers
    const sf = $("otSf"); sf.innerHTML = "";
    const nsf = ALL.filter((o) => o.sf && match(o, "sf")).length;
    sf.append(chip(`In Salesforce <span class="sdg">${nsf}</span>`, S.sf, () => { S.sf = !S.sf; }, "chip-sf"));
    const cc = counts("cat", catOf), lab = document.createElement("p"); lab.className = "sublabel"; lab.textContent = "Category (several = any of them)"; sf.append(lab);
    if (window.PF_SFCAT) window.PF_SFCAT.cats.forEach((c) => {
      if (!cc[c.id] && !S.cat.has(c.id)) return;
      const b = chip(`${esc(c.label)} <span class="sdg">${cc[c.id] || 0}</span>`, S.cat.has(c.id), toggle(S.cat, c.id), "chip-sfcat"); b.style.setProperty("--sfc", c.color); b.title = c.help; sf.append(b);
    });
    sf.append(chip(`Agreement signed <span class="sdg">${ALL.filter((o) => o.x && o.x.loa && match(o, "loa")).length}</span>`, S.loa, () => { S.loa = !S.loa; }, "chip-sf"));
    if (window.PF_SFCAT) { const ex = document.createElement("div"); ex.className = "sfexplain-box"; ex.innerHTML = window.PF_SFCAT.explain(); sf.append(ex); }
    const ca = counts("area", (o) => o.a), a = $("otArea"); a.innerHTML = "";
    AREAS.forEach((x) => { if (ca[x.id]) a.append(chip(`${esc(x.label)} <span class="sdg">${ca[x.id]}</span>`, S.area.has(x.id), toggle(S.area, x.id))); });
  }

  function selects() {
    const regs = [...new Set(ALL.map((o) => (cName[o.c] || {}).region).filter(Boolean))].sort();
    $("otRegion").innerHTML = `<option value="">All regions</option>` + regs.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("");
    const iso = [...new Set(ALL.map((o) => o.c).filter(Boolean))].sort((x, y) => (cName[x] ? cName[x].name : x).localeCompare(cName[y] ? cName[y].name : y));
    $("otCountry").innerHTML = `<option value="">All countries</option>` + iso.map((c) => `<option value="${c}">${esc(cName[c] ? cName[c].name : c)}</option>`).join("");
    const langs = [...new Set([].concat(...ALL.map((o) => o.l || [])))].sort((x, y) => (lName[x] || x).localeCompare(lName[y] || y));
    $("otLang").innerHTML = `<option value="">All languages</option>` + langs.map((l) => `<option value="${l}">${esc(lName[l] || l)}</option>`).join("");
  }

  function sfBlock(o) {
    const x = o.x; if (!x || !o.sf) return "";
    const bits = [];
    if (x.sv && x.sv.length) bits.push(`<b>Uses:</b> ${esc(x.sv.join(", "))}${x.dm && x.dm.length ? ` (via ${esc(x.dm.join(", "))})` : ""}`);
    if (x.loa || x.sg || x.ex) bits.push(`<b>Agreement:</b> ${x.loa ? "letter signed" : "no letter"}${x.sg ? ", signed " + esc(x.sg) : ""}${x.ex ? ", expires " + esc(x.ex) : ""}`);
    if (x.act) bits.push(`<b>Last contact:</b> ${esc(x.act.last)} (${x.act.n} entries, last: ${esc(x.act.subj)})`);
    if (x.opp) bits.push(`<b>Deal:</b> ${esc(x.opp[0])} (${esc(x.opp[1])})`);
    if (x.ci || x.ph) bits.push([x.ci ? "<b>City:</b> " + esc(x.ci) : "", x.ph ? "<b>Phone:</b> " + esc(x.ph) : ""].filter(Boolean).join(" · "));
    const ct = (x.ct || []).filter((p) => p.n !== "placeholder").map((p) => `<li>${esc(p.n || "(no name)")}${p.t ? ", " + esc(p.t) : ""}${p.s ? ` <span class="pending">(${esc(p.s)})</span>` : ""}${p.e ? ` · <a href="mailto:${esc(p.e)}">${esc(p.e)}</a>` : p.oo ? " · opted out of e-mail" : ""}${p.p ? " · " + esc(p.p) : ""}</li>`).join("");
    if (!bits.length && !ct) return "";
    return `<div class="sfblock"><b>From Salesforce</b>${bits.map((b) => `<div>${b}</div>`).join("")}${ct ? `<details class="sfct"><summary>Contact persons</summary><ul>${ct}</ul></details>` : ""}</div>`;
  }
  function card(o) {
    const c = cName[o.c], reg = regionOf(o.c);
    const lang = (o.l || []).map((l) => lName[l] || l).join(", ");
    const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`;
    const web = o.w ? link(/^https?:/.test(o.w) ? o.w : "http://" + o.w, o.w.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) : "";
    const contact = [o.em ? `<a href="mailto:${esc(o.em)}">${esc(o.em)}</a>` : "", o.cp ? link(o.cp, "contact page") : ""].filter(Boolean).join(" · ");
    const badge = o.sf ? `<span class="badge sf sf-${esc(catOf(o))}" style="--sfc:${esc(window.PF_SFCAT ? window.PF_SFCAT.color(catOf(o)) : "#666")}" title="${esc("In Salesforce · Status: " + o.st + (o.x && o.x.act ? " · last contact " + o.x.act.last : "") + (o.x && o.x.ex ? " · agreement expires " + o.x.ex : "") + (window.PF_SFCAT ? " · " + window.PF_SFCAT.help(catOf(o)) : ""))}">In Salesforce · ${esc(window.PF_SFCAT ? window.PF_SFCAT.label(catOf(o)) : o.st)}</span>`
      : `<span class="badge newp" title="Not in Salesforce yet. Source: ${esc(o.src || "")}">New potential partner</span>`;
    const mail = o.em ? `<button type="button" class="btn-quiet ot-mail" data-id="${esc(o.i)}">✉ Send mail</button>` : (o.cp ? link(o.cp, "Open contact page") : "");
    return `<li class="ot-card"><div class="card-top"><h3>${esc(o.n)}</h3>${badge}${window.PF_OUTREACH ? window.PF_OUTREACH.chip(o.i) : ""}</div>
      <p class="ot-line"><span class="lbl">Area:</span> ${esc(areaLabel[o.a] || o.a)}${o.t && o.t !== areaLabel[o.a] ? ` <span class="ot-note">(Salesforce type: ${esc(o.t)})</span>` : ""}</p>
      <p class="ot-line"><span class="lbl">Based in:</span> ${c ? `<b>${esc(c.name)}</b>${reg ? ` <span class="ot-note">(${esc(reg)})</span>` : ""}` : `<span class="ot-note">country not known${o.sfr ? " · Salesforce region: " + esc(o.sfr) : ""}</span>`}</p>
      ${lang ? `<p class="ot-line"><span class="lbl">Languages:</span> ${esc(lang)}${o.le ? ' <span class="ot-note">(estimate: official language(s) of the country)</span>' : ""}</p>` : ""}
      ${web || contact ? `<p class="ot-line">${web ? `<span class="lbl">Website:</span> ${web}` : ""}${web && contact ? " · " : ""}${contact ? `<span class="lbl">Contact:</span> ${contact}` : ""}</p>` : ""}
      ${o.src && !o.sf ? `<p class="ot-line ot-note">Source: ${esc(o.src)}${o.ck ? " · checked " + esc(o.ck) : ""}</p>` : ""}
      ${o.note ? `<p class="ot-line ot-note">${esc(o.note)}</p>` : ""}
      ${sfBlock(o)}
      ${matchLine(o)}
      ${metaLine(o)}
      ${mail ? `<p class="ot-line">${mail}</p>` : ""}</li>`;
  }

  /* "Send mail": template "other" of config/email_templates.yaml; gaps in [brackets] yellow; Outlook / web / Gmail / copy (same as the other pages) */
  const markGaps = (t) => esc(t).replace(/\[([^\]]+)\]/g, '<mark style="background:#ffff00">[$1]</mark>');
  function mailFor(o) {
    const T = CFG.email_templates || {}, tpl = T.other; if (!tpl) return null;
    const lang = o.l && o.l.length && !o.le ? lName[o.l[0]] : "";
    const fill = (t) => t.replace(/\{name\}/g, o.n).replace(/\{language_phrase\}/g, lang ? (T.language_phrase || " for your {language}-speaking audience").replace("{language}", lang) : "");
    return { to: o.em, subject: fill(tpl.subject), body: fill(tpl.body).replace(/\s+$/, "") + "\n" };
  }
  function openMail(o) {
    const m = mailFor(o); if (!m) return;
    let d = $("otMailDlg");
    if (!d) {
      d = document.createElement("dialog"); d.id = "otMailDlg"; d.className = "ot-dlg";
      d.innerHTML = `<h2 id="otMailTitle">Mail</h2><p class="hint">Draft. Yellow = please fill in or check.</p><p><b>To:</b> <span id="otMailTo"></span></p><p><b>Subject:</b> <span id="otMailSubject"></span></p>
        <div id="otMailBody" class="ot-mailbody"></div>
        <div class="ot-dlg-row"><button type="button" class="btn-primary" data-k="app">Open in mail app</button><button type="button" class="btn-quiet" data-k="owa">Outlook on the web</button><button type="button" class="btn-quiet" data-k="gmail">Gmail</button><button type="button" class="btn-quiet" data-k="copy">Copy text</button><button type="button" class="btn-quiet" data-k="close">Close</button><span class="hint" id="otMailMsg"></span></div>`;
      document.body.appendChild(d);
      d.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-k]"); if (!b) return; const mm = d._m, q = encodeURIComponent;
        if (b.dataset.k === "close") { d.close(); return; }
        if (b.dataset.k === "copy") {
          const html = `<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">${markGaps(mm.body).replace(/\n/g, "<br>")}</div>`;
          try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([mm.body], { type: "text/plain" }) })]); $("otMailMsg").textContent = "Copied."; }
          catch (err) { $("otMailMsg").textContent = "Could not copy: select the text and copy it by hand."; }
          return;
        }
        const url = { app: `mailto:${q(mm.to)}?subject=${q(mm.subject)}&body=${q(mm.body)}`, owa: `https://outlook.office.com/mail/deeplink/compose?to=${q(mm.to)}&subject=${q(mm.subject)}&body=${q(mm.body)}`,
          gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${q(mm.to)}&su=${q(mm.subject)}&body=${q(mm.body)}` }[b.dataset.k];
        if (b.dataset.k === "app") location.href = url; else window.open(url, "_blank", "noopener");
      });
    }
    d._m = m; $("otMailTitle").textContent = "Mail to " + o.n; $("otMailTo").textContent = m.to; $("otMailSubject").textContent = m.subject;
    $("otMailBody").innerHTML = markGaps(m.body).replace(/\n/g, "<br>"); $("otMailMsg").textContent = "";
    d.showModal();
  }

  const ord = (o) => { const ids = window.PF_SFCAT ? window.PF_SFCAT.cats.map((c) => c.id) : []; const k = ids.indexOf(catOf(o)); return k < 0 ? 99 : k; };
  /* address (#...) keeps the filters; label for the history bar (history.js) */
  let restored = false, recT = 0, curLabel = "";
  function labelOf() {
    const parts = [], P = window.PF_SFCAT;
    if (S.sf) parts.push("In Salesforce"); if (S.loa) parts.push("Agreement signed");
    if (S.cat.size) parts.push("Salesforce: " + [...S.cat].map((c) => (P ? P.label(c) : c)).join(", "));
    if (S.area.size) parts.push("Area: " + [...S.area].map((a) => areaLabel[a] || a).join(", "));
    if (S.region) parts.push("Region: " + S.region); if (S.country) parts.push("Country: " + ((cName[S.country] || {}).name || S.country));
    if (S.lang) parts.push("Language: " + (lName[S.lang] || S.lang)); if (S.q) parts.push("Name: " + S.q);
    return parts.join(" · ");
  }
  function saveHash() {
    const p = new URLSearchParams();
    if (S.sf) p.set("sf", "1"); if (S.loa) p.set("loa", "1"); if (S.cat.size) p.set("sfc", [...S.cat].join(",")); if (S.area.size) p.set("ar", [...S.area].join(","));
    if (S.region) p.set("rg", S.region); if (S.country) p.set("c", S.country); if (S.lang) p.set("l", S.lang); if (S.q) p.set("q", S.q);
    const h = p.toString(); history.replaceState(null, "", h ? "#" + h : location.pathname + location.search);
  }
  function restoreHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    S.sf = p.get("sf") === "1"; S.loa = p.get("loa") === "1";
    (p.get("sfc") || "").split(",").filter(Boolean).forEach((v) => S.cat.add(v)); (p.get("ar") || "").split(",").filter(Boolean).forEach((v) => S.area.add(v));
    S.region = p.get("rg") || ""; S.country = p.get("c") || ""; S.lang = p.get("l") || ""; S.q = (p.get("q") || "").toLowerCase();
    $("otRegion").value = S.region; $("otCountry").value = S.country; $("otLang").value = S.lang; $("otQ").value = S.q;
  }
  function matchLine(o) {
    const bits = [], add = (g, t) => bits.push(`<span class="mchip" title="${esc(g)}">${esc(t)}</span>`);
    if (S.cat.size) add("Salesforce", window.PF_SFCAT ? window.PF_SFCAT.label(catOf(o)) : catOf(o));
    if (S.sf && o.sf) add("Salesforce", "In Salesforce"); if (S.loa && o.x && o.x.loa) add("Salesforce", "Agreement signed");
    if (S.area.size) add("Area", areaLabel[o.a] || o.a);
    if (S.country && o.c === S.country) add("Country", (cName[o.c] || {}).name || o.c); else if (S.region && o.c) add("Region", S.region);
    if (S.lang && (o.l || []).includes(S.lang)) add("Language", lName[S.lang] || S.lang);
    return bits.length ? `<p class="ot-line matchline"><b>Fits your search:</b> ${bits.join(" ")}</p>` : "";
  }
  function metaLine(o) {
    const f = [];
    if (o.ck) f.push("Website last checked: " + esc(o.ck)); if (o.sf && window.PF_SF_BUILT) f.push("Salesforce export: " + esc(window.PF_SF_BUILT));
    const h = window.PF_HIST ? window.PF_HIST.line(o.i, curLabel) : "";
    return `<p class="ot-line ot-note metaline">${f.join(" · ")}${h ? (f.length ? " · " : "") + h : ""}</p>`;
  }
  function draw() {
    const list = ALL.filter((o) => match(o, "")).sort((a, b) => ord(a) - ord(b) || a.n.localeCompare(b.n));
    $("otCount").textContent = `${list.length} of ${ALL.length} accounts`;
    $("otResults").innerHTML = list.slice(0, shown).map(card).join("") || `<li class="hint">Nothing matches these filters.</li>`;
    $("otMore").hidden = list.length <= shown;
    curLabel = labelOf(); saveHash(); clearTimeout(recT);
    recT = setTimeout(() => { if (window.PF_HIST && curLabel) { window.PF_HIST.recordSearch(curLabel, location.hash || "", list.slice(0, shown).map((o) => o.i)); window.PF_HIST.renderBar($("lastBar")); } }, 2500);
  }

  let NEWP = [];
  function start() {
    ALL = (window.PF_SF_OTHER || []).map((o) => Object.assign({ sf: 1 }, o)).concat(NEWP);
    $("otGrid").hidden = !ALL.length;
    if (!ALL.length) { setTimeout(() => { if (!ALL.length) $("otLocked").hidden = false; }, 8000); }
    else $("otLocked").hidden = true;
    if (!ALL.length) return;
    if (!CFG) return;
    selects(); if (!restored) { restored = true; restoreHash(); } build(); draw(); if (window.PF_HIST) window.PF_HIST.renderBar($("lastBar"));
  }

  Promise.all([fetch("data/config.json").then((r) => r.json()), fetch("data/other-areas.json").then((r) => r.json()),
    fetch("data/partners-new.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] }))]).then(([cfg, ar, np]) => {
    CFG = cfg; AREAS = ar.areas; NEWP = (np.items || []).map((o) => Object.assign({ sf: 0 }, o));
    AREAS.forEach((x) => { areaLabel[x.id] = x.label; });
    cfg.countries.forEach((c) => { cName[c.iso3] = c; });
    cfg.languages.concat(cfg.language_buttons).forEach((l) => { lName[l.code] = l.name; });
    $("otRegion").addEventListener("change", (e) => { S.region = e.target.value; shown = PAGE; build(); draw(); });
    $("otCountry").addEventListener("change", (e) => { S.country = e.target.value; shown = PAGE; build(); draw(); });
    $("otLang").addEventListener("change", (e) => { S.lang = e.target.value; shown = PAGE; build(); draw(); });
    $("otQ").addEventListener("input", (e) => { S.q = e.target.value.trim().toLowerCase(); shown = PAGE; draw(); });
    $("otMore").addEventListener("click", () => { shown += PAGE; draw(); });
    $("otResults").addEventListener("click", (e) => { const b = e.target.closest(".ot-mail"); if (b) { const o = ALL.find((x) => x.i === b.dataset.id); if (o) { openMail(o); if (window.PF_HIST) window.PF_HIST.noteMail(o.i); } } });
    $("otReset").addEventListener("click", () => { S.sf = false; S.loa = false; S.cat.clear(); S.area.clear(); S.region = S.country = S.lang = S.q = ""; ["otRegion", "otCountry", "otLang", "otQ"].forEach((i) => { $(i).value = ""; }); shown = PAGE; build(); draw(); });
    start();
  });
  document.addEventListener("pf-sf", start);
})();
