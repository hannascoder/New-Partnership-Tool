/* Page "Other partners" (owner 08.12.2026): Salesforce accounts that fit neither the media page nor the NGO page.
   Data: data/partners-other.enc.json, ENCRYPTED; assets/partners.js decrypts it in the browser (window.PF_SF_OTHER).
   Area names: data/other-areas.json (from config/salesforce_areas.yaml). Country, region, language: data/config.json. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PAGE = 60;
  let CFG = null, AREAS = [], ALL = [], shown = PAGE;
  const S = { sf: false, area: new Set(), status: new Set(), region: "", country: "", lang: "", q: "" };
  const areaLabel = {}, cName = {}, cReg = {}, lName = {};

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
    if (skip !== "status" && S.status.size && !S.status.has(o.st)) return false;
    if (S.region && !(cName[o.c] && cName[o.c].region === S.region)) return false;
    if (S.country && o.c !== S.country) return false;
    if (S.lang && !(o.l || []).includes(S.lang)) return false;
    if (S.q && !o.n.toLowerCase().includes(S.q)) return false;
    return true;   // every entry on this page is a Salesforce account, so the Salesforce button does not remove any
  }

  function build() {   // buttons with numbers
    const sf = $("otSf"); sf.innerHTML = "";
    sf.append(chip(`In Salesforce <span class="sdg">${ALL.length}</span>`, S.sf, () => { S.sf = !S.sf; }, "chip-sf"));
    const ca = counts("area", (o) => o.a), a = $("otArea"); a.innerHTML = "";
    AREAS.forEach((x) => { if (ca[x.id]) a.append(chip(`${esc(x.label)} <span class="sdg">${ca[x.id]}</span>`, S.area.has(x.id), toggle(S.area, x.id))); });
    const cs = counts("status", (o) => o.st), st = $("otStatus"); st.innerHTML = "";
    Object.keys(cs).sort((x, y) => cs[y] - cs[x]).forEach((k) => st.append(chip(`${esc(k)} <span class="sdg">${cs[k]}</span>`, S.status.has(k), toggle(S.status, k))));
  }

  function selects() {
    const regs = [...new Set(ALL.map((o) => (cName[o.c] || {}).region).filter(Boolean))].sort();
    $("otRegion").innerHTML = `<option value="">All regions</option>` + regs.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("");
    const iso = [...new Set(ALL.map((o) => o.c).filter(Boolean))].sort((x, y) => (cName[x] ? cName[x].name : x).localeCompare(cName[y] ? cName[y].name : y));
    $("otCountry").innerHTML = `<option value="">All countries</option>` + iso.map((c) => `<option value="${c}">${esc(cName[c] ? cName[c].name : c)}</option>`).join("");
    const langs = [...new Set([].concat(...ALL.map((o) => o.l || [])))].sort((x, y) => (lName[x] || x).localeCompare(lName[y] || y));
    $("otLang").innerHTML = `<option value="">All languages</option>` + langs.map((l) => `<option value="${l}">${esc(lName[l] || l)}</option>`).join("");
  }

  function card(o) {
    const c = cName[o.c], reg = regionOf(o.c);
    const lang = (o.l || []).map((l) => lName[l] || l).join(", ");
    return `<li class="ot-card"><div class="card-top"><h3>${esc(o.n)}</h3><span class="badge sf" title="This organisation is in Salesforce">In Salesforce · ${esc(o.st)}</span></div>
      <p class="ot-line"><span class="lbl">Area:</span> ${esc(areaLabel[o.a] || o.a)}${o.t && o.t !== areaLabel[o.a] ? ` <span class="ot-note">(Salesforce type: ${esc(o.t)})</span>` : ""}</p>
      <p class="ot-line"><span class="lbl">Based in:</span> ${c ? `<b>${esc(c.name)}</b>${reg ? ` <span class="ot-note">(${esc(reg)})</span>` : ""}` : `<span class="ot-note">country not known${o.sfr ? " · Salesforce region: " + esc(o.sfr) : ""}</span>`}</p>
      ${lang ? `<p class="ot-line"><span class="lbl">Languages:</span> ${esc(lang)} <span class="ot-note">(estimate: official language(s) of the country)</span></p>` : ""}
      ${o.note ? `<p class="ot-line ot-note">${esc(o.note)}</p>` : ""}</li>`;
  }

  function draw() {
    const list = ALL.filter((o) => match(o, "")).sort((a, b) => (b.st === "Current") - (a.st === "Current") || a.n.localeCompare(b.n));
    $("otCount").textContent = `${list.length} of ${ALL.length} accounts`;
    $("otResults").innerHTML = list.slice(0, shown).map(card).join("") || `<li class="hint">Nothing matches these filters.</li>`;
    $("otMore").hidden = list.length <= shown;
  }

  function start() {
    ALL = window.PF_SF_OTHER || [];
    $("otGrid").hidden = !ALL.length;
    if (!ALL.length) { setTimeout(() => { if (!(window.PF_SF_OTHER || []).length) $("otLocked").hidden = false; }, 8000); }
    else $("otLocked").hidden = true;
    if (!ALL.length) return;
    if (!CFG) return;
    selects(); build(); draw();
  }

  Promise.all([fetch("data/config.json").then((r) => r.json()), fetch("data/other-areas.json").then((r) => r.json())]).then(([cfg, ar]) => {
    CFG = cfg; AREAS = ar.areas;
    AREAS.forEach((x) => { areaLabel[x.id] = x.label; });
    cfg.countries.forEach((c) => { cName[c.iso3] = c; });
    cfg.languages.concat(cfg.language_buttons).forEach((l) => { lName[l.code] = l.name; });
    $("otRegion").addEventListener("change", (e) => { S.region = e.target.value; shown = PAGE; build(); draw(); });
    $("otCountry").addEventListener("change", (e) => { S.country = e.target.value; shown = PAGE; build(); draw(); });
    $("otLang").addEventListener("change", (e) => { S.lang = e.target.value; shown = PAGE; build(); draw(); });
    $("otQ").addEventListener("input", (e) => { S.q = e.target.value.trim().toLowerCase(); shown = PAGE; draw(); });
    $("otMore").addEventListener("click", () => { shown += PAGE; draw(); });
    $("otReset").addEventListener("click", () => { S.sf = false; S.area.clear(); S.status.clear(); S.region = S.country = S.lang = S.q = ""; ["otRegion", "otCountry", "otLang", "otQ"].forEach((i) => { $(i).value = ""; }); shown = PAGE; build(); draw(); });
    start();
  });
  document.addEventListener("pf-sf", start);
})();
