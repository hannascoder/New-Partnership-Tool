/* Marks of the monthly outreach list (owner, 11.12.2026): "Proposed Jan 2027", "Contacted 14 Jan", "Not for outreach (No)" on the cards of all pages.
   Shared by the page "Monthly outreach list" (assets/outreach.js, which writes the decisions) and the cards of media, NGOs, other partners and "Search all pages".
   - Proposed: from data/outreach/index.json (public, made by pipeline/outreach/build.py; sample lists are not marked).
   - Yes / No / Contacted: for now only in THIS browser (localStorage "pf-outreach-v1"); sharing between colleagues comes with the private storage (docs/OUTREACH_PLAN.md).
   window.PF_OUTREACH = { chip(id) -> html, state(id), decide(id, "yes"|"no"|"", month), contacted(id, "YYYY-MM-DD"|""), data(), ready (Promise) } and the event "pf-outreach". */
(function () {
  "use strict";
  const KEY = "pf-outreach-v1";
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const monthLabel = (m) => (m && m.length >= 7 ? MON[+m.slice(5, 7) - 1] + " " + m.slice(0, 4) : "");
  const dayLabel = (d) => (d && d.length >= 10 ? +d.slice(8, 10) + " " + MON[+d.slice(5, 7) - 1] + " " + d.slice(0, 4) : "");
  let D = { dec: {}, con: {} }, IDX = { months: [], proposed: {} };
  try { const r = JSON.parse(localStorage.getItem(KEY) || "null"); if (r && r.dec) D = Object.assign(D, r); } catch (e) { /* private window: works until the page is closed */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* storage blocked */ } };
  const changed = () => document.dispatchEvent(new Event("pf-outreach"));

  function state(id) {
    const p = IDX.proposed[id] || [], d = D.dec[id] || null;
    return { proposed: p, dec: d ? d.d : "", decMonth: d ? d.m : "", decDay: d ? d.t : "", contacted: D.con[id] || "" };
  }
  function chip(id) {
    const s = state(id), out = [];
    if (s.dec === "no") out.push(`<span class="badge outreach outreach-no" title="You removed this partner from the monthly lists (${esc(dayLabel(s.decDay))}). It will not be proposed again.">Not for outreach (No)</span>`);
    else if (s.proposed.length) out.push(`<span class="badge outreach" title="On the monthly outreach list of ${esc(s.proposed.map(monthLabel).join(", "))}">Proposed ${esc(s.proposed.map(monthLabel).join(", "))}</span>`);
    if (s.contacted && s.dec !== "no") out.push(`<span class="badge outreach outreach-done" title="Marked as contacted on the page Monthly outreach list">Contacted ${esc(dayLabel(s.contacted))}</span>`);
    return out.join("");
  }
  function decide(id, d, month) {
    if (!d) delete D.dec[id]; else D.dec[id] = { d, m: month || "", t: new Date().toISOString().slice(0, 10) };
    save(); changed();
  }
  function contacted(id, day) { if (!day) delete D.con[id]; else D.con[id] = day; save(); changed(); }

  const ready = fetch("data/outreach/index.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { if (j) IDX = j; changed(); return IDX; });
  window.PF_OUTREACH = { chip, state, decide, contacted, data: () => D, index: () => IDX, monthLabel, dayLabel, ready };
})();
