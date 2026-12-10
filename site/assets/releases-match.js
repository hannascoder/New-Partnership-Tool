/* Recommendations for the page "UN Video releases" (step R2, owner 04.12.2026).
   For a video: country and topics are read from title + description (PartnerDropin.analyse, rules of
   "Start from a UN mail or text"), then media and NGOs are ranked. Settings: config/releases.yaml `recommend`
   (-> data/releases.json). Everything runs in the browser; the data files are the same as on the media / NGO pages.
   Also builds the export list (same columns as the other pages) and the live "reporting on it right now" add-on (GDELT). */
(function () {
  "use strict";
  const TIERS = [null, "well_known", "mid", "small", "mini", "micro"];  // outlet field sz (pipeline/build/site_data.py)
  let CFG = null, DROP = null, MEDIA = [], NGOS = [], LANG_BY_NAME = {}, ACTIVE_SINCE = "";

  /* outlets.json stores repeated values as short codes (same as finder.js expand()) */
  function expand(list, codes) {
    const arr = ["ch", "s", "oa", "nw"], first = ["o", "ow", "sc"];
    list.forEach((o) => {
      arr.forEach((k) => { if (o[k] && codes[k]) o[k] = o[k].map((v) => (typeof v === "number" ? codes[k][v] : v)); });
      first.forEach((k) => { if (o[k] && codes[k] && typeof o[k][0] === "number") o[k][0] = codes[k][o[k][0]]; });
      if (!o.f && codes.f) o.f = codes.f;
      if (!o.s) o.s = [];
      if (o.w) {
        const origin = (/^https?:\/\//.test(o.w) ? o.w : "http://" + o.w).replace(/^(https?:\/\/[^/]+).*$/, "$1");
        if (o.cp && o.cp[0] === "/") o.cp = origin + o.cp;
      }
      if (o.so && codes.so) Object.keys(o.so).forEach((k) => { const v = o.so[k]; if (codes.so[k] && !/^https?:/.test(v)) o.so[k] = codes.so[k].replace("{}", v); });
    });
    return list;
  }
  function monthsBefore(n) { const d = new Date(); d.setMonth(d.getMonth() - n); return d.toISOString().slice(0, 10); }

  /* loads config, partner lists and the reading rules; progress(text) tells the loading screen what happens */
  async function load(progress) {
    const get = (u) => fetch(u, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });
    progress("Loading settings …");
    CFG = await get("data/config.json");
    CFG.countryName = {}; CFG.countries.forEach((c) => { CFG.countryName[c.iso3] = c; });
    CFG.langName = {}; CFG.languages.concat(CFG.language_buttons).forEach((l) => { CFG.langName[l.code] = l.name; });
    LANG_BY_NAME = {};
    Object.entries(CFG.langName).forEach(([code, name]) => { LANG_BY_NAME[name.split(" (")[0].toLowerCase()] = code; });
    ACTIVE_SINCE = monthsBefore(CFG.active_months || 3);
    DROP = await get("data/dropin.json");
    const ver = encodeURIComponent(CFG.built || "");
    const files = (CFG.outlet_files || []).map((f) => [f, "media"]).concat((CFG.ngo_files || []).map((f) => [f, "ngo"]));
    let done = 0;
    const parts = await Promise.all(files.map(([f, kind]) =>
      fetch("data/" + f + "?v=" + ver).then((r) => r.json()).then((l) => { done++; progress("Loading partner lists (" + done + " of " + files.length + ") …"); return [kind, l]; })));
    MEDIA = []; NGOS = [];
    parts.forEach(([kind, l]) => { (kind === "media" ? MEDIA : NGOS).push(...expand(l, CFG.codes || {})); });
    // accounts that exist only in Salesforce (owner 08.12.2026): they are suggested like the others and flagged "In Salesforce"
    try {
      const [ex, en] = await Promise.all([get("data/partners-extra.json"), get("data/partners-enrich.json").catch(() => ({ e: {} }))]);
      (ex.items || []).forEach((it) => { const x = (en.e || {})[it.i]; if (x) Object.keys(x).forEach((k) => { if (x[k] === null) delete it[k]; else it[k] = x[k]; }); });
      const mine = expand(ex.items || [], CFG.codes || {});
      mine.forEach((o) => (o.ng ? NGOS : MEDIA).push(o));
    } catch (e) { /* Salesforce extras are optional */ }
    return { media: MEDIA.length, ngos: NGOS.length, built: CFG.data_date };
  }

  /* ---------------------------------------------------------------- reading a video */
  function languagesOf(video, S) {   // codes of the languages the video can be used in: English + subtitle languages
    const al = S.language_aliases || {}, out = new Set(["eng"]), sub = new Set();
    (video.subtitles || []).forEach((name) => {
      const n = String(name).toLowerCase().trim(), code = al[n] || LANG_BY_NAME[n] || LANG_BY_NAME[(al[n] || "")] || null;
      if (code) { out.add(code); if (code !== "eng") sub.add(code); }
    });
    return { all: out, sub: sub };
  }
  function read(video, S) {
    const text = video.title + "\n" + (video.description || "");
    const R = window.PartnerDropin.analyse(text, DROP);
    return { R: R, countries: R.countries.map((c) => c.code), topics: R.topics, langs: languagesOf(video, S) };
  }

  /* ---------------------------------------------------------------- ranking */
  function eligible(o, ng) {
    if (o.wd || o.ww || o.ms) return false;                                  // website gone / taken over / missing in the sources
    if (!ng && (o.nn || (o.ow && o.ow[0] === "state_controlled"))) return false;   // news media only, no state-controlled media
    if (ng && o.xt) return false;                                            // other ECOSOC types only with the box on the NGO page
    return true;
  }
  function sameRegion(a, b) {
    const x = CFG.countryName[a], y = CFG.countryName[b];
    return !!(x && y && x.subregion && x.subregion === y.subregion);
  }
  function score(o, ng, rd, S) {
    const why = [], P = S.topic_points, W = S.topic_rank_weight;
    const weak = ng ? DROP.weak_matches.ngo : DROP.weak_matches.media;
    let topicPts = 0, countryPts = 0, pts = 0;
    rd.topics.forEach((t, i) => {
      const e = o.tp && o.tp.find((x) => x[0] === t.id);
      if (!e || (e[1] >= 3 && !weak)) return;
      topicPts += (P[e[1]] || 0) * (W[i] != null ? W[i] : W[W.length - 1]);
      why.push(["topic", t.id, e[1]]);
    });
    rd.countries.forEach((c, i) => {
      const k = i === 0 ? 1 : 0.8;
      if (o.c === c) { countryPts += S.country_based * k; why.push(["based", c]); }
      else if ((o.rc && c in o.rc) || (o.ca && o.ca.includes(c))) { countryPts += S.country_reach * k; why.push(["reach", c]); }
      else if (S.country_region && sameRegion(o.c, c)) { countryPts += S.country_region * k; why.push(["region", c]); }
    });
    if (!topicPts && !countryPts) return null;
    pts = topicPts + countryPts;
    // the video is about a country: a partner that only fits the topic (or only the country) counts less
    if (rd.countries.length) { if (!countryPts) pts *= S.topic_only_factor; else if (!topicPts && rd.topics.length) pts *= S.country_only_factor; }
    // language: the video can be used in English + the subtitle languages
    if (o.l && o.l.length) {
      const hit = o.l.filter((l) => rd.langs.all.has(l));
      if (!hit.length) return null;
      const sub = hit.filter((l) => rd.langs.sub.has(l));
      pts += sub.length ? S.language_subtitle : S.language_match;
      why.push(["lang", sub.length ? sub[0] : hit[0], sub.length ? 1 : 0]);
    } else pts += S.language_unknown;
    pts += S.tier_bonus[TIERS[o.sz]] || 0;
    if (!ng && o.p) pts += Math.min(o.p, 7) * (S.prominence_weight || 0);
    if (o.em || o.cp) { pts += S.contact; why.push(["contact"]); }
    if (o.s && o.s.length >= 2) pts += S.verified;
    if (o.lp && o.lp >= ACTIVE_SINCE) pts += S.active;
    if (ng && o.up) { pts += S.un_partner; why.push(["unpartner"]); }
    return { pts: pts, why: why };
  }
  function pick(pool, ng, rd, S, max, skip) {
    const cands = [];
    pool.forEach((o) => {
      if (skip && skip.has(o.i) || !eligible(o, ng)) return;
      const s = score(o, ng, rd, S);
      if (!s || s.pts < S.min_score) return;   // only partners that fit; the Salesforce bonus never lets a poor fit in
      const sf = window.PF_SF && window.PF_SF[o.i];
      cands.push({ o: o, pts: s.pts + (sf ? S.salesforce_partner || 0 : 0), why: s.why });
    });
    cands.sort((a, b) => b.pts - a.pts || a.o.r - b.o.r);
    const perCountry = {}, out = [], hosts = new Set();
    const host = (o) => String(o.w || "").toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
    for (const c of cands) {
      const h = host(c.o);
      if (h && hosts.has(h)) continue;     // several entries of the same website: only the best
      const cc = c.o.c, cap = rd.countries.includes(cc) ? S.max_per_named_country : S.max_per_country;
      if ((perCountry[cc] || 0) >= cap) continue;
      perCountry[cc] = (perCountry[cc] || 0) + 1;
      if (h) hosts.add(h);
      out.push(c);
      if (out.length >= max) break;
    }
    return out;
  }
  /* video -> { read, media: [{o, pts, why}], ngos: [...] } */
  function recommend(video, S) {
    const rd = read(video, S);
    return { read: rd, media: pick(MEDIA, false, rd, S, S.max_media), ngos: pick(NGOS, true, rd, S, S.max_ngo) };
  }

  /* ---------------------------------------------------------------- texts for the cards */
  const lab = (list, id) => ((list || []).find((x) => x.id === id) || {}).label || id;
  const cname = (c) => (CFG.countryName[c] || {}).name || c;
  function whyText(w) {
    const C = CFG.categories, ST = CFG.topic_strength || {};
    switch (w[0]) {
      case "topic": return (ST[w[2]] ? ST[w[2]] + ": " : "") + lab(C.topics, w[1]);
      case "based": return "Based in " + cname(w[1]);
      case "reach": return "Reaches " + cname(w[1]);
      case "region": return "Same region as " + cname(w[1]) + " (" + (CFG.countryName[w[1]] || {}).subregion + ")";
      case "lang": return (w[2] ? "Subtitles in " : "Publishes in ") + (CFG.langName[w[1]] || w[1]);
      case "contact": return "";
      case "unpartner": return "Existing UN partner";
      case "recent": return w[1];
      default: return "";
    }
  }
  function readText(rd) {   // what the tool found in the video text
    const C = CFG.categories, bits = [];
    if (rd.countries.length) bits.push(rd.countries.map(cname).join(", "));
    rd.topics.forEach((t) => bits.push(lab(C.topics, t.id)));
    return bits.join(" · ");
  }

  /* values for the mail of one partner (see releases-mail.js, config/releases_mail.yaml) */
  function mailInfo(video, rd, o, T) {
    const C = CFG.categories, low = (t) => String(t).toLowerCase();
    const vt = rd.topics.map((t) => t.id), own = (o.tp || []).map((t) => t[0]);
    const topicId = vt.find((t) => own.indexOf(t) >= 0) || vt[0] || "";
    const topic = topicId ? low(lab(C.topics, topicId)) : "";
    const cc = rd.countries.indexOf(o.c) >= 0 ? o.c : rd.countries[0];
    const country = cc ? cname(cc) : "";
    const A = T.angle_templates || {};
    const fill = (t) => t.replace("{topic}", topic).replace("{country}", country);
    const angle = topic && country ? fill(A.country_topic) : topic ? fill(A.topic) : country ? fill(A.country) : "";
    const phrase = [topic, country && "in " + country].filter(Boolean).join(" ") || "";
    const max = T.subject_max_title || 70;
    const subjectTopic = video.title.length <= max ? video.title : (topic || country || video.title);
    return { angle: angle, topicPhrase: phrase, subjectTopic: subjectTopic };
  }
  const info = (o) => ({
    id: o.i, name: o.n, country: cname(o.c), ng: !!o.ng, email: o.em || "", contact: o.cp || "", website: o.ww ? "" : o.w || "",
    languages: (o.l || []).map((l) => CFG.langName[l] || l).join(", "),
  });

  /* ---------------------------------------------------------------- export (same columns as the media / NGO pages) */
  function scopeKnown(o) { return !!(o.sc && o.sc[0] !== "unknown"); }
  function scopeText(o) {
    const est = scopeKnown(o) && /^Estimate/.test((typeof o.sc[1] === "string" ? o.sc[1] : CFG.why[o.sc[1]]) || "");
    return lab(CFG.categories.scope, o.sc[0]) + (est ? " (estimate)" : "");
  }
  function flags(o) {
    const f = [];
    if (o.ow && o.ow[0] === "state_controlled") f.push("State-controlled");
    if (o.ro) f.push("Only registered in ECOSOC (not checked by the UN)");
    if (o.gc && o.gc[1] && o.gc[1] !== "Active") f.push("UN Global Compact: " + o.gc[1]);
    if (o.s.length < 2 && !o.ng) f.push("Unverified");
    if (o.lp && o.lp < ACTIVE_SINCE) f.push("No recent article date found (last " + o.lp + ")");
    return f.join(", ");
  }
  const SOCIAL = { youtube: "YouTube", facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", x: "X", telegram: "Telegram" };
  function exportRow(o, rd, recentNote) {
    const C = CFG.categories, K = CFG.countryName, k = K[o.c] || {}, N = CFG.ngo || {};
    const tier = (CFG.categories.size_tier.find((t) => t.id === TIERS[o.sz]) || {}).label || "";
    const wanted = new Set(rd.topics.map((t) => t.id));
    const topics = (o.tp ? o.tp.map((e) => e[0]) : ["general_news"]).filter((t) => !wanted.size || wanted.has(t)).map((t) => lab(C.topics, t));
    const social = Object.entries(o.so || {}).map(([k2, u]) => [SOCIAL[k2] || k2, u]);
    const common = {
      country: k.name || o.c, scope: scopeKnown(o) ? scopeText(o) : "", size: tier,
      languages: (o.l || []).map((l) => CFG.langName[l] || l).join(", "), audience: (o.au || []).map((a) => lab(C.audience, a)).join(", "),
      website: o.ww ? "" : o.w || "", contact: o.ww ? "" : [o.em, o.cp].filter(Boolean).join(" · "), social: social,
      notes: [flags(o), recentNote].filter(Boolean).join("; "), topic: topics.join(", "),
      salesforce: (window.PF_SF && window.PF_SF[o.i] ? (window.PF_SFCAT ? window.PF_SFCAT.label(window.PF_SFCAT.of(o)) + " (" + window.PF_SF[o.i][0] + ")" : window.PF_SF[o.i][0]) : ""),
    };
    if (o.ng) {
      return Object.assign(common, {
        name: o.n + (o.ok && o.ok !== "ngo" ? ` (${lab(N.org_kind || [], o.ok)})` : ""),
        type: [o.up ? (N.un_partner || {}).label || "Existing UN partner" : ""].concat((o.us || []).map((u) => lab(N.un_status || [], u))).filter(Boolean).join(", "),
        reaches: (o.ca || []).map((c) => (K[c] || {}).name || c).join(", "),
        channels: (o.nt || []).map((t) => lab(N.type_of_work || [], t[0])).join(", "), ownership: o.ds || "",
        unProfile: [o.pu, o.gc && o.gc[3]].filter(Boolean).join(" "), memberOf: "",
      });
    }
    let reaches = "";
    if (o.rc) reaches = Object.keys(o.rc).length + 1 >= 150 ? "Worldwide" : [o.c].concat(Object.keys(o.rc)).map((c) => (K[c] || {}).name || c).join(", ");
    const types = [o.o ? lab(C.org_type, o.o[0]) : ""].concat((o.oa || []).map((t) => lab(C.org_type, t))).filter(Boolean);
    return Object.assign(common, {
      name: o.n, type: types.join(" / "), reaches, channels: (o.ch || []).map((c) => lab(C.channel, c)).join(", "),
      ownership: (o.ow ? lab(C.ownership, o.ow[0]) : "Unknown") + (o.on ? " (" + o.on.join(", ") + ")" : ""),
      unProfile: (o.un || []).map((u) => lab(C.un_profile, u)).join(", "),
      memberOf: (o.nw || []).map((n) => (CFG.networks.find((x) => x.id === n) || {}).label || n).join(", "),
    });
  }
  /* what: {media: bool, ngos: bool}; extra = live add-on media [{o, note}] */
  function exportList(video, res, what, extra) {
    const rd = res.read, sections = [];
    if (what.media) {
      const items = res.media.map((c) => exportRow(c.o, rd, "")).concat((extra || []).map((x) => exportRow(x.o, rd, x.note)));
      sections.push({ title: "Media outlets", note: "Best fit first (topic, country, language, then contact and variety).", items: items });
    }
    if (what.ngos) sections.push({ title: "NGOs", note: "Best fit first.", items: res.ngos.map((c) => exportRow(c.o, rd, "")) });
    const filters = [["UN Video", video.title], ["Release date", video.date || "TBD"]];
    if (rd.countries.length || rd.topics.length) filters.push(["Found in the video text", readText(rd)]);
    if (video.subtitles && video.subtitles.length) filters.push(["Subtitle languages", video.subtitles.join(", ")]);
    const count = sections.reduce((n, s) => n + s.items.length, 0);
    return { sections: sections, filters: filters, count: count, updated: CFG.data_date };
  }

  /* ---------------------------------------------------------------- live add-on: who reported on it in the last days */
  let lastCall = 0;
  async function fetchArticles(q) {
    const url = "https://api.gdeltproject.org/api/v2/doc/doc?mode=artlist&format=json&maxrecords=250&sort=datedesc&timespan=7d&query=" + encodeURIComponent(q);
    for (let attempt = 0; attempt < 2; attempt++) {
      const wait = lastCall + 6000 - Date.now();   // GDELT: at most one request every 5 seconds
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastCall = Date.now();
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
      try {
        const r = await fetch(url, { signal: ctl.signal });
        const t = await r.text();
        if (t.trim().startsWith("{")) return JSON.parse(t).articles || [];
      } catch (e) { /* try once more */ } finally { clearTimeout(timer); }
    }
    throw new Error("The news database did not answer.");
  }
  /* up to S.addon_max media that wrote about it in the last 7 days and are not in the list yet */
  async function addon(video, res, S) {
    const q = window.PartnerDropin.gdeltQuery(res.read.R, CFG.countryName);
    if (!q) return { query: "", list: [] };
    const found = window.PartnerDropin.matchOutlets(await fetchArticles(q), MEDIA);
    const have = new Set(res.media.map((c) => c.o.i)), byId = new Map(MEDIA.map((o) => [o.i, o]));
    const list = [];
    found.forEach((f, id) => {
      const o = byId.get(id);
      if (!o || have.has(id) || !eligible(o, false)) return;
      if (o.l && o.l.length && !o.l.some((l) => res.read.langs.all.has(l))) return;
      list.push({ o: o, n: f.n, title: f.title, url: f.url, date: f.date, tier: o.sz });
    });
    list.sort((a, b) => b.n - a.n || (b.tier || 0) - (a.tier || 0) || a.o.r - b.o.r);
    return { query: q, list: list.slice(0, S.addon_max).map((x) => ({ o: x.o, note: "Wrote about it recently: " + (x.title || x.url) + (x.date ? " (" + x.date + ")" : ""), url: x.url })) };
  }

  window.PartnerReleasesMatch = { load, recommend, info, whyText, readText, mailInfo, exportList, addon, cfg: () => CFG };
})();
