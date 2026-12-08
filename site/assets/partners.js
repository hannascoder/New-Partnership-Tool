/* Salesforce partners on the cards (owner 07.12.2026).
   data/partners.enc.json holds the confidential Salesforce match list ENCRYPTED (AES-256-GCM, key from a
   passphrase via PBKDF2). The page asks for the passphrase once, remembers it in this browser and decrypts here.
   Result: window.PF_SF = {id: [status, name in Salesforce]}; finder.js shows the badge, the filter and the ranking.
   Built by pipeline/salesforce/build.py. Without the passphrase nothing about Salesforce is visible. */
(function () {
  "use strict";
  const KEY = "pf-sf-passphrase";
  let ENC = null, ENCX = null, ENCE = null, ENCO = null, row = null;
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function decrypt(pass, enc) {
    enc = enc || ENC;
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(enc.salt), iterations: enc.iter, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(enc.iv) }, key, b64(enc.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function mount() {
    const anchor = document.querySelector("#sfMount") || document.querySelector(".searchrow") || document.querySelector(".rel-add") || document.querySelector(".rel-h");
    if (!anchor) return null;
    row = document.createElement("div");
    row.className = "sfrow";
    anchor.insertAdjacentElement("afterend", row);
    return row;
  }

  function showLock(msg) {
    row.innerHTML = `<button type="button" class="btn-quiet" id="sfUnlock">🔒 Show Salesforce partners</button><span class="sfmsg">${msg || ""}</span>`;
    row.querySelector("#sfUnlock").addEventListener("click", () => {
      row.innerHTML = `<input type="password" id="sfPass" placeholder="Passphrase" autocomplete="off" aria-label="Passphrase for the Salesforce list"> <button type="button" class="btn-quiet" id="sfGo">Unlock</button> <span class="sfmsg">The list is encrypted. The passphrase is saved only in this browser.</span>`;
      const go = async () => {
        const v = row.querySelector("#sfPass").value.trim();
        if (!v) return;
        try { await unlock(await decrypt(v), v); try { localStorage.setItem(KEY, v); } catch (e) { /* private window */ } }
        catch (e) { showLock("Wrong passphrase."); }
      };
      row.querySelector("#sfGo").addEventListener("click", go);
      row.querySelector("#sfPass").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
      row.querySelector("#sfPass").focus();
    });
  }

  async function unlock(data, pass) {
    window.PF_SF = data.p;
    if (ENCX) {
      try {
        const items = (await decrypt(pass, ENCX)).items;
        let enr = {};
        if (ENCE) { try { enr = (await decrypt(pass, ENCE)).e || {}; } catch (e) { /* enrichment optional */ } }
        // pipeline/salesforce/enrich.py found website, contact, topics ...: null removes a field
        items.forEach((it) => { const x = enr[it.i]; if (x) Object.keys(x).forEach((k) => { if (x[k] === null) delete it[k]; else it[k] = x[k]; }); });
        window.PF_SF_EXTRA = items;
      } catch (e) { /* extras optional */ }
    }
    if (ENCO) { try { window.PF_SF_OTHER = (await decrypt(pass, ENCO)).items; } catch (e) { /* optional */ } }
    const n = Object.keys(data.p).length, nOther = (window.PF_SF_OTHER || []).length;
    if (document.body.dataset.mode === "other") {   // page "Other partners": everything on it is from Salesforce; the filters live on the page
      row.innerHTML = `<span class="sfmsg">${nOther} Salesforce accounts on this page · </span><button type="button" class="btn-quiet" id="sfLockBtn">Lock</button>`;
      row.querySelector("#sfLockBtn").addEventListener("click", () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } location.reload(); });
      document.dispatchEvent(new Event("pf-sf"));
      return;
    }
    const sel = ["any:Only Salesforce partners", "Current:Only current Salesforce partners", "none:Not in Salesforce (hide partners)"];
    row.innerHTML = `<label>Salesforce <select id="sf-filter"><option value="">Show all</option>${sel.map((x) => { const [v, l] = x.split(":"); return `<option value="${v}">${l}</option>`; }).join("")}</select></label><span class="sfmsg" title="Matched by name and country. Salesforce partners are listed first among equal matches.">${n} in Salesforce · </span>${nOther ? `<a class="sfmsg" href="other.html" title="Salesforce accounts that fit neither the media nor the NGO page">Other partners (${nOther})</a> · ` : ""}<button type="button" class="btn-quiet" id="sfLockBtn">Lock</button>`;
    const h = new URLSearchParams(location.hash.slice(1)).get("sf");
    if (h) row.querySelector("#sf-filter").value = h;
    row.querySelector("#sfLockBtn").addEventListener("click", () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } location.reload(); });
    document.dispatchEvent(new Event("pf-sf"));
  }

  async function start() {
    if (!window.crypto || !crypto.subtle) return;  // needs https; the live site has it
    let r;
    try { r = await fetch("data/partners.enc.json", { cache: "no-cache" }); if (!r.ok) return; ENC = await r.json(); const rx = await fetch("data/partners-extra.enc.json", { cache: "no-cache" }); if (rx.ok) ENCX = await rx.json(); const re = await fetch("data/partners-enrich.enc.json", { cache: "no-cache" }); if (re.ok) ENCE = await re.json(); const ro = await fetch("data/partners-other.enc.json", { cache: "no-cache" }); if (ro.ok) ENCO = await ro.json(); } catch (e) { return; }
    if (!mount()) return;
    let saved = null; try { saved = localStorage.getItem(KEY); } catch (e) { /* ignore */ }
    if (saved) { try { await unlock(await decrypt(saved), saved); return; } catch (e) { /* changed passphrase: ask again */ } }
    showLock("");
  }
  start();
})();
