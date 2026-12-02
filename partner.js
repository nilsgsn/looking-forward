// Partnerwahl für die mündliche Prüfung Jg. 9: Kurs + PIN → eigener Name → Wunschjob → drei Partnerwünsche → abschicken.
// Namen kommen nur nach richtiger PIN vom Server; im Code stehen keine Namen.
(() => {
  "use strict";
  const SUPA_URL = "https://fpugcvhnaibadyecchfn.supabase.co";
  const SUPA_KEY = "sb_publishable_rLSLcAgPdRLFE5LpWN4K9Q_6w0n1xSe";
  const ERR = {
    BAD_PIN: "Wrong PIN. Look at the board and try again.",
    TOO_MANY: "Too many wrong PINs. Please wait 10 minutes or ask your teacher.",
    CLOSED: "The choice is closed at the moment. Ask your teacher.",
    BAD_COURSE: "Please choose your course.",
    ALREADY_DONE: "This name has already been sent. If this is a mistake, ask your teacher.",
    BAD_PARTNERS: "Please choose three different partners.",
    BAD_JOB: "Please choose your dream job.",
    MISSING: "Something is missing. Please check your choices."
  };
  const JOBS = window.JOBS || [];
  const S = { step: 0, course: null, pin: "", names: [], me: null, job: null, wishes: [null, null, null], busy: false, error: "" };
  const $main = document.getElementById("main");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  async function rpc(fn, args) {
    let res;
    try {
      res = await fetch(`${SUPA_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SUPA_KEY, "Content-Type": "application/json" }, body: JSON.stringify(args) });
    } catch (e) { throw new Error("No connection. Check the Wi-Fi and try again."); }
    const text = await res.text(); const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new Error("Server error. Please try again.");
    if (data && data.error) { const e = new Error(ERR[data.error] || data.error); e.code = data.error; throw e; }
    return data;
  }
  const nameOf = (id) => (S.names.find((n) => n.id === id) || {}).name || "";

  function steps() {
    return `<div class="steps">${[0, 1, 2, 3, 4].map((i) => `<span class="${i <= S.step ? "on" : ""}"></span>`).join("")}</div>`;
  }
  function err() { return S.error ? `<div class="feedback bad">${esc(S.error)}</div>` : ""; }
  function nav(back, nextLabel, nextOk) {
    return `<div class="nav">${back ? `<button class="btn alt" data-a="back">← Back</button>` : "<span></span>"}
      <button class="btn" data-a="next" ${nextOk ? "" : "disabled"}>${nextLabel}</button></div>`;
  }

  function render() {
    document.getElementById("me").textContent = S.course ? S.course + (S.me ? " · " + nameOf(S.me) : "") : "";
    let h = steps();
    if (S.step === 0) {
      h += `<div class="card"><h1>Your oral exam: choose your dream job and your partner</h1>
        <p class="muted">You choose <b>once</b>. After you send your choice, you cannot change it.</p>
        <h2>1 · Your course</h2>
        <div class="course">${["9abc", "9de"].map((c) => `<button data-course="${c}" class="${S.course === c ? "on" : ""}">${c}</button>`).join("")}</div>
        <h2>PIN (on the board)</h2>
        <input class="pin" id="pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" value="${esc(S.pin)}" placeholder="····">
        ${err()}${nav(false, S.busy ? "…" : "Next →", S.course && /^\d{4}$/.test(S.pin) && !S.busy)}</div>`;
    } else if (S.step === 1) {
      const free = S.names.filter((n) => !n.done);
      h += `<div class="card"><h2>2 · Who are you?</h2>
        <p class="muted">Choose your name. Names that have already been sent are not in the list.</p>
        ${free.length ? `<select class="big" id="me-sel"><option value="">– choose your name –</option>
          ${free.map((n) => `<option value="${n.id}" ${S.me === n.id ? "selected" : ""}>${esc(n.name)}</option>`).join("")}</select>`
        : `<div class="feedback ok">Everybody in ${esc(S.course)} has already sent their choice.</div>`}
        ${err()}${nav(true, "Next →", !!S.me)}</div>`;
    } else if (S.step === 2) {
      h += `<div class="card"><h2>3 · Your dream job</h2>
        <p class="muted">Which job do you want to talk about in your job interview?</p>
        <div class="jobs">${JOBS.map((j) => `<button data-job="${esc(j.en)}" class="${S.job === j.en ? "on" : ""}"><span class="i">${j.icon}</span><b>${esc(j.en)}</b><small>${esc(j.de)}</small></button>`).join("")}</div>
        ${err()}${nav(true, "Next →", !!S.job)}</div>`;
    } else if (S.step === 3) {
      const others = S.names.filter((n) => n.id !== S.me);
      const sel = (k) => `<div class="wish"><div class="n">${k + 1}</div><select class="big" data-wish="${k}">
          <option value="">– ${["1st", "2nd", "3rd"][k]} choice –</option>
          ${others.map((n) => {
            const taken = S.wishes.some((w, i) => i !== k && w === n.id);
            return `<option value="${n.id}" ${S.wishes[k] === n.id ? "selected" : ""} ${taken ? "disabled" : ""}>${esc(n.name)}</option>`;
          }).join("")}</select></div>`;
      h += `<div class="card"><h2>4 · Your partner wishes</h2>
        <p class="muted">Choose three people from your course you would like to do the exam with. Number 1 is your favourite.
        You will get one of them in almost all cases – but not always the first one.</p>
        ${[0, 1, 2].map(sel).join("")}
        ${err()}${nav(true, "Next →", S.wishes.every(Boolean))}</div>`;
    } else if (S.step === 4) {
      const job = JOBS.find((j) => j.en === S.job) || {};
      h += `<div class="card"><h2>5 · Check and send</h2>
        <table class="sum" style="width:100%;border-collapse:collapse">
          <tr><td>Course</td><td><b>${esc(S.course)}</b></td></tr>
          <tr><td>Your name</td><td><b>${esc(nameOf(S.me))}</b></td></tr>
          <tr><td>Dream job</td><td><b>${job.icon || ""} ${esc(S.job)}</b></td></tr>
          ${S.wishes.map((w, i) => `<tr><td>Partner wish ${i + 1}</td><td><b>${esc(nameOf(w))}</b></td></tr>`).join("")}
        </table>
        <p class="muted" style="margin-top:12px">⚠️ Is everything correct? After sending, you cannot change your choice.</p>
        ${err()}${nav(true, S.busy ? "Sending …" : "Send ✓", !S.busy)}</div>`;
    } else {
      h = `<div class="card center"><div class="big">✅</div><h1>Thank you, ${esc(nameOf(S.me))}!</h1>
        <p>Your choice has been sent. Your teacher will tell you who your partner is.</p>
        <p class="muted">Good luck with your preparation!</p>
        <button class="btn alt" data-a="restart">Next person on this iPad</button></div>`;
    }
    $main.innerHTML = h;
    const pin = document.getElementById("pin");
    if (pin) pin.addEventListener("input", () => {
      S.pin = pin.value.replace(/\D/g, "").slice(0, 4); pin.value = S.pin; S.error = "";
      const b = $main.querySelector('[data-a="next"]'); if (b) b.disabled = !(S.course && S.pin.length === 4);
    });
    const meSel = document.getElementById("me-sel");
    if (meSel) meSel.addEventListener("change", () => { S.me = +meSel.value || null; S.wishes = S.wishes.map((w) => (w === S.me ? null : w)); S.error = ""; render(); });
    $main.querySelectorAll("[data-wish]").forEach((el) => el.addEventListener("change", () => { S.wishes[+el.dataset.wish] = +el.value || null; S.error = ""; render(); }));
  }

  async function loadNames() {
    const d = await rpc("pw_names", { p_course: S.course, p_pin: S.pin });
    S.names = d.names || [];
  }

  async function next() {
    S.error = "";
    try {
      if (S.step === 0) {
        S.busy = true; render();
        await loadNames(); S.step = 1;
      } else if (S.step === 4) {
        S.busy = true; render();
        await rpc("pw_submit", { p_course: S.course, p_pin: S.pin, p_id: S.me, p_job: S.job, p_p1: S.wishes[0], p_p2: S.wishes[1], p_p3: S.wishes[2] });
        S.step = 5;
      } else {
        S.step += 1;
      }
    } catch (e) {
      S.error = e.message;
      if (e.code === "ALREADY_DONE") { try { await loadNames(); } catch (x) {} S.me = null; S.step = 1; }
    }
    S.busy = false; render(); window.scrollTo(0, 0);
  }

  $main.addEventListener("click", (ev) => {
    const t = ev.target.closest("button"); if (!t || t.disabled) return;
    if (t.dataset.course) { S.course = t.dataset.course; S.error = ""; render(); }
    else if (t.dataset.job) { S.job = t.dataset.job; S.error = ""; render(); }
    else if (t.dataset.a === "next") next();
    else if (t.dataset.a === "back") { S.error = ""; S.step = Math.max(0, S.step - 1); render(); }
    else if (t.dataset.a === "restart") {
      const course = S.course, pin = S.pin;
      Object.assign(S, { step: 0, course, pin, names: [], me: null, job: null, wishes: [null, null, null], error: "" });
      render();
    }
  });
  const pre = new URLSearchParams(location.search).get("kurs");
  if (pre === "9abc" || pre === "9de") S.course = pre;
  render();
})();
