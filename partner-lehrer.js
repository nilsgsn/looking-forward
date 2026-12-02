// Lehrerseite Partnerwahl: Stand der Abgaben, PIN, Zurücksetzen, automatische Paarbildung, Speichern, CSV.
(() => {
  "use strict";
  const SUPA_URL = "https://fpugcvhnaibadyecchfn.supabase.co";
  const SUPA_KEY = "sb_publishable_rLSLcAgPdRLFE5LpWN4K9Q_6w0n1xSe";
  const ERR = { INVALID_CODE: "Diesen Code gibt es nicht.", NOT_TEACHER: "Das ist kein Lehrkraft-Code." };
  const JOBS = window.JOBS || [];
  const jobIcon = (en) => (JOBS.find((j) => j.en === en) || {}).icon || "";
  const store = {
    get(k) { try { return localStorage.getItem("lf_t_" + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem("lf_t_" + k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem("lf_t_" + k); } catch (e) {} }
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $main = document.getElementById("main");
  const S = { code: store.get("code"), data: null, course: store.get("pw_course") || "9abc", tab: "status",
              withTests: false, absent: {}, pairs: null, sel: null, dirty: false, msg: "" };

  async function rpc(fn, args) {
    let res;
    try {
      res = await fetch(`${SUPA_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SUPA_KEY, "Content-Type": "application/json" }, body: JSON.stringify(args || {}) });
    } catch (e) { throw new Error("Keine Verbindung zum Server."); }
    const text = await res.text(); const data = text ? JSON.parse(text) : null;
    if (!res.ok) { const k = data && data.message; throw new Error(ERR[k] || k || "Serverfehler"); }
    return data;
  }
  async function call(fn, args) { S.data = await rpc(fn, Object.assign({ p_code: S.code }, args)); loadSaved(); render(); }

  // ------------------------------------------------------------------ Daten
  const roster = () => (S.data ? S.data.roster.filter((r) => r.course === S.course) : []);
  const byId = (id) => S.data.roster.find((r) => r.id === id);
  const nm = (id) => (byId(id) || {}).name || "?";
  const settings = () => (S.data.settings || []).find((s) => s.course === S.course) || {};
  function rank(a, b) { const r = byId(a); if (!r || !r.job) return 0; return r.p1 === b ? 1 : r.p2 === b ? 2 : r.p3 === b ? 3 : 0; }
  const VAL = [0, 10, 7, 5];
  function personScore(p, group) {
    let best = 0;
    for (const q of group) if (q !== p) best = Math.max(best, VAL[rank(p, q)]);
    return best ? 100 + best : 0;
  }
  // Gleicher Wunschjob in einer Gruppe: Abzug 60 je Paar. Kleiner als ein erfüllter Wunsch (100), also gehen
  // Partnerwünsche vor; unter gleich guten Lösungen werden gleiche Jobs vermieden (Vorgabe: Paare ohne gleichen Wunschjob).
  const SAME_JOB = 60;
  const jobOf = (id) => (byId(id) || {}).job || null;
  function sameJobs(g) {
    let n = 0;
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const a = jobOf(g[i]); if (a && a === jobOf(g[j])) n++; }
    return n;
  }
  const groupScore = (g) => g.reduce((s, p) => s + personScore(p, g), 0) - SAME_JOB * sameJobs(g);

  function loadSaved() {
    const saved = S.data && S.data.pairs && S.data.pairs[S.course];
    if (!S.dirty) S.pairs = saved ? saved.pairs.map((g) => g.slice()) : null;
  }

  // Paarbildung: simuliertes Abkühlen (zufällige Tausche, anfangs auch verschlechternde), viele Neustarts.
  // Ziel: möglichst alle bekommen einen Wunsch (100 Punkte je Person), danach möglichst hohe Plätze
  // (1. = 10, 2. = 7, 3. = 5). Gegen exakte Suche getestet: trifft bei 21–27 Personen praktisch immer das Optimum.
  function solve(people) {
    const n = people.length;
    if (n < 4) return [people.slice()];
    const groupsOf = (arr) => {
      const g = []; for (let i = 0; i + 1 < n; i += 2) g.push([arr[i], arr[i + 1]]);
      if (n % 2) g[g.length - 1].push(arr[n - 1]);
      return g;
    };
    let best = null, bestScore = -1;
    const STEPS = 20000, T0 = 60, T1 = 0.02;
    for (let rs = 0; rs < 60; rs++) {
      const arr = people.slice();
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      const g = groupsOf(arr); const G = g.length; let score = g.reduce((s, x) => s + groupScore(x), 0);
      for (let it = 0; it < STEPS; it++) {
        const T = T0 * Math.pow(T1 / T0, it / STEPS);
        const a = Math.floor(Math.random() * G); let b = Math.floor(Math.random() * (G - 1)); if (b >= a) b++;
        const i = Math.floor(Math.random() * g[a].length), j = Math.floor(Math.random() * g[b].length);
        const before = groupScore(g[a]) + groupScore(g[b]);
        [g[a][i], g[b][j]] = [g[b][j], g[a][i]];
        const d = groupScore(g[a]) + groupScore(g[b]) - before;
        if (d >= 0 || Math.random() < Math.exp(d / T)) score += d;
        else [g[a][i], g[b][j]] = [g[b][j], g[a][i]];
        if (score > bestScore) { bestScore = score; best = g.map((x) => x.slice()); }
      }
    }
    return best;
  }

  function stats(pairs) {
    const got = [0, 0, 0, 0]; let noWish = 0, open = 0;
    for (const g of pairs) for (const p of g) {
      const r = byId(p); if (!r || !r.job) { open++; continue; }
      let b = 0; for (const q of g) if (q !== p) { const k = rank(p, q); if (k && (!b || k < b)) b = k; }
      if (b) got[b]++; else noWish++;
    }
    return { got, noWish, open, same: pairs.filter((g) => sameJobs(g)).length };
  }

  // ------------------------------------------------------------------ Ansicht
  function render() {
    if (!S.code || !S.data) return renderLogin();
    document.getElementById("me").innerHTML = `<a href="teacher.html" style="color:#fff">← Lehrerseite</a> · <a href="#" data-a="logout" style="color:#fff">Abmelden</a>`;
    const tabs = `<div class="ttabs">
      ${["9abc", "9de"].map((c) => `<button data-course="${c}" class="${S.course === c ? "on" : ""}">${c}</button>`).join("")}
      <span style="width:14px"></span>
      ${[["status", "Abgaben"], ["pairs", "Paare bilden"], ["names", "Namen"]].map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? "on" : ""}">${l}</button>`).join("")}
      <button data-a="reload">↻</button></div>`;
    const body = S.tab === "status" ? viewStatus() : S.tab === "pairs" ? viewPairs() : viewNames();
    $main.innerHTML = tabs + (S.msg ? `<div class="feedback ok noprint">${esc(S.msg)}</div>` : "") + body;
    S.msg = "";
  }

  function renderLogin(err) {
    document.getElementById("me").textContent = "";
    $main.innerHTML = `<div class="card" style="max-width:420px;margin:30px auto">
      <h1>Partnerwahl · Lehrkraft</h1><p class="muted">Anmeldung mit dem Lehrkraft-Code der Lern-App.</p>
      <input type="text" id="code" autocapitalize="characters" autocomplete="off" placeholder="Code">
      <div style="margin-top:12px"><button class="btn" data-a="login">Anmelden</button></div>
      ${err ? `<div class="err">${esc(err)}</div>` : ""}</div>`;
  }

  function viewStatus() {
    const st = settings(); const R = roster().filter((r) => S.withTests || !r.test);
    const done = R.filter((r) => r.job);
    const url = `https://nilsgsn.github.io/looking-forward/partner.html?kurs=${S.course}`;
    const jobs = {}; done.forEach((r) => { jobs[r.job] = (jobs[r.job] || 0) + 1; });
    const maxJ = Math.max(1, ...Object.values(jobs));
    const wished = {}; done.forEach((r) => [r.p1, r.p2, r.p3].forEach((p, i) => { wished[p] = (wished[p] || 0) + (3 - i); }));
    return `<div class="kpis">
        <div class="card"><div class="muted">PIN ${esc(S.course)} (an die Tafel)</div><div class="pinbox">${esc(st.pin || "–")}</div>
          <button class="btn small alt" data-a="newpin">Neue PIN</button></div>
        <div class="card"><div class="muted">Abgegeben</div><div class="stat">${done.length} / ${R.length}</div>
          <div class="progress"><div style="width:${R.length ? (100 * done.length / R.length) : 0}%"></div></div></div>
        <div class="card"><div class="muted">Wahl ist</div><div class="stat" style="color:${st.open ? "var(--ok)" : "var(--bad)"}">${st.open ? "offen" : "geschlossen"}</div>
          <button class="btn small alt" data-a="toggle">${st.open ? "Schließen" : "Öffnen"}</button></div>
      </div>
      <div class="card"><b>Link für die Lernenden:</b> <a href="${url}" target="_blank">${esc(url)}</a>
        <div class="note">Der Kurs ist im Link schon gewählt; die PIN müssen sie selbst eingeben. Nach der Abgabe verschwindet der Name aus der Auswahl.</div>
        <label class="note noprint"><input type="checkbox" data-a="tests" ${S.withTests ? "checked" : ""}> Testnamen anzeigen</label></div>
      <div class="card"><h2 style="margin-top:0">Wunschjobs</h2>
        ${JOBS.map((j) => `<div class="jobbar"><span>${j.icon} ${esc(j.en)}</span><div><div class="b" style="width:${100 * (jobs[j.en] || 0) / maxJ}%"></div></div><b>${jobs[j.en] || 0}</b></div>`).join("")}</div>
      <div class="card scroll"><h2 style="margin-top:0">Abgaben</h2><table class="t">
        <tr><th>Name</th><th>Wunschjob</th><th>Wunsch 1</th><th>Wunsch 2</th><th>Wunsch 3</th><th>gewählt von</th><th>abgegeben</th><th></th></tr>
        ${R.map((r) => `<tr class="${r.test ? "test" : ""}"><td><b>${esc(r.name)}</b></td>
          <td>${r.job ? jobIcon(r.job) + " " + esc(r.job) : '<span class="muted">– offen –</span>'}</td>
          <td>${r.job ? esc(nm(r.p1)) + (rank(r.p1, r.id) ? ` <span class="rk rk${rank(r.p1, r.id)}" title="gegenseitig">↔${rank(r.p1, r.id)}</span>` : "") : ""}</td>
          <td>${r.job ? esc(nm(r.p2)) + (rank(r.p2, r.id) ? ` <span class="rk rk${rank(r.p2, r.id)}" title="gegenseitig">↔${rank(r.p2, r.id)}</span>` : "") : ""}</td>
          <td>${r.job ? esc(nm(r.p3)) + (rank(r.p3, r.id) ? ` <span class="rk rk${rank(r.p3, r.id)}" title="gegenseitig">↔${rank(r.p3, r.id)}</span>` : "") : ""}</td>
          <td>${wished[r.id] ? `${done.filter((x) => [x.p1, x.p2, x.p3].includes(r.id)).length}×` : '<span class="muted">0</span>'}</td>
          <td>${r.at ? new Date(r.at).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}</td>
          <td>${r.job ? `<button class="btn small alt" data-reset="${r.id}">zurücksetzen</button>` : ""}</td></tr>`).join("")}
      </table><p class="note">↔ = gegenseitiger Wunsch (Zahl = Platz, den die andere Person vergeben hat). „zurücksetzen“ löscht die Abgabe; der Name erscheint dann wieder in der Auswahl.</p></div>`;
  }

  function viewPairs() {
    const R = roster().filter((r) => S.withTests || !r.test);
    const people = R.filter((r) => !S.absent[r.id]).map((r) => r.id);
    let h = `<div class="card noprint"><h2 style="margin-top:0">Wer nimmt teil?</h2>
      <p class="note">Haken entfernen bei Personen, die nicht an der Prüfung teilnehmen. Personen ohne Abgabe werden trotzdem eingeteilt.</p>
      <div class="row">${R.map((r) => `<label style="min-width:200px"><input type="checkbox" data-absent="${r.id}" ${S.absent[r.id] ? "" : "checked"}> ${esc(r.name)}${r.job ? "" : ' <span class="muted">(ohne Abgabe)</span>'}</label>`).join("")}</div>
      <label class="note"><input type="checkbox" data-a="tests" ${S.withTests ? "checked" : ""}> Testnamen einbeziehen</label>
      <div class="row" style="margin-top:12px"><button class="btn" data-a="solve">Paare automatisch bilden (${people.length} Personen)</button>
      ${S.pairs ? `<button class="btn lime" data-a="save">Einteilung speichern</button><button class="btn alt" data-a="csv">CSV</button><button class="btn alt" data-a="print">Drucken</button>` : ""}</div></div>`;
    if (!S.pairs) return h + `<div class="card"><p class="muted">Noch keine Einteilung für ${esc(S.course)}.</p></div>`;
    const st = stats(S.pairs); const saved = S.data.pairs && S.data.pairs[S.course];
    h += `<div class="card"><h2 style="margin-top:0">Einteilung ${esc(S.course)} ${S.dirty ? '<span class="badge" style="background:#fbf6dc">nicht gespeichert</span>' : saved ? `<span class="badge">gespeichert ${new Date(saved.saved_at).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>` : ""}</h2>
      <p>Wunsch 1: <b>${st.got[1]}</b> · Wunsch 2: <b>${st.got[2]}</b> · Wunsch 3: <b>${st.got[3]}</b> · <span style="color:var(--bad)">keinen Wunsch: <b>${st.noWish}</b></span> · ohne Abgabe: ${st.open} · <span style="color:${st.same ? "var(--bad)" : "inherit"}">gleicher Wunschjob: <b>${st.same}</b></span></p>
      <p class="note noprint">Zum Tauschen auf einen Namen tippen, dann auf einen zweiten. Grün: alle haben einen Wunsch · gelb: jemand ohne Abgabe · rot: jemand bekommt keinen Wunsch.</p>
      <div class="scroll"><table class="t"><tr><th>#</th><th>Person</th><th>Partner:in</th><th></th><th>Wunschjobs</th></tr>
      ${S.pairs.map((g, i) => {
        const cls = g.some((p) => byId(p) && byId(p).job && !g.some((q) => q !== p && rank(p, q))) ? "g-bad" : g.some((p) => !(byId(p) || {}).job) ? "g-mid" : "g-ok";
        const cell = (p) => { const others = g.filter((q) => q !== p); const k = Math.min(...others.map((q) => rank(p, q) || 9));
          return `<span class="who ${S.sel === p ? "sel" : ""}" data-who="${p}">${esc(nm(p))}</span><span class="rk rk${k === 9 ? 0 : k}" title="Platz, den diese Person ihrer Partnerin/ihrem Partner gegeben hat">${k === 9 ? ((byId(p) || {}).job ? "–" : "?") : k}</span>`; };
        return `<tr class="${cls}"><td>${i + 1}</td><td>${cell(g[0])}</td><td>${cell(g[1])}</td><td>${g[2] ? "+ " + cell(g[2]) + ' <span class="badge">Dreiergruppe</span>' : ""}</td>
          <td>${g.map((p) => jobIcon((byId(p) || {}).job)).join(" ")}${sameJobs(g) ? ' <span class="badge" style="background:#fbe7e5">gleicher Job</span>' : ""}</td></tr>`;
      }).join("")}</table></div>
      <p class="note">Zahl hinter dem Namen = Platz, auf den diese Person ihre Partnerin/ihren Partner gewählt hat; – = nicht gewählt; ? = keine Abgabe.</p></div>`;
    return h;
  }

  function viewNames() {
    const R = roster();
    return `<div class="card"><h2 style="margin-top:0">Namen ${esc(S.course)}</h2>
      <p class="note">Nur Vorname und Initiale des Nachnamens. Entfernen löscht auch Wünsche, in denen die Person vorkommt.</p>
      <div class="row"><input class="small" id="newname" placeholder="z. B. Anna B."><button class="btn small" data-a="addname">Hinzufügen</button></div>
      <ul class="list">${R.map((r) => `<li><span>${esc(r.name)}${r.test ? ' <span class="badge">Test</span>' : ""}</span><button class="btn small alt" data-remove="${r.id}">entfernen</button></li>`).join("")}</ul></div>`;
  }

  function csv() {
    const rows = [["Nr", "Kurs", "Person 1", "Wunschjob 1", "Person 2", "Wunschjob 2", "Person 3", "Wunschjob 3"]];
    S.pairs.forEach((g, i) => rows.push([i + 1, S.course, ...[0, 1, 2].flatMap((k) => g[k] ? [nm(g[k]), (byId(g[k]) || {}).job || ""] : ["", ""])]));
    const txt = "﻿" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv" }));
    a.download = `Partner ${S.course}.csv`; a.click();
  }

  // ------------------------------------------------------------------ Ereignisse
  $main.addEventListener("click", async (ev) => {
    const t = ev.target.closest("[data-a],[data-course],[data-tab],[data-reset],[data-remove],[data-who]");
    if (!t) return;
    try {
      if (t.dataset.a === "login") {
        S.code = document.getElementById("code").value.trim().toUpperCase();
        try { S.data = await rpc("pw_t_overview", { p_code: S.code }); store.set("code", S.code); loadSaved(); render(); }
        catch (e) { S.code = null; renderLogin(e.message); }
      } else if (t.dataset.a === "logout") { ev.preventDefault(); store.del("code"); S.code = null; S.data = null; render(); }
      else if (t.dataset.course) { if (S.dirty && !confirm("Die Einteilung ist nicht gespeichert. Trotzdem wechseln?")) return;
        S.course = t.dataset.course; store.set("pw_course", S.course); S.dirty = false; S.sel = null; loadSaved(); render(); }
      else if (t.dataset.tab) { S.tab = t.dataset.tab; render(); }
      else if (t.dataset.a === "reload") { await call("pw_t_overview", {}); }
      else if (t.dataset.a === "newpin") { if (confirm("Neue PIN erzeugen? Die alte gilt dann nicht mehr.")) await call("pw_t_settings", { p_course: S.course, p_open: null, p_new_pin: true }); }
      else if (t.dataset.a === "toggle") { await call("pw_t_settings", { p_course: S.course, p_open: !settings().open, p_new_pin: false }); }
      else if (t.dataset.reset) { const r = byId(+t.dataset.reset); if (confirm(`Abgabe von ${r.name} löschen? Der Name erscheint dann wieder in der Auswahl.`)) await call("pw_t_reset", { p_id: r.id }); }
      else if (t.dataset.remove) { const r = byId(+t.dataset.remove); if (confirm(`${r.name} aus der Liste entfernen?`)) await call("pw_t_name", { p_course: S.course, p_name: null, p_remove_id: r.id }); }
      else if (t.dataset.a === "addname") { const v = document.getElementById("newname").value.trim(); if (v.length >= 2) await call("pw_t_name", { p_course: S.course, p_name: v, p_remove_id: null }); }
      else if (t.dataset.a === "solve") {
        const people = roster().filter((r) => (S.withTests || !r.test) && !S.absent[r.id]).map((r) => r.id);
        S.pairs = solve(people); S.dirty = true; S.sel = null; render();
      } else if (t.dataset.a === "save") { await call("pw_t_save_pairs", { p_course: S.course, p_pairs: S.pairs }); S.dirty = false; loadSaved(); S.msg = "Einteilung gespeichert."; render(); }
      else if (t.dataset.a === "csv") csv();
      else if (t.dataset.a === "print") window.print();
      else if (t.dataset.who) {
        const p = +t.dataset.who;
        if (S.sel === null) S.sel = p;
        else if (S.sel === p) S.sel = null;
        else {
          const ga = S.pairs.find((g) => g.includes(S.sel)), gb = S.pairs.find((g) => g.includes(p));
          ga[ga.indexOf(S.sel)] = p; gb[gb.indexOf(p)] = S.sel; S.sel = null; S.dirty = true;
        }
        render();
      }
    } catch (e) { alert(e.message); }
  });
  $main.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.dataset.absent) { if (t.checked) delete S.absent[t.dataset.absent]; else S.absent[t.dataset.absent] = true; render(); }
    else if (t.dataset.a === "tests") { S.withTests = t.checked; render(); }
  });
  $main.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.id === "code") $main.querySelector('[data-a="login"]').click(); });

  if (S.code) rpc("pw_t_overview", { p_code: S.code }).then((d) => { S.data = d; loadSaved(); render(); }).catch(() => { store.del("code"); S.code = null; render(); });
  else render();
})();
