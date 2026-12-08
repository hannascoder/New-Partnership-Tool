/* Disinformation Worldmap (page desinfo-map.html). Reads site/data/desinfo/*.json (daily archive) and the public Atlas population data.
   All counts are computed in the browser; no tracking, no external services. */
(function () {
  "use strict";
  var D = "data/desinfo/";
  var S = { days: 365, measure: "abs", basis: "publisher", un: false, region: "", q: "", sel: "", tab: "overview", shown: 30 };
  var DATA = {}, map = null, layer = null, ISO3 = {}, POP = {}, A = null;
  var COLORS = ["#E6F4FB", "#B3DDF2", "#66BDE6", "#2E9CD4", "#0072BC", "#003D6B"];
  var TABS = [["overview", "Overview"], ["checks", "Fact-checks"], ["un", "UN content"], ["voices", "Local voices"], ["sources", "Sources"]];

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k]; else if (k === "class") e.className = attrs[k]; else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function safeUrl(u) { return /^https?:\/\//i.test(u || "") ? u : "#"; }
  function day(s) { return new Date(s + "T00:00:00Z").getTime() / 864e5; }
  function iso(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function flag(c) { return String.fromCodePoint.apply(null, c.split("").map(function (x) { return 127397 + x.charCodeAt(0); })); }
  function load(name, optional, base) {
    return fetch((base || D) + name).then(function (r) { if (!r.ok) throw new Error(name); return r.json(); })
      .catch(function (e) { if (optional) return null; throw e; });
  }
  function fmt(n) { return n >= 100 ? String(Math.round(n)) : n >= 10 ? n.toFixed(1) : n.toFixed(2); }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function topicName(q) { var t = DATA.topicById[q]; return t ? t.label : q; }
  function series() { return S.basis === "about" ? DATA.seriesAbout : DATA.series; }
  function covered() { return S.basis === "about" ? DATA.coveredA : DATA.coveredP; }

  // ---------- numbers ----------
  function aggregate() {
    var R = { n: {}, un: {}, total: 0, unTotal: 0, topics: {}, weeks: {} }, to = day(DATA.last), from = to - S.days + 1;
    var t7 = {}, tb = {}, tot7 = 0, totb = 0, hist = {};
    series().forEach(function (r) {
      var d = r[0], q = r[1], c = r[2], un = r[3], n = r[4], dd = day(d);
      if (dd > to - 35 && dd <= to - 7) hist[d] = 1;
      if (S.un && !un) return;
      if (q === "") {
        if (dd >= from && dd <= to && c) { R.n[c] = (R.n[c] || 0) + n; if (un) R.un[c] = (R.un[c] || 0) + n; R.total += n; if (un) R.unTotal += n; }
        if (dd > to - 7) tot7 += n; else if (dd > to - 35) totb += n;
        if (c) { var w = Math.floor((to - dd) / 7); if (w < 12) { R.weeks[c] = R.weeks[c] || []; R.weeks[c][w] = (R.weeks[c][w] || 0) + n; } }
      } else if (q.indexOf("g:") !== 0) {
        if (dd >= from && dd <= to && c) { R.topics[c] = R.topics[c] || {}; R.topics[c][q] = (R.topics[c][q] || 0) + n; }
        if (dd > to - 7) t7[q] = (t7[q] || 0) + n; else if (dd > to - 35) tb[q] = (tb[q] || 0) + n;
      }
    });
    R.hist = Object.keys(hist).length;
    // fastest rising topic: share of the last 7 days against the 4 weeks before (same rule as the Trends page)
    var cfg = DATA.config.red_marker, best = null, top = null;
    Object.keys(t7).forEach(function (q) {
      if (!top || t7[q] > t7[top]) top = q;
      if (R.hist >= 14 && tot7 && totb && t7[q] >= cfg.min_items) {
        var now = t7[q] / tot7, before = (tb[q] || 0) / totb, ratio = before ? now / before : 99;
        if (ratio > cfg.factor && (!best || ratio > best.ratio)) best = { q: q, ratio: ratio };
      }
    });
    R.rising = best ? { q: best.q, red: true } : (top ? { q: top, red: false } : null);
    return R;
  }
  function value(c) {
    var n = A.n[c] || 0;
    if (S.measure === "abs") return n;
    var p = POP[c]; return p ? n / (p / 1e6) : null;
  }
  function breaks() {
    var v = [];
    Object.keys(DATA.countries).forEach(function (c) { var x = value(c); if (x && x > 0 && covered()[c]) v.push(x); });
    v.sort(function (a, b) { return a - b; });
    if (!v.length) return [1];
    var out = [];
    for (var i = 1; i <= 5; i++) { var b = v[Math.min(v.length - 1, Math.floor(v.length * i / 5) - 1 < 0 ? 0 : Math.floor(v.length * i / 5) - 1)]; if (!out.length || b > out[out.length - 1]) out.push(b); }
    return out;
  }
  var BR = [];
  function cls(c) {
    if (!covered()[c]) return -1;
    var x = value(c);
    if (x === null) return -1;
    if (!x) return 0;
    for (var i = 0; i < BR.length; i++) if (x <= BR[i]) return Math.min(i + 1, 5);
    return Math.min(BR.length, 5);
  }

  // ---------- header strip ----------
  function stat(label, val, sub, hi) {
    return el("div", { class: "stat" + (hi ? " highlight" : "") }, [el("div", { class: "label", text: label }), el("div", { class: "value", text: val }), el("div", { class: "delta", text: sub })]);
  }
  function renderStrip() {
    var s = $("stats-strip"); s.textContent = "";
    var cov = Object.keys(covered()).filter(function (c) { return DATA.countries[c]; }).length, tot = Object.keys(DATA.countries).length;
    s.appendChild(stat("Countries with fact-check data", String(cov), "of " + tot + " countries; grey = no fact-checker covered yet", true));
    s.appendChild(stat("Fact-checks in this period", String(A.total), plural(A.unTotal, "UN-related fact-check") + " · period: " + periodText()));
    var r = A.rising;
    s.appendChild(stat(r && r.red ? "Strongly rising topic" : "Most fact-checked topic (7 days)", r ? topicName(r.q) : "–",
      r && r.red ? "share this week more than 2x the 4 weeks before" : (A.hist < 14 ? "rising marker appears after 2 weeks of collected data" : "no topic is rising strongly")));
  }
  function periodText() { return S.days === 7 ? "last 7 days" : S.days === 30 ? "last 30 days" : "last 12 months"; }

  // ---------- controls ----------
  function seg(id, items, key, onpick) {
    var box = $(id); box.textContent = "";
    items.forEach(function (it) {
      var b = el("button", { class: "btn-sm", type: "button", text: it[1], "aria-pressed": String(S[key] === it[0]), style: "margin-inline-end:4px" });
      b.onclick = function () { S[key] = it[0]; onpick && onpick(); render(); };
      box.appendChild(b);
    });
  }

  // ---------- sidebar ----------
  function renderChips() {
    var box = $("region-chips"); box.textContent = "";
    var regs = {}; Object.keys(DATA.countries).forEach(function (c) { regs[DATA.countries[c].region] = 1; });
    [""].concat(Object.keys(regs).sort()).forEach(function (r) {
      var b = el("button", { class: "chip" + (S.region === r ? " active" : ""), type: "button", text: r || "All regions" });
      b.onclick = function () { S.region = r; renderChips(); renderList(); };
      box.appendChild(b);
    });
  }
  function renderList() {
    var box = $("country-list"); box.textContent = "";
    var cs = DATA.countries, q = S.q.toLowerCase();
    var ids = Object.keys(cs).filter(function (c) { return (!S.region || cs[c].region === S.region) && (!q || cs[c].name.toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return cs[a].name.localeCompare(cs[b].name); });
    box.appendChild(el("div", { class: "section-heading", text: "Countries (" + ids.length + ")" }));
    ids.forEach(function (c) {
      var has = !!covered()[c], n = A.n[c] || 0;
      var tag = has ? (S.measure === "abs" ? String(n) : (value(c) === null ? "n/a" : fmt(value(c)))) : "No data";
      var card = el("div", { class: "country-card" + (S.sel === c ? " active" : ""), tabindex: "0", role: "button", "data-c": c }, [
        el("span", { class: "flag", text: flag(c) }),
        el("div", { class: "meta" }, [el("div", { class: "name", text: cs[c].name }), el("div", { class: "sub", text: (cs[c].sub || cs[c].region) + (POP[c] ? " · " + (POP[c] / 1e6).toFixed(1) + "M people" : "") })]),
        el("span", { class: "tag" + (has ? "" : " nd"), text: tag })]);
      card.onclick = function () { openCountry(c); };
      card.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCountry(c); } };
      box.appendChild(card);
    });
  }

  // ---------- map ----------
  function renderLegend() {
    var l = $("legend"); l.textContent = "";
    l.appendChild(el("div", { class: "legend-title", text: S.measure === "abs" ? "Fact-checks (" + periodText() + ")" : "Fact-checks per million people" }));
    function row(color, text, extra) { l.appendChild(el("div", { class: "row" }, [el("span", { class: "swatch", style: "background:" + color }), document.createTextNode(text)])); }
    var lo = 0;
    row(COLORS[0], "0");
    BR.forEach(function (b, i) {
      var t = S.measure === "abs" ? (Math.round(lo) + 1 >= Math.round(b) ? String(Math.round(b)) : (Math.round(lo) + 1) + "–" + Math.round(b)) : "up to " + fmt(b);
      row(COLORS[Math.min(i + 1, 5)], t); lo = b;
    });
    row("#C9CED3", "No fact-checker data yet (not “no disinformation”)");
    row("#E3EBF1", "Territory or area not listed");
  }
  function styleLayer() {
    if (!layer) return;
    layer.eachLayer(function (l) {
      var c = l.__iso, known = !!DATA.countries[c];
      var k = known ? cls(c) : -2;
      l.setStyle({ fillColor: k === -2 ? "#E3EBF1" : k < 0 ? "#C9CED3" : COLORS[k], weight: S.sel === c ? 2.5 : .6, color: S.sel === c ? "#0F1A2B" : "#fff" });
      var nm = known ? DATA.countries[c].name : (l.feature.properties.name || c);
      var txt = !known ? nm : !covered()[c] ? nm + ": no data" : nm + ": " + plural(A.n[c] || 0, "fact-check") + (value(c) !== null && S.measure !== "abs" ? " (" + fmt(value(c)) + " per million)" : "");
      l.unbindTooltip().bindTooltip(txt, { sticky: true });
    });
  }
  function ensureMap() {
    if (map) return Promise.resolve();
    map = L.map("map", { center: [20, 10], zoom: 2, minZoom: 1, maxZoom: 6, worldCopyJump: true });
    map.attributionControl.addAttribution("Boundaries: Natural Earth, generalized for display; boundaries and names shown do not imply official endorsement or acceptance by the United Nations");
    return fetch("data/boundaries/countries.geojson").then(function (r) { return r.json(); }).then(function (g) {
      g.features.forEach(function (f) {
        var p = f.properties, c = p["ISO3166-1-Alpha-2"], c3 = p["ISO3166-1-Alpha-3"];
        if (c && c !== "-99" && c3) ISO3[c] = c3;
      });
      layer = L.geoJSON(g, { style: function () { return { weight: .6, color: "#fff", fillOpacity: 1, fillColor: "#C9CED3" }; },
        onEachFeature: function (f, l) {
          var c = f.properties["ISO3166-1-Alpha-2"]; l.__iso = c;
          l.on("click", function () { if (DATA.countries[c]) openCountry(c); });
        } }).addTo(map);
    });
  }

  // ---------- detail panel ----------
  function itemsOf(c) {
    var to = day(DATA.last), from = to - S.days + 1;
    return DATA.items.filter(function (i) {
      if (S.un && !i.un) return false;
      var hit = S.basis === "about" ? (i.about || []).indexOf(c) >= 0 : i.country === c;
      return hit && day(i.date) >= from;
    });
  }
  function kv(l, v) { return el("div", { class: "kv" }, [el("div", { class: "label", text: l }), el("div", { class: "value", text: v })]); }
  function warn() {
    return el("div", { class: "warn-note" }, [el("strong", { text: "Automatic evaluation. " }), "Please check the original before using it. Countries without a covered fact-checker show no data, which does not mean there is no disinformation."]);
  }
  function openCountry(c) {
    S.sel = c; S.tab = "overview"; S.shown = 30;
    var p = $("panel"); p.classList.add("open"); p.setAttribute("aria-hidden", "false");
    var cs = DATA.countries[c];
    $("d-flag").textContent = flag(c);
    $("d-name").textContent = cs.name + " (" + (ISO3[c] || c) + ")";
    $("d-sub").textContent = (cs.sub || cs.region) + (POP[c] ? " · Pop. " + (POP[c] / 1e6).toFixed(1) + "M" : "");
    if (history.replaceState) history.replaceState(null, "", "#c=" + c);
    renderPanel(); styleLayer(); renderList();
    if (layer && map) layer.eachLayer(function (l) { if (l.__iso === c && l.getBounds) { try { map.fitBounds(l.getBounds(), { maxZoom: 4, paddingBottomRight: [560, 0] }); } catch (e) {} } });
  }
  function closePanel() {
    S.sel = ""; var p = $("panel"); p.classList.remove("open"); p.setAttribute("aria-hidden", "true");
    if (history.replaceState) history.replaceState(null, "", location.pathname);
    styleLayer(); renderList();
  }
  function renderPanel() {
    var c = S.sel; if (!c) return;
    var tabs = $("d-tabs"); tabs.textContent = "";
    TABS.forEach(function (t) {
      var b = el("button", { class: S.tab === t[0] ? "active" : "", type: "button", role: "tab", text: t[1], "aria-selected": String(S.tab === t[0]) });
      b.onclick = function () { S.tab = t[0]; S.shown = 30; renderPanel(); };
      tabs.appendChild(b);
    });
    var body = $("d-body"); body.textContent = ""; body.scrollTop = 0;
    ({ overview: tabOverview, checks: tabChecks, un: tabUn, voices: tabVoices, sources: tabSources })[S.tab](body, c);
  }
  function tabOverview(b, c) {
    var has = !!covered()[c], n = A.n[c] || 0, its = itemsOf(c), pubs = {};
    its.forEach(function (i) { pubs[i.publisher] = 1; });
    b.appendChild(warn());
    if (!has) {
      b.appendChild(el("div", { class: "no-data" }, [el("div", { class: "icon", text: "∅" }), el("p", { text: "No fact-checker of this country is covered in the data yet." }),
        el("p", { class: "hint", text: "This is a gap in coverage, not proof that there is no disinformation. New fact-checkers are looked up automatically every week." })]));
    } else {
      b.appendChild(el("h3", { text: "Fact-checks · " + periodText() }));
      b.appendChild(el("div", { class: "kv-grid" }, [kv("Fact-checks", String(n)), kv("Per million people", value(c) === null ? "n/a" : (n / (POP[c] / 1e6)).toFixed(2)),
        kv("UN-related", String(A.un[c] || 0)), kv("Fact-checkers (in this period)", String(Object.keys(pubs).length))]));
      b.appendChild(el("h3", { text: "Per week (last 12 weeks, newest right)" }));
      var w = A.weeks[c] || [], max = 1, i; for (i = 0; i < 12; i++) max = Math.max(max, w[i] || 0);
      var wk = el("div", { class: "wk", role: "img", "aria-label": "Fact-checks per week" });
      for (i = 11; i >= 0; i--) wk.appendChild(el("i", { class: w[i] ? "" : "z", style: "height:" + Math.max(2, Math.round(((w[i] || 0) / max) * 100)) + "%", title: (w[i] || 0) + "" }));
      b.appendChild(wk);
      var tt = A.topics[c] ? Object.keys(A.topics[c]).sort(function (x, y) { return A.topics[c][y] - A.topics[c][x]; }).slice(0, 10) : [];
      b.appendChild(el("h3", { text: "Main topics" }));
      var pills = el("div", { class: "pills" });
      tt.forEach(function (q) { pills.appendChild(el("span", { class: "pill", text: topicName(q) + " · " + A.topics[c][q] })); });
      if (!tt.length) pills.appendChild(el("span", { class: "pill neutral", text: "none in this period" }));
      b.appendChild(pills);
    }
    var tr = DATA.trends && DATA.trends[c];
    if (tr) {
      b.appendChild(el("h3", { text: "Searched for right now (not a fact-check)" }));
      b.appendChild(el("p", { text: tr.queries.slice(0, 6).map(function (x) { return x.q + " (" + x.t + ")"; }).join(", ") + ". Data source: Google Trends. Shown as a substitute signal." }));
    }
    b.appendChild(el("p", { class: "hint" }, [el("a", { href: "desinfo.html", text: "All topics, content gaps and filters: Trends page →" })]));
  }
  function tabChecks(b, c) {
    var its = itemsOf(c).sort(function (x, y) { return x.date < y.date ? 1 : -1; });
    b.appendChild(warn());
    b.appendChild(el("h3", { text: plural(its.length, "fact-check") + " · " + periodText() }));
    if (!its.length) b.appendChild(el("p", { class: "hint", text: "Nothing in this period." }));
    its.slice(0, S.shown).forEach(function (i) {
      var meta = el("div", { class: "meta" }, [i.publisher + " · " + i.date + (i.rating ? " · " + i.rating : "")]);
      var tg = el("div", { class: "meta" }); (i.topics || []).filter(function (q) { return q.indexOf("g:") !== 0; }).slice(0, 3).forEach(function (q) { tg.appendChild(el("span", { class: "badge2", text: topicName(q) })); });
      if (i.un) tg.appendChild(el("span", { class: "badge2 amber", text: "UN-related" }));
      b.appendChild(el("div", { class: "item" }, [el("a", { href: safeUrl(i.url), target: "_blank", rel: "noopener noreferrer", text: i.title }), meta, tg]));
    });
    if (its.length > S.shown) { var m = el("button", { class: "btn-sm", type: "button", text: "Show more" }); m.onclick = function () { S.shown += 30; renderPanel(); }; b.appendChild(m); }
  }
  function gapStatus(fc, un) {
    var g = DATA.config.gap;
    if (fc >= g.red_min_factchecks && un <= g.red_max_un) return "red";
    if (fc >= g.yellow_min_factchecks && un <= g.yellow_max_un) return "amber";
    if (fc >= g.yellow_min_factchecks) return "green";
    return "";
  }
  function tabUn(b, c) {
    b.appendChild(warn());
    b.appendChild(el("p", { class: "hint", text: "Compares this country's fact-checks per topic with UN articles of the last 12 months worldwide (UN News, UN Verified, agencies). Rough estimate from key words; the UN article count is not country-specific." }));
    var tp = A.topics[c] || {}, qs = Object.keys(tp).sort(function (x, y) { return tp[y] - tp[x]; }).slice(0, 12);
    if (!qs.length) { b.appendChild(el("p", { class: "hint", text: "No topics in this period." })); return; }
    var lab = { red: "Gap", amber: "Thin", green: "Covered", "": "–" };
    qs.forEach(function (q) {
      var u = (DATA.un && DATA.un.topics && DATA.un.topics[q]) || { n12: 0, top: [] }, st = gapStatus(tp[q], u.n12);
      var row = el("div", { class: "item" }, [el("span", { class: "badge2 " + st, text: lab[st] }), el("strong", { text: topicName(q) }),
        el("div", { class: "meta", text: plural(tp[q], "fact-check") + " here · " + plural(u.n12, "UN article") + " worldwide (12 months)" })]);
      if (u.top && u.top[0]) row.appendChild(el("div", { class: "meta" }, [el("a", { href: safeUrl(u.top[0].u), target: "_blank", rel: "noopener noreferrer", text: u.top[0].t })]));
      b.appendChild(row);
    });
  }
  var VGROUPS = [
    { k: "fc", title: "Fact-checkers", link: "./#c={iso3}&ot=fact_checker" },
    { k: "cm", title: "Community media (e.g. community radio)", link: "./#c={iso3}&ot=community_media" },
    { k: "nw", title: "Well-known news outlets", link: "./#c={iso3}&ot=news_outlet,news_agency,public_service_broadcaster" },
    { k: "ngo", title: "Organisations & NGOs", link: "ngos.html#c={iso3}" },
    { k: "iv", title: "UNDP iVerify (UN fact-checking platform)", link: null, only: true }
  ];
  function tabVoices(b, c) {
    var p = DATA.partners && DATA.partners[c];
    b.appendChild(el("p", { class: "hint", text: "Local voices already in the Partner Finder (top 6 per group)." }));
    if (!p) { b.appendChild(el("p", { class: "hint", text: "No Partner Finder data for this country." })); return; }
    VGROUPS.forEach(function (g) {
      var d = p[g.k]; if (!d && g.only) return; if (!d) return;
      var col = el("div", { class: "pcol" }, [el("h4", { text: g.title + " (" + d.n + ")" })]);
      if (!d.n) col.appendChild(el("p", { class: "hint", text: "None in the Partner Finder yet." }));
      else {
        var ul = el("ul");
        d.top.forEach(function (x) {
          var li = el("li");
          li.appendChild(x.w ? el("a", { href: safeUrl(x.w), target: "_blank", rel: "noopener noreferrer", text: x.n }) : document.createTextNode(x.n));
          if (x.l && x.l.length) li.appendChild(document.createTextNode(" (" + x.l.join(", ") + ")"));
          ul.appendChild(li);
        });
        col.appendChild(ul);
        if (g.link) col.appendChild(el("a", { class: "more", href: g.link.replace("{iso3}", p.iso3), text: "Open all " + d.n + " in the Partner Finder →" }));
      }
      b.appendChild(col);
    });
  }
  function tabSources(b, c) {
    var its = itemsOf(c), pubs = {};
    its.forEach(function (i) { pubs[i.publisher] = (pubs[i.publisher] || 0) + 1; });
    b.appendChild(el("h3", { text: "Fact-checkers behind these numbers" }));
    var names = Object.keys(pubs).sort(function (x, y) { return pubs[y] - pubs[x]; });
    if (!names.length) b.appendChild(el("p", { class: "hint", text: "None in this period." }));
    else { var ul = el("ul"); names.forEach(function (n) { ul.appendChild(el("li", { text: n + " (" + pubs[n] + ")" })); }); b.appendChild(ul); }
    b.appendChild(el("h3", { text: "Where the data comes from" }));
    b.appendChild(el("p", { text: "Fact-checks of recognised independent fact-checkers (Google Fact Check Tools, fact-checker feeds, UNDP iVerify). Topics and countries are assigned by rules, not by hand. The claims themselves are not reproduced. Population: World Bank via the Audience Atlas. Search trends: Google Trends. Data up to " + DATA.last + "; updated daily." }));
    b.appendChild(el("p", { class: "hint", text: "The boundaries and names shown and the designations used on this map do not imply official endorsement or acceptance by the United Nations." }));
  }
  function csvCell(v) { v = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
  function downloadCsv() {
    var c = S.sel; if (!c) return;
    var rows = [["date", "country", "publisher", "title", "url", "rating", "topics", "un_related"]];
    itemsOf(c).sort(function (x, y) { return x.date < y.date ? 1 : -1; }).forEach(function (i) {
      rows.push([i.date, DATA.countries[c].name, i.publisher, i.title, i.url, i.rating || "", (i.topics || []).filter(function (q) { return q.indexOf("g:") !== 0; }).map(topicName).join("; "), i.un ? "yes" : "no"]);
    });
    var blob = new Blob(["﻿" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = el("a", { href: URL.createObjectURL(blob), download: "disinformation-" + c + "-" + DATA.last + ".csv" });
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- render ----------
  function render() {
    A = aggregate(); BR = breaks();
    seg("period", [[7, "7 days"], [30, "30 days"], [365, "12 months"]], "days");
    seg("measure", [["abs", "Absolute"], ["pm", "Per million people"]], "measure");
    renderStrip(); renderLegend(); renderList();
    ensureMap().then(function () { styleLayer(); });
    if (S.sel) renderPanel();
  }

  Promise.all([load("series.json"), load("countries.json"), load("topics.json"), load("config.json"), load("summary.json"), load("items.json"),
               load("series_about.json", true), load("un_content.json", true), load("trends.json", true), load("partners.json", true),
               load("data/countries.json", true, "atlas/")]).then(function (r) {
    DATA.series = r[0]; DATA.countries = r[1]; DATA.topics = r[2].topics; DATA.config = r[3]; DATA.items = r[5];
    DATA.seriesAbout = r[6] || r[0]; DATA.un = r[7]; DATA.trends = r[8]; DATA.partners = r[9];
    DATA.topicById = {}; DATA.topics.forEach(function (t) { DATA.topicById[t.qid] = t; });
    DATA.coveredP = {}; DATA.coveredA = {}; var l = "0000";
    DATA.series.forEach(function (x) { if (x[2]) DATA.coveredP[x[2]] = 1; if (x[0] > l) l = x[0]; });
    DATA.seriesAbout.forEach(function (x) { if (x[2]) DATA.coveredA[x[2]] = 1; });
    DATA.last = r[4].last_date || l;
    // population by ISO2: the Atlas is keyed by ISO3, the partner list knows both
    var at = r[10] || {}, p3 = {};
    Object.keys(DATA.partners || {}).forEach(function (c) { if (DATA.partners[c].iso3) p3[c] = DATA.partners[c].iso3; });
    Object.keys(p3).forEach(function (c) { ISO3[c] = p3[c]; if (at[p3[c]] && at[p3[c]].population) POP[c] = at[p3[c]].population; });
    $("search").oninput = function () { S.q = this.value; renderList(); };
    $("basis-pub").onchange = $("basis-about").onchange = function () { S.basis = $("basis-about").checked ? "about" : "publisher"; render(); };
    $("f-un").onchange = function () { S.un = this.checked; render(); };
    $("panel-close").onclick = closePanel;
    $("d-csv").onclick = downloadCsv; $("d-pdf").onclick = function () { window.print(); };
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && S.sel) closePanel(); });
    renderChips();
    ensureMap().then(function () {
      Object.keys(DATA.countries).forEach(function (c) { if (!POP[c] && ISO3[c] && at[ISO3[c]] && at[ISO3[c]].population) POP[c] = at[ISO3[c]].population; });
      render();
      var m = /#c=([A-Z]{2})/.exec(location.hash); if (m && DATA.countries[m[1]]) openCountry(m[1]);
    });
  }).catch(function (e) {
    var b = $("error-banner"); b.classList.add("show");
    b.textContent = "The data could not be loaded (" + e.message + "). The daily update creates these files; try again later.";
  });
})();
