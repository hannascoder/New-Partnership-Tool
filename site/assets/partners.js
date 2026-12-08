/* Salesforce partners on the cards (owner 07.12.2026; PUBLIC since 08.12.2026: no passphrase, no encryption).
   Loads data/partners.json (matched entries), partners-extra.json (accounts only in Salesforce), partners-enrich.json
   (website, contact, topics found for them) and partners-other.json (page "Other partners").
   Result: window.PF_SF = {id: [status, name in Salesforce]}, window.PF_SF_EXTRA, window.PF_SF_OTHER; then the event "pf-sf".
   finder.js shows the badge, the button "In Salesforce" (Member of), the ranking; other.js draws the page "Other partners".
   Built by pipeline/salesforce/build.py and enrich.py. */
(function () {
  "use strict";
  const get = (f) => fetch("data/" + f, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  async function start() {
    const [flags, extra, enr, other] = await Promise.all([get("partners.json"), get("partners-extra.json"), get("partners-enrich.json"), get("partners-other.json")]);
    if (!flags) return;
    window.PF_SF = flags.p;
    if (extra) {
      const items = extra.items, e = (enr && enr.e) || {};
      // pipeline/salesforce/enrich.py found website, contact, topics ...: null removes a field
      items.forEach((it) => { const x = e[it.i]; if (x) Object.keys(x).forEach((k) => { if (x[k] === null) delete it[k]; else it[k] = x[k]; }); });
      window.PF_SF_EXTRA = items;
    }
    if (other) window.PF_SF_OTHER = other.items;
    document.dispatchEvent(new Event("pf-sf"));
  }
  start();
})();
