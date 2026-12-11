/* Marks of the monthly outreach list (owner, 11.12.2026): "Proposed Jan 2027", "Contacted 14 Jan", "Not for outreach (No)" on the cards of all pages.
   Shared by the page "Monthly outreach list" (assets/outreach.js, which writes the decisions) and the cards of media, NGOs, other partners and "Search all pages".
   - Proposed: from data/outreach/index.json (public, made by pipeline/outreach/build.py; sample lists are not marked).
   - Yes / No / Contacted: PRIVATE. Shared by all colleagues through the Worker (/api/outreach, Cloudflare KV, behind Cloudflare Access) as soon as the
     store is switched on; until then (or when the Worker does not answer, e.g. on a local test server) only in THIS browser (localStorage "pf-outreach-v1").
   window.PF_OUTREACH = { chip(id) -> html, state(id), decide(id, "yes"|"no"|"", month), contacted(id, "YYYY-MM-DD"|""), mode() -> "shared"|"browser",
                          error(), data(), index(), monthLabel(m), dayLabel(d), ready (Promise) } and the events "pf-outreach", "pf-outreach-error". */
(function () {
  "use strict";
  const KEY = "pf-outreach-v1", API = "/api/outreach";
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const monthLabel = (m) => (m && m.length >= 7 ? MON[+m.slice(5, 7) - 1] + " " + m.slice(0, 4) : "");
  const dayLabel = (d) => (d && d.length >= 10 ? +d.slice(8, 10) + " " + MON[+d.slice(5, 7) - 1] + " " + d.slice(0, 4) : "");
  const today = () => new Date().toISOString().slice(0, 10);
  let D = { dec: {}, con: {} }, IDX = { months: [], proposed: {} }, MODE = "browser", ERR = "", busy = 0, chain = Promise.resolve(), last = null;
  try { const r = JSON.parse(localStorage.getItem(KEY) || "null"); if (r && r.dec) D = Object.assign(D, r); } catch (e) { /* private window: works until the page is closed */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* storage blocked */ } };
  const changed = () => document.dispatchEvent(new Event("pf-outreach"));

  /* ---- shared store (Worker) ---- the Worker keeps dec: {id: [d, month, day]}, con: {id: day} */
  const fromShared = (j) => { const dec = {}; Object.keys(j.dec || {}).forEach((id) => { const a = j.dec[id]; dec[id] = { d: a[0], m: a[1], t: a[2] }; }); return { dec, con: j.con || {} }; };
  async function pull() {
    try {
      const r = await fetch(API, { cache: "no-store" });
      if (!r.ok) return false;
      const j = await r.json();
      if (!j || typeof j.dec !== "object" || Array.isArray(j.dec)) return false;
      MODE = "shared"; D = fromShared(j); last = Date.now(); return true;
    } catch (e) { return false; }
  }
  function send(op) {   // one request after the other; the answer replaces our copy only when nothing else is waiting
    busy++;
    chain = chain.then(() => fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ops: [op] }) }))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("status " + r.status))))
      .then((j) => { busy--; ERR = ""; if (!busy) { D = fromShared(j); changed(); } })
      .catch((e) => { busy--; ERR = "Could not save for everyone (" + e.message + "). Please reload the page."; document.dispatchEvent(new Event("pf-outreach-error")); });
  }

  function state(id) {
    const p = IDX.proposed[id] || [], d = D.dec[id] || null;
    return { proposed: p, dec: d ? d.d : "", decMonth: d ? d.m : "", decDay: d ? d.t : "", contacted: D.con[id] || "" };
  }
  function chip(id) {
    const s = state(id), out = [];
    if (s.dec === "no" && /s$/.test(s.decMonth)) out.push(`<span class="badge outreach" title="Removed with No on a sample list (${esc(dayLabel(s.decDay))}): only a trial, it does not count">No on a sample list (trial)</span>`);
    else if (s.dec === "no") out.push(`<span class="badge outreach outreach-no" title="Removed from the monthly outreach lists (${esc(dayLabel(s.decDay))}). It will not be proposed again.">Not for outreach (No)</span>`);
    else if (s.proposed.length) out.push(`<span class="badge outreach" title="On the monthly outreach list of ${esc(s.proposed.map(monthLabel).join(", "))}">Proposed ${esc(s.proposed.map(monthLabel).join(", "))}</span>`);
    if (s.contacted && s.dec !== "no") out.push(`<span class="badge outreach outreach-done" title="Marked as contacted on the page Monthly outreach list">Contacted ${esc(dayLabel(s.contacted))}</span>`);
    return out.join("");
  }
  function decide(id, d, month) {
    if (!d) delete D.dec[id]; else D.dec[id] = { d, m: month || "", t: today() };
    if (MODE === "shared") send({ id, dec: d || "", m: month || "" }); else save();
    changed();
  }
  function contacted(id, day) {
    if (!day) delete D.con[id]; else D.con[id] = day;
    if (MODE === "shared") send({ id, con: day || "" }); else save();
    changed();
  }

  const getIndex = fetch("data/outreach/index.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const ready = Promise.all([getIndex, pull()]).then(([j]) => { if (j) IDX = j; changed(); return IDX; });
  // a colleague changed something while this tab was in the background: look again when the tab comes back (at most every 20 seconds)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && MODE === "shared" && !busy && Date.now() - last > 20000) pull().then((ok) => ok && changed()); });
  window.PF_OUTREACH = { chip, state, decide, contacted, mode: () => MODE, error: () => ERR, data: () => D, index: () => IDX, monthLabel, dayLabel, ready };
})();
