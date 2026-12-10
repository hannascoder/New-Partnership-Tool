/* Search history of this browser (owner, 10.12.2026): "Last searches" bar under "Start from a UN mail or text", and per partner
   "last shown before in ... / exported on ... / mail draft opened on ...".
   Stored only in this browser (localStorage), nothing leaves the computer. Same file on the three pages (media, NGOs, other partners).
   window.PF_HIST = { page, recordSearch(label, hash, ids), prev(id), get(id), noteExport(ids), noteMail(id), renderBar(el) }. */
(function () {
  "use strict";
  const KEY = "pf-history-v1", MAX_RECENT = 10, MAX_SEEN = 4000;
  const PAGES = { index: ["Media", "index.html"], ngos: ["NGOs", "ngos.html"], other: ["Other partners", "other.html"] };
  const file = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "") || "index";
  const page = PAGES[file] ? file : "index";
  const today = () => new Date().toISOString().slice(0, 10);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let D = { searches: [], seen: {}, exp: {}, mail: {} };
  try { const r = JSON.parse(localStorage.getItem(KEY) || "null"); if (r && r.searches) D = Object.assign(D, r); } catch (e) { /* private window: works until the page is closed */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* storage full or blocked */ } };

  function trimSeen() {
    const ids = Object.keys(D.seen);
    if (ids.length <= MAX_SEEN) return;
    ids.sort((a, b) => (D.seen[a].t < D.seen[b].t ? -1 : 1)).slice(0, ids.length - MAX_SEEN).forEach((i) => { delete D.seen[i]; });
  }
  /* a search = the filters that are on (label) and the page address (hash); ids = the partners shown now */
  function recordSearch(label, hash, ids) {
    if (!label) return;
    const now = today(), key = page + "|" + hash;
    let s = D.searches.find((x) => x.k === key);
    if (s) { s.t = now; s.l = s.name ? s.l : label; }
    else { s = { k: key, p: page, h: hash, l: label, t: now, pin: 0, name: "" }; D.searches.unshift(s); }
    D.searches.sort((a, b) => (b.pin - a.pin) || (a.t < b.t ? 1 : a.t > b.t ? -1 : 0));
    let n = 0; D.searches = D.searches.filter((x) => x.pin || ++n <= MAX_RECENT);
    (ids || []).forEach((id) => {
      const o = D.seen[id];
      if (!o) D.seen[id] = { q: label, t: now };
      else if (o.q !== label) { o.pq = o.q; o.pt = o.t; o.q = label; o.t = now; }
      else o.t = now;
    });
    trimSeen(); save();
  }
  const get = (id) => ({ seen: D.seen[id], exp: D.exp[id], mail: D.mail[id] });
  function noteExport(ids) { const now = today(); (ids || []).forEach((i) => { D.exp[i] = now; }); save(); }
  function noteMail(id) { D.mail[id] = today(); save(); }
  /* line for a card: the search before the current one, export, mail draft */
  function line(id, cur) {
    const g = get(id), bits = [], sn = g.seen;
    let pq = "", pt = "";
    if (sn) { if (sn.q !== cur) { pq = sn.q; pt = sn.t; } else if (sn.pq) { pq = sn.pq; pt = sn.pt; } }
    bits.push(pq ? `Shown before in: <b>${esc(pq.length > 80 ? pq.slice(0, 78) + "…" : pq)}</b> (${esc(pt)})` : "Not shown in an earlier search");
    bits.push(g.exp ? `Exported on <b>${esc(g.exp)}</b>` : "Not exported yet");
    if (g.mail) bits.push(`Mail draft opened on <b>${esc(g.mail)}</b>`);
    return bits.join(" · ");
  }

  function renderBar(el) {
    if (!el) return;
    el.innerHTML = "";
    if (!D.searches.length) { el.hidden = true; return; }
    el.hidden = false;
    const head = document.createElement("span"); head.className = "alabel"; head.textContent = "Last searches:"; el.append(head);
    D.searches.forEach((s) => {
      const w = document.createElement("span"); w.className = "lsitem";
      const b = document.createElement("button"); b.type = "button"; b.className = "achip ls" + (s.pin ? " pinned" : "");
      const tag = s.p !== page ? `<i>${esc(PAGES[s.p][0])}:</i> ` : "";
      const text = s.name || s.l;
      b.innerHTML = (s.pin ? "📌 " : "") + tag + esc(text.length > 70 ? text.slice(0, 68) + "…" : text);
      b.title = s.l + " · " + s.t + " · click to open";
      b.addEventListener("click", () => {
        const target = PAGES[s.p][1] + s.h;
        if (s.p === page) { location.hash = s.h; location.reload(); } else location.href = target;
      });
      const pin = document.createElement("button"); pin.type = "button"; pin.className = "lsb"; pin.title = s.pin ? "Unpin" : "Pin this search (it stays in the list)"; pin.textContent = s.pin ? "unpin" : "pin";
      pin.addEventListener("click", () => { s.pin = s.pin ? 0 : 1; save(); renderBar(el); });
      const ren = document.createElement("button"); ren.type = "button"; ren.className = "lsb"; ren.title = "Give this search a name"; ren.textContent = "rename";
      ren.addEventListener("click", () => { const n = prompt("Name for this search:", s.name || s.l); if (n !== null) { s.name = n.trim(); save(); renderBar(el); } });
      const del = document.createElement("button"); del.type = "button"; del.className = "lsb"; del.title = "Remove from the list"; del.textContent = "✕";
      del.addEventListener("click", () => { D.searches = D.searches.filter((x) => x !== s); save(); renderBar(el); });
      w.append(b, pin, ren, del); el.append(w);
    });
  }
  window.PF_HIST = { page, recordSearch, get, line, noteExport, noteMail, renderBar };
})();
