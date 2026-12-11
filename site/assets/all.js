/* Page "Search all pages" (owner, 10.12.2026): one name search over media, NGOs and other partners with the filters all three pages share
   (Salesforce category, country / region, language). Every result links to its own page, where all the other filters exist.
   Data: the same files as the three pages (data/outlets-*.json, ngos-1.json, partners-*.json via assets/partners.js). */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const GROUPS = [["media", "Media", "index.html"], ["ngo", "Organisations & NGOs", "ngos.html"], ["other", "Other partners", "other.html"]];
  const LIMIT = 25;
  const S = { q: "", sf: false, loa: false, cat: new Set(), region: "", country: "", lang: "" };
  const shown = { media: LIMIT, ngo: LIMIT, other: LIMIT };
  let CFG = null, FILES = null, SFREADY = false, LIST = { media: [], ngo: [], other: [] }, built = false;
  const cName = {}, lName = {};

  const catOf = (o) => (window.PF_SFCAT ? window.PF_SFCAT.of(o) : o.sf ? "current" : "none");
  const regionOf = (iso) => { const c = cName[iso]; return c ? c.region : ""; };

  function prepare() {
    if (built || !CFG || !FILES || !SFREADY) return;
    built = true;
    const SF = window.PF_SF || {};
    const wrap = (o, g, extra) => {
      if (SF[o.i] && window.PF_SF_APPLY) window.PF_SF_APPLY(o, !!extra);
      const r = { i: o.i, n: o.n, c: o.c || "", l: o.l || [], w: o.w || "", em: o.em || "", cp: o.cp || "", g: g, p: o.p || 0, x: o.x, st: SF[o.i] ? SF[o.i][0] : o.st, sf: !!SF[o.i] || o.sf === 1 };
      if (o.sf === 0) r.sf = false;
      if (SF[o.i] && SF[o.i][2] && SF[o.i][1]) r.n = SF[o.i][1];
      r.f = fold(r.n + " " + (Array.isArray(o.a) ? o.a.join(" ") : "") + " " + r.w);
      r.o = o;
      return r;
    };
    FILES.media.forEach((o) => LIST.media.push(wrap(o, "media")));
    FILES.ngo.forEach((o) => LIST.ngo.push(wrap(o, "ngo")));
    (window.PF_SF_EXTRA || []).forEach((o) => LIST[o.ng ? "ngo" : "media"].push(wrap(o, o.ng ? "ngo" : "media", true)));
    (window.PF_SF_OTHER || []).forEach((o) => LIST.other.push(wrap(Object.assign({ sf: 1 }, o), "other")));
    (FILES.newp || []).forEach((o) => LIST.other.push(wrap(Object.assign({ sf: 0 }, o), "other")));
    // dropdowns
    const all = [].concat(LIST.media, LIST.ngo, LIST.other);
    const regs = [...new Set(all.map((o) => regionOf(o.c)).filter(Boolean))].sort();
    $("allRegion").innerHTML = `<option value="">All regions</option>` + regs.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("");
    const iso = [...new Set(all.map((o) => o.c).filter(Boolean))].sort((x, y) => ((cName[x] || {}).name || x).localeCompare((cName[y] || {}).name || y));
    $("allCountry").innerHTML = `<option value="">All countries</option>` + iso.map((c) => `<option value="${c}">${esc((cName[c] || {}).name || c)}</option>`).join("");
    const langs = [...new Set([].concat(...all.map((o) => o.l)))].sort((x, y) => (lName[x] || x).localeCompare(lName[y] || y));
    $("allLang").innerHTML = `<option value="">All languages</option>` + langs.map((l) => `<option value="${l}">${esc(lName[l] || l)}</option>`).join("");
    restore();
    $("allLoading").hidden = true; $("allGrid").hidden = false;
    build(); draw();
  }

  function fits(o, skip) {
    if (S.q) { const words = fold(S.q).split(/\s+/).filter(Boolean); if (!words.every((w) => o.f.includes(w))) return false; }
    if (skip !== "cat" && S.cat.size && !S.cat.has(catOf(o))) return false;
    if (S.sf && !o.sf) return false;
    if (S.loa && !(o.x && o.x.loa)) return false;
    if (S.country && o.c !== S.country) return false;
    if (S.region && regionOf(o.c) !== S.region) return false;
    if (S.lang && !o.l.includes(S.lang)) return false;
    return true;
  }
  const active = () => S.q.length >= 2 || S.sf || S.loa || S.cat.size || S.region || S.country || S.lang;

  function chip(label, pressed, on, color) {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (color ? " chip-sfcat" : " chip-sf"); b.innerHTML = label; b.setAttribute("aria-pressed", !!pressed);
    if (color) b.style.setProperty("--sfc", color);
    b.addEventListener("click", () => { on(); resetShown(); build(); draw(); });
    return b;
  }
  const resetShown = () => { GROUPS.forEach(([k]) => { shown[k] = LIMIT; }); };
  function build() {
    const box = $("allSf"); box.innerHTML = "";
    const all = [].concat(LIST.media, LIST.ngo, LIST.other);
    box.append(chip(`In Salesforce <span class="sdg">${all.filter((o) => o.sf && fits(o, "sf")).length}</span>`, S.sf, () => { S.sf = !S.sf; }));
    const P = window.PF_SFCAT;
    if (P) {
      const lab = document.createElement("p"); lab.className = "sublabel"; lab.textContent = "Category (several = any of them)"; box.append(lab);
      const cc = {}; all.forEach((o) => { if (fits(o, "cat")) cc[catOf(o)] = (cc[catOf(o)] || 0) + 1; });
      P.cats.forEach((c) => { if (cc[c.id] || S.cat.has(c.id)) { const b = chip(`${esc(c.label)} <span class="sdg">${cc[c.id] || 0}</span>`, S.cat.has(c.id), () => { S.cat.has(c.id) ? S.cat.delete(c.id) : S.cat.add(c.id); }, c.color); b.title = c.help; box.append(b); } });
      const ex = document.createElement("div"); ex.className = "sfexplain-box"; ex.innerHTML = P.explain(); box.append(ex);
    }
    box.append(chip(`Agreement signed <span class="sdg">${all.filter((o) => o.x && o.x.loa && fits(o, "loa")).length}</span>`, S.loa, () => { S.loa = !S.loa; }));
  }

  function row(o) {
    const c = cName[o.c], P = window.PF_SFCAT, cat = o.sf ? catOf(o) : "";
    const badge = o.sf ? `<span class="badge sf sf-${esc(cat)}" style="--sfc:${esc(P ? P.color(cat) : "#666")}" title="${esc(P ? P.help(cat) : "")}">In Salesforce · ${esc(P ? P.label(cat) : o.st)}</span>` : "";
    const g = GROUPS.find((x) => x[0] === o.g);
    const link = o.g === "other" ? `other.html#q=${encodeURIComponent(o.n)}` : `${g[2]}#q=${encodeURIComponent(o.n)}&qa=1`;
    const web = o.w ? `<a href="${esc(/^https?:/.test(o.w) ? o.w : "http://" + o.w)}" target="_blank" rel="noopener">${esc(o.w.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))} ↗</a>` : "";
    const mail = o.em ? `<a href="mailto:${esc(o.em)}">${esc(o.em)}</a>` : "";
    return `<li class="ot-card"><div class="card-top"><h3>${esc(o.n)}</h3>${badge}${window.PF_OUTREACH ? window.PF_OUTREACH.chip(o.i) : ""}</div>
      <p class="ot-line"><span class="lbl">Based in:</span> ${c ? `<b>${esc(c.name)}</b> <span class="ot-note">(${esc(c.region)})</span>` : "<span class='ot-note'>country not known</span>"}${o.l.length ? ` · <span class="lbl">Languages:</span> ${esc(o.l.map((l) => lName[l] || l).join(", "))}` : ""}</p>
      ${web || mail ? `<p class="ot-line">${[web, mail].filter(Boolean).join(" · ")}</p>` : ""}
      <p class="ot-line"><a href="${esc(link)}">Open on “${esc(g[1])}” with all its filters →</a></p></li>`;
  }

  function draw() {
    const out = $("allResults");
    if (!active()) { out.innerHTML = `<p class="hint">Type a name (2 letters or more) or choose a filter.</p>`; $("allCount").textContent = ""; saveHash(); return; }
    let total = 0, html = "";
    GROUPS.forEach(([k, label]) => {
      const list = LIST[k].filter((o) => fits(o)).sort((a, b) => ord(a) - ord(b) || nameRank(a) - nameRank(b) || b.p - a.p || a.n.localeCompare(b.n));
      total += list.length;
      html += `<section class="allgroup"><h3 class="allh">${esc(label)} <span class="sdg">${list.length}</span></h3><ul class="ot-cards">${list.slice(0, shown[k]).map(row).join("") || `<li class="hint">Nothing found.</li>`}</ul>${list.length > shown[k] ? `<button type="button" class="btn-quiet allmore" data-k="${k}">Show more (${list.length - shown[k]})</button>` : ""}</section>`;
    });
    out.innerHTML = html; $("allCount").textContent = `${total.toLocaleString("en")} results in all three lists`;
    saveHash();
  }
  const ord = (o) => { if (!window.PF_SFCAT || !o.sf) return 99; const k = window.PF_SFCAT.cats.findIndex((c) => c.id === catOf(o)); return k < 0 ? 98 : k; };
  const nameRank = (o) => { if (!S.q) return 0; const q = fold(S.q); const n = fold(o.n); return n === q ? 0 : n.startsWith(q) ? 1 : 2; };

  function saveHash() {
    const p = new URLSearchParams();
    if (S.q) p.set("q", S.q); if (S.sf) p.set("sf", "1"); if (S.loa) p.set("loa", "1"); if (S.cat.size) p.set("sfc", [...S.cat].join(","));
    if (S.region) p.set("rg", S.region); if (S.country) p.set("c", S.country); if (S.lang) p.set("l", S.lang);
    const h = p.toString(); history.replaceState(null, "", h ? "#" + h : location.pathname + location.search);
  }
  function restore() {
    const p = new URLSearchParams(location.hash.slice(1));
    S.q = p.get("q") || ""; S.sf = p.get("sf") === "1"; S.loa = p.get("loa") === "1";
    (p.get("sfc") || "").split(",").filter(Boolean).forEach((v) => S.cat.add(v));
    S.region = p.get("rg") || ""; S.country = p.get("c") || ""; S.lang = p.get("l") || "";
    $("allQ").value = S.q; $("allRegion").value = S.region; $("allCountry").value = S.country; $("allLang").value = S.lang;
  }

  function wire() {
    $("allQ").addEventListener("input", (e) => { S.q = e.target.value.trim(); resetShown(); draw(); });
    [["allRegion", "region"], ["allCountry", "country"], ["allLang", "lang"]].forEach(([id, k]) => $(id).addEventListener("change", (e) => { S[k] = e.target.value; resetShown(); build(); draw(); }));
    $("allResults").addEventListener("click", (e) => { const b = e.target.closest(".allmore"); if (b) { shown[b.dataset.k] += LIMIT; draw(); } });
    $("allReset").addEventListener("click", () => { Object.assign(S, { q: "", sf: false, loa: false, region: "", country: "", lang: "" }); S.cat.clear(); ["allQ", "allRegion", "allCountry", "allLang"].forEach((i) => { $(i).value = ""; }); resetShown(); build(); draw(); });
  }

  const j = (f) => fetch("data/" + f, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([j("config.json"), j("outlets-1.json"), j("outlets-2.json"), j("outlets-3.json"), j("ngos-1.json"), j("partners-new.json")]).then(([cfg, a, b, c, n, np]) => {
    CFG = cfg;
    cfg.countries.forEach((x) => { cName[x.iso3] = x; });
    cfg.languages.concat(cfg.language_buttons).forEach((l) => { lName[l.code] = l.name; });
    FILES = { media: [].concat(a || [], b || [], c || []), ngo: n || [], newp: (np && np.items) || [] };
    wire(); prepare();
  });
  document.addEventListener("pf-sf", () => { SFREADY = true; prepare(); });
})();
