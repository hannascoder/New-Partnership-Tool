/* Salesforce partners on the cards (owner 07.12.2026; PUBLIC since 08.12.2026: no passphrase, no encryption).
   Loads data/partners.json (matched entries), partners-extra.json (accounts only in Salesforce), partners-enrich.json
   (website, contact, topics found for them) and partners-other.json (page "Other partners").
   Result: window.PF_SF = {id: [status, name in Salesforce]}, window.PF_SF_EXTRA, window.PF_SF_OTHER; then the event "pf-sf".
   finder.js shows the badge, the button "In Salesforce" (Member of), the ranking; other.js draws the page "Other partners".
   Built by pipeline/salesforce/build.py and enrich.py. */
(function () {
  "use strict";
  const get = (f) => fetch("data/" + f, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  /* details from the Salesforce data export (data/sf-details.json, pipeline/salesforce/export.py): website, e-mail, phone, city, languages,
     products they use, agreement, last contact, contact persons. Fills only what is missing; languages from Salesforce replace the estimate
     (entries that exist only in Salesforce, i.e. isExtra). */
  window.PF_SF_APPLY = function (o, isExtra) {
    const x = (window.PF_SF_DETAIL || {})[o.i];
    if (!x || o.x) return;
    o.x = x;
    const P = window.PF_SFCAT, st = o.sf ? o.st : ((window.PF_SF || {})[o.i] || [])[0];
    if (P && !o.ng) P.unFacts(o, st).forEach(([id, why]) => { o.un = o.un || []; o.uw = o.uw || []; if (!o.un.includes(id)) { o.un.push(id); o.uw.push(why); } });
    if (!o.w && x.w) o.w = x.w;
    if (!o.em) { const c = (x.ct || []).find((p) => p.e && !p.s); o.em = x.ge || (c && c.e) || ((x.ct || []).find((p) => p.e) || {}).e || o.em; if (!o.em) delete o.em; }
    if (isExtra && x.lg && x.lg.length) { o.l = x.lg.slice(); delete o.le; }
    if (isExtra && !o.so && x.so) { o.so = {}; if (x.so.fb) o.so.facebook = x.so.fb; if (x.so.tw) o.so.x = x.so.tw; if (x.so.ig) o.so.instagram = x.so.ig; }
  };

  /* Salesforce category of an entry (owner 09.12.2026; rules + thresholds in config/salesforce_categories.yaml, calculated with today's date).
     window.PF_SFCAT = {cats: [{id, label, color, help}], of(o) -> id}. o.sf (Other partners page) or window.PF_SF[o.i] says "in Salesforce". */
  function makeCat(cfg) {
    const ymd = (d) => d.toISOString().slice(0, 10), today = new Date(), back = (y) => { const d = new Date(today); d.setFullYear(d.getFullYear() - y); return ymd(d); };
    const T = ymd(today), act = back(cfg.active_contact_years), bands = cfg.categories.filter((c) => "contact_within_years" in c);
    const lab = {}; cfg.categories.forEach((c) => { lab[c.id] = c; });
    function of(o) {
      const v = o.sf ? [o.st] : (window.PF_SF || {})[o.i];
      if (!v) return "none";
      const st = v[0] || "", x = o.x || {}, last = (x.act && x.act.last) || "";
      if (st.indexOf(cfg.lead_prefix) === 0) return "lead";
      const cur = cfg.current_status.includes(st), form = cfg.former_status.includes(st);
      const expired = !!(x.ex && x.ex < T), valid = !!x.loa && !expired;
      if (cur && (valid || (last && last >= act))) return "active";
      if ((cur || form) && expired) return "expired";
      if (form) return "former";
      if (cur) return "current";
      if (last) { const band = bands.find((c) => c.contact_within_years == null || last >= back(c.contact_within_years)); return band ? band.id : "potential"; }
      return "potential";
    }
    const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    /* collapsible explanation under the filter: every partner gets exactly one category, the first rule from the top that fits */
    const explain = () => `<details class="sfexplain"><summary>What do the categories mean?</summary><p>Every partner has exactly one category (calculated from Salesforce with today's date). The first line that fits counts.</p><ol>${
      ["none", "lead", "active", "expired", "former", "current", "recent", "mid", "old", "potential"].filter((id) => lab[id]).map((id) => `<li><span class="sfdot" style="background:${e(lab[id].color)}"></span><b>${e(lab[id].label)}</b>: ${e(lab[id].help)}</li>`).join("")}</ol><p class="hint">Last contact comes from the tasks in Salesforce and is known for only about 1 in 7 partners. Rules and time limits: config/salesforce_categories.yaml.</p></details>`;
    /* UN profile facts from Salesforce (config un_profile): [[id, reason], ...] */
    function unFacts(o, st) {
      const x = o.x || {}, sv = x.sv || [], out = [], valid = !!x.loa && !(x.ex && x.ex < T);
      Object.keys(cfg.un_profile || {}).forEach((id) => {
        const r = cfg.un_profile[id];
        if ((r.status || []).includes(st) || (r.agreement_valid && valid) || (r.products && sv.length)) out.push([id, String(r.why).replace("{products}", sv.slice(0, 4).join(", ") + (sv.length > 4 ? " …" : ""))]);
      });
      return out;
    }
    return { unFacts, explain, cats: cfg.categories, label: (id) => (lab[id] || {}).label || id, color: (id) => (lab[id] || {}).color || "#666", help: (id) => (lab[id] || {}).help || "", of };
  }

  async function start() {
    const [flags, extra, enr, other, det, cat] = await Promise.all([get("partners.json"), get("partners-extra.json"), get("partners-enrich.json"), get("partners-other.json"), get("sf-details.json"), get("sf-categories.json")]);
    if (cat) window.PF_SFCAT = makeCat(cat);
    if (!flags) return;
    window.PF_SF = flags.p;
    window.PF_SF_DETAIL = (det && det.d) || {}; window.PF_SF_BUILT = (det && det.built) || "";
    if (extra) {
      const items = extra.items, e = (enr && enr.e) || {};
      // pipeline/salesforce/enrich.py found website, contact, topics ...: null removes a field
      items.forEach((it) => { const x = e[it.i]; if (x) Object.keys(x).forEach((k) => { if (x[k] === null) delete it[k]; else it[k] = x[k]; }); });
      items.forEach((it) => window.PF_SF_APPLY(it, true));
      window.PF_SF_EXTRA = items;
    }
    if (other) { other.items.forEach((it) => window.PF_SF_APPLY(it, true)); window.PF_SF_OTHER = other.items; }
    document.dispatchEvent(new Event("pf-sf"));
  }
  start();
})();
