/* Quaderno — lógica da interface. Sem dependências: roda dentro do Electron. */
(function () {
  "use strict";

  const P = window.PERCORSO1;
  const WB = window.WORKBOOKS;
  const DIZ = window.DIZIONARIO || [];
  const DECKS = window.DECKS.concat([{ id: "dizionario", unit: null, it: "Dizionario completo", pt: "Todos os verbetes do Dicionário de Falsos Cognatos",
    cards: DIZ.map((e) => [e.it, e.short, "≠ " + e.pt + (e.f ? " · falso cognato" : " · cognato enganoso")]) }]);
  const api = window.api || null; // app do PC (Electron) ou app do tablet (Android)
  const IS_ANDROID = !!(api && api.android); // app do tablet: tudo local, sem PC e sem nuvem
  const AQ = IS_ANDROID ? window.AndroidQuaderno : null;
  const IS_WEB = !api && !!window.QUADERNO_WEB; // versão de navegador: sem vídeos, conteúdo vindo do Supabase
  const Q = IS_ANDROID ? null : window.QSync || null;
  const imgUrl = (p) => (IS_WEB ? (window.CONTENT_URLS && window.CONTENT_URLS[p]) || "" : IS_ANDROID ? window.QUADERNO_DATA_URL + p : p);
  const PERSONS = ["io", "tu", "lui/lei", "noi", "voi", "loro"];

  // ───────────── Armazenamento ─────────────
  const KEY = "quaderno.v1";
  const store = load();
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
    s.ex = s.ex || {};          // exercícios: { id: { done, score, answers } }
    s.videos = s.videos || {};  // vídeos: { "u1:2": { t, watched } }
    s.cards = s.cards || {};    // flashcards: { "deck:i": { due, ivl, ease, reps } }
    s.days = s.days || {};      // dias de estudo: { "2026-11-14": minutos }
    s.pages = s.pages || {};    // páginas editáveis: { img: { v: {i: texto}, notes: [], done } }
    s.settings = Object.assign({ rate: 0.9, voice: "", name: "", theme: ["verde", "rosso", "bianco"], percorso: "p1" }, s.settings || {});
    return s;
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
  function save() { persist(); if (Q) Q.noteChange(); if (IS_ANDROID) scheduleBackup(); }
  // Android: cópia do progresso em Download/Quaderno/progresso.json (sobrevive a desinstalar o app)
  let backupTimer = null;
  function scheduleBackup() { clearTimeout(backupTimer); backupTimer = setTimeout(writeBackup, 4000); }
  function writeBackup() { clearTimeout(backupTimer); try { return api.backup(JSON.stringify(Object.assign({ savedAt: Date.now() }, store))); } catch (e) { return false; } }
  function readBackup() { try { const t = api.readBackup(); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function applyBackup(b) { ["ex", "videos", "cards", "days", "pages"].forEach((k) => (store[k] = b[k] || {})); store.settings = Object.assign(store.settings, b.settings || {}); persist(); }
  if (IS_ANDROID) {
    // app reinstalado ou dados apagados: volta sozinho com o progresso da cópia
    const empty = !Object.keys(store.ex).length && !Object.keys(store.pages).length && !Object.keys(store.cards).length && !Object.keys(store.days).length;
    if (empty) { const b = readBackup(); if (b) applyBackup(b); }
    document.addEventListener("visibilitychange", () => { if (document.hidden) writeBackup(); });
  }
  function today() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function markStudy() { const t = today(); store.days[t] = (store.days[t] || 0) + 1; save(); }

  // ───────────── Utilidades ─────────────
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "html") n.innerHTML = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return n;
  }
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V21H3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 21v-6h5v6" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    cards: '<rect x="3" y="6" width="14" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 3h12a2 2 0 0 1 2 2v13" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    gear: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
    check: '<path d="M4.5 12.5 9.5 17.5 19.5 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    speak: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    pdf: '<path d="M6 2.5h8l5 5V21.5H6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 2.5v5h5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="4" cy="6" r="1.3" fill="currentColor"/><circle cx="4" cy="12" r="1.3" fill="currentColor"/><circle cx="4" cy="18" r="1.3" fill="currentColor"/>',
    sync: '<path d="M20 11a8 8 0 0 0-14.3-4.9M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9M20 20v-4h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    book: '<path d="M4 4.5h6a2 2 0 0 1 2 2V20a1.6 1.6 0 0 0-1.6-1.6H4z M20 4.5h-6a2 2 0 0 0-2 2V20a1.6 1.6 0 0 1 1.6-1.6H20z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    shelf: '<path d="M4 3.5h3.5v16H4zM9.5 3.5H13v16H9.5zM15 4.6l3.3-.9 3.9 15-3.3.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M2.5 21h19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    plus: '<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 14h9l1-14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    out: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    redo: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function icon(name) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.innerHTML = ICONS[name]; return s; }
  function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2200); }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // Comparação de respostas: ignora maiúsculas, espaços extras, pontuação final e tipo de apóstrofo.
  function norm(s) {
    return String(s || "").normalize("NFC").toLowerCase()
      .replace(/[’‘`´]/g, "'").replace(/\s*'\s*/g, "'")
      .replace(/[.!?¡¿,;:]+$/g, "").replace(/^[\s"“”]+|[\s"“”]+$/g, "").replace(/\s+/g, " ").trim();
  }
  function noAccent(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  // Retorna "ok", "near" (certo, mas falta/sobra acento) ou "bad".
  function grade(input, answers, prefix) {
    const i = norm(input);
    if (!i) return "bad";
    for (const a of answers) {
      const cands = [norm(a)];
      if (prefix) cands.push(norm(prefix + a));
      for (const c of cands) {
        if (i === c) return "ok";
        if (noAccent(i) === noAccent(c)) return "near";
      }
    }
    return "bad";
  }

  // ───────────── Voz (pronúncia) ─────────────
  let voices = [];
  function loadVoices() { voices = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^it/i.test(v.lang)); }
  if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = () => { loadVoices(); }; }
  function hasVoice() { return IS_ANDROID ? AQ.ttsReady() : voices.length > 0; }
  function speak(text) {
    if (IS_ANDROID) {
      if (!AQ.ttsReady()) { toast("Instale a voz em italiano para ouvir a pronúncia (veja Ajustes)."); return; }
      AQ.speak(String(text).replace(/·/g, ""), store.settings.rate || 0.9); return;
    }
    if (!window.speechSynthesis) return;
    if (!hasVoice()) { toast("Instale uma voz italiana no Windows para ouvir a pronúncia (veja Ajustes)."); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/·/g, ""));
    u.lang = "it-IT";
    u.rate = store.settings.rate || 0.9;
    const v = voices.find((x) => x.name === store.settings.voice) || voices[0];
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
  function speakBtn(text, label) {
    return h("button", { class: "icon-btn", title: "Ouvir", "aria-label": label || "Ouvir pronúncia", onclick: (e) => { e.stopPropagation(); speak(text); } }, icon("speak"));
  }

  // ───────────── Curso no disco ─────────────
  let course = { ok: false, percorsi: {}, extra: {} };
  async function scanCourse() {
    if (!api) { course = { ok: false, reason: IS_WEB ? "web" : "preview", percorsi: {}, extra: {} }; return; }
    try { course = await api.scan(); } catch (e) { course = { ok: false, reason: "error", percorsi: {}, extra: {} }; }
  }

  // Modelo do curso: Percorso 1 com exercícios interativos; Percorsi 2–5 com as páginas editáveis do caderno.
  const COURSE = [Object.assign({ n: 1, curated: true }, P, { units: P.units.slice() })].concat(WB.percorsi.map((pc) => Object.assign({}, pc, { units: pc.units.slice() })));
  COURSE.forEach((pc) => pc.units.forEach((u) => { u.percorso = pc; u.kind = pc.curated ? "ex" : "pages"; }));
  const p4 = COURSE.find((p) => p.id === "p4");
  if (p4) p4.units.push({ id: "ux", n: "Extra", it: "Passato prossimo (parte 2)", pt: "Aula extra sobre o passato prossimo", about: "Dois vídeos extras, sem caderno.", extraFolder: "Unità Extra Passato Prossimo", pages: [], percorso: p4, kind: "pages" });
  const ALL_UNITS = COURSE.flatMap((pc) => pc.units);
  const unitById = (id) => ALL_UNITS.find((u) => u.id === id);
  const percById = (id) => COURSE.find((p) => p.id === id) || COURSE[0];

  function videosOf(unit) {
    if (unit.extraFolder) { const k = Object.keys(course.extra || {}).find((x) => x.toLowerCase().includes("extra")); return k ? course.extra[k] : []; }
    const pc = course.percorsi && course.percorsi[unit.percorso.folder];
    return (pc && pc.units[unit.folder]) || [];
  }
  function videoCount(unit) {
    const v = videosOf(unit).length;
    const maxEx = unit.kind === "ex" ? Math.max(0, ...unit.exercises.map((e) => e.afterVideo || 0)) : Math.max(0, ...unit.pages.flatMap((p) => p.videos || []));
    return Math.max(v, maxEx, unit.extraFolder ? 2 : 0);
  }
  function unitLabel(u) { return u.n === "Extra" ? "Unità extra" : "Unità " + u.n; }

  // ───────────── Progresso ─────────────
  const isDone = (ex) => !!(store.ex[ex.id] && store.ex[ex.id].done);
  const pageDone = (pg) => !!(store.pages[pg.img] && store.pages[pg.img].done);
  const vKey = (unit, n) => unit.id + ":" + n;
  const watched = (unit, n) => !!(store.videos[vKey(unit, n)] && store.videos[vKey(unit, n)].watched);
  function unitItems(unit) { return unit.kind === "ex" ? unit.exercises : unit.pages; }
  function itemDone(unit, it) { return unit.kind === "ex" ? isDone(it) : pageDone(it); }
  function unitProgress(unit) {
    const nv = videoCount(unit); const items = unitItems(unit);
    let done = 0; const total = nv + items.length;
    for (let i = 1; i <= nv; i++) if (watched(unit, i)) done++;
    for (const it of items) if (itemDone(unit, it)) done++;
    return total ? done / total : 0;
  }
  function percProgress(pc) { const us = pc.units; return us.reduce((s, u) => s + unitProgress(u), 0) / us.length; }
  function nextStep() {
    for (const unit of ALL_UNITS) {
      const nv = videoCount(unit);
      for (let v = 1; v <= nv; v++) {
        if (!watched(unit, v) && !IS_WEB) return { unit, video: v, kind: "video" };
        if (unit.kind === "ex") { const ex = unit.exercises.find((e) => e.afterVideo === v && !isDone(e)); if (ex) return { unit, video: v, ex, kind: "ex" }; }
        else { const pg = unit.pages.find((p) => p.videos.includes(v) && !pageDone(p)); if (pg) return { unit, video: v, page: pg, kind: "page" }; }
      }
      if (unit.kind === "ex") { const left = unit.exercises.find((e) => !isDone(e)); if (left) return { unit, video: left.afterVideo, ex: left, kind: "ex" }; }
      else { const pg = unit.pages.find((p) => !pageDone(p)); if (pg) return { unit, video: pg.videos[0] || 1, page: pg, kind: "page" }; }
    }
    return null;
  }
  function streak() {
    let n = 0; const d = new Date();
    if (!store.days[today()]) d.setDate(d.getDate() - 1);
    for (;;) {
      const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      if (!store.days[k]) break; n++; d.setDate(d.getDate() - 1);
    }
    return n;
  }

  // ───────────── Repetição espaçada ─────────────
  const DAY = 86400000;
  const cKey = (deck, i) => deck.id + ":" + i;
  function deckStats(deck) {
    const now = Date.now(); let due = 0, learned = 0, fresh = 0;
    deck.cards.forEach((_, i) => {
      const c = store.cards[cKey(deck, i)];
      if (!c) fresh++; else { if (c.reps > 0) learned++; if (c.due <= now) due++; }
    });
    return { due, learned, fresh, total: deck.cards.length };
  }
  function totalDue() { return DECKS.reduce((s, d) => s + deckStats(d).due, 0); }
  function schedule(c, g) { // g: 0 de novo, 1 difícil, 2 bom, 3 fácil
    c = Object.assign({ ivl: 0, ease: 2.5, reps: 0 }, c);
    if (g === 0) { c.reps = 0; c.ivl = 0; c.ease = Math.max(1.3, c.ease - 0.2); c.due = Date.now() + 60 * 1000; return c; }
    if (c.reps === 0) c.ivl = g === 1 ? 0.5 : g === 2 ? 1 : 3;
    else if (c.reps === 1) c.ivl = g === 1 ? 1.5 : g === 2 ? 3 : 6;
    else c.ivl = c.ivl * (g === 1 ? 1.2 : g === 2 ? c.ease : c.ease * 1.3);
    if (g === 1) c.ease = Math.max(1.3, c.ease - 0.15);
    if (g === 3) c.ease += 0.15;
    c.reps++; c.due = Date.now() + c.ivl * DAY;
    return c;
  }
  function fmtIvl(d) { if (d < 0.01) return "1 min"; if (d < 1) return "12 h"; if (d < 30) return Math.round(d) + " d"; return Math.round(d / 30) + " m"; }

  // ───────────── Tema (cores da Itália) ─────────────
  const COLORS = {
    verde: { name: "Verde", base: "#008C45", on: "#FFFFFF", hover: "#007A3C", muted: "rgba(255,255,255,.76)", soft: "#E3F1E8", line: "#008C45", dark: true },
    bianco: { name: "Branco", base: "#FFFFFF", on: "#1D2620", hover: "#EEF1EC", muted: "#5E6862", soft: "#F2F4F1", line: "#8E9990", dark: false },
    rosso: { name: "Vermelho", base: "#CD212A", on: "#FFFFFF", hover: "#B21C24", muted: "rgba(255,255,255,.78)", soft: "#FBE6E7", line: "#CD212A", dark: true }
  };
  const ROLE_NAMES = ["Principal", "Secundária", "Terciária"];
  function applyTheme() {
    const [a, b, c] = store.settings.theme.map((k) => COLORS[k]);
    const r = document.documentElement.style;
    r.setProperty("--c1", a.base); r.setProperty("--c1-on", a.on);
    r.setProperty("--c1-hover", a.dark ? "rgba(255,255,255,.12)" : "#EEF1EC");
    r.setProperty("--c1-active", a.dark ? "rgba(255,255,255,.22)" : "#E2E8E0");
    r.setProperty("--c1-muted", a.muted); r.setProperty("--c1-border", a.dark ? "transparent" : "#DCE1DA");
    r.setProperty("--c1-grid", a.dark ? "rgba(255,255,255,.09)" : "rgba(29,38,32,.06)");
    r.setProperty("--c2", b.base); r.setProperty("--c2-on", b.on); r.setProperty("--c2-hover", b.hover);
    r.setProperty("--c2-border", b.dark ? b.base : "#C9D0C9"); r.setProperty("--c2-soft", b.soft);
    r.setProperty("--c3", c.base); r.setProperty("--c3-on", c.on); r.setProperty("--c3-line", c.line); r.setProperty("--c3-soft", c.soft);
    const sig = b.dark ? b : c; // cor de destaque: a secundária, ou a terciária quando a secundária é o branco
    r.setProperty("--signal", sig.base); r.setProperty("--signal-soft", sig.soft);
  }
  function brandMark() {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 36 36"); s.setAttribute("class", "brand-mark"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<defs><pattern id="bmg" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M6 0H0V6" fill="none" stroke="#C9D3CB" stroke-width=".6"/></pattern><clipPath id="bmc"><rect width="36" height="36" rx="8"/></clipPath></defs><g clip-path="url(#bmc)"><rect width="36" height="36" fill="#FBFCFA"/><rect width="36" height="36" fill="url(#bmg)"/></g><g transform="translate(6 10)"><rect width="8.2" height="16" rx="1.5" fill="#008C45"/><rect x="8" width="8.2" height="16" fill="#F4F5F0" stroke="#DADFD8" stroke-width=".4"/><rect x="15.8" width="8.2" height="16" rx="1.5" fill="#CD212A"/></g>';
    return s;
  }

  // ───────────── Navegação ─────────────
  let route = location.hash === "#livros" ? { name: "livros" } : { name: "home" };
  if (location.hash) window.history.replaceState(null, "", location.pathname + location.search);
  const routeStack = []; // para o botão Voltar do Android
  function go(r, back) {
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (IS_ANDROID) AQ.stopSpeaking();
    if (!back && JSON.stringify(r) !== JSON.stringify(route)) { routeStack.push(route); if (routeStack.length > 60) routeStack.shift(); }
    route = r; render();
    const m = document.getElementById("main");
    if (!r.keepScroll) m.scrollTop = 0;
    m.focus({ preventScroll: true });
  }

  window.__quadernoBack = () => {
    const open = document.querySelector(".modal-backdrop, .drawer.open, .tree.open");
    if (open) { open.classList.remove("open"); if (open.classList.contains("modal-backdrop")) open.remove(); return true; }
    if (routeStack.length) { const r = routeStack.pop(); go(Object.assign({}, r, { keepScroll: false }), true); return true; }
    if (route.name !== "home") { go({ name: "home" }, true); return true; }
    return false; // na tela Hoje, o Voltar sai do app
  };

  function ringSvg(pr, label) {
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ring.setAttribute("viewBox", "0 0 22 22"); ring.setAttribute("class", "num");
    const C = 2 * Math.PI * 9;
    ring.innerHTML = `<circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" opacity=".28" stroke-width="2.5"/><circle class="ring" style="transform-origin:center" cx="11" cy="11" r="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="${C * pr} ${C}" stroke-linecap="round" opacity="${pr > 0 ? 1 : 0}"/><text x="11" y="14.6" text-anchor="middle" font-size="${String(label).length > 1 ? 8 : 10}" font-family="Inter" font-weight="600" fill="currentColor">${label}</text>`;
    return ring;
  }

  function renderNav() {
    const brand = document.querySelector(".brand");
    if (!brand.querySelector(".brand-mark")) { brand.querySelector("svg") && brand.querySelector("svg").remove(); brand.prepend(brandMark()); }
    const nav = document.getElementById("nav"); nav.innerHTML = "";
    const item = (label, ic, r, active, count) => h("button", { class: "nav-item" + (active ? " active" : ""), onclick: () => go(r) }, icon(ic), label, count ? h("span", { class: "count" }, count) : null);
    nav.append(item("Hoje", "home", { name: "home" }, route.name === "home"));
    const curUnit = (route.name === "unit" || route.name === "lesson") ? unitById(route.unit) : null;
    if (curUnit && curUnit.percorso.id !== store.settings.percorso) { store.settings.percorso = curUnit.percorso.id; save(); }
    const pc = percById(store.settings.percorso);
    const sw = h("span", { class: "perc-switch", role: "group", "aria-label": "Escolher percorso" });
    COURSE.forEach((p) => sw.append(h("button", { class: p === pc ? "active" : "", title: p.it, "aria-label": p.it, onclick: () => { store.settings.percorso = p.id; save(); renderNav(); } }, p.n)));
    nav.append(h("div", { class: "nav-group" }, h("span", null, "Percorso " + pc.n), sw));
    for (const u of pc.units) {
      const active = curUnit === u;
      nav.append(h("button", { class: "nav-item nav-unit" + (active ? " active" : ""), onclick: () => go({ name: "unit", unit: u.id }) }, ringSvg(unitProgress(u), u.n === "Extra" ? "+" : u.n),
        h("span", { class: "label" }, h("span", null, unitLabel(u)), h("small", null, u.pt))));
    }
    nav.append(h("div", { class: "nav-group" }, "Praticar"));
    nav.append(item("Caderno de questões", "book", { name: "caderno" }, route.name === "caderno"));
    if (HAS_BOOKS) nav.append(item("Livros", "shelf", { name: "livros" }, route.name === "livros"));
    const due = totalDue();
    nav.append(item("Flashcards", "cards", { name: "decks" }, route.name === "decks" || route.name === "review", due || null));
    nav.append(item("Progresso", "chart", { name: "progress" }, route.name === "progress"));
    nav.append(item("Ajustes", "gear", { name: "settings" }, route.name === "settings"));
    const foot = document.getElementById("sidebar-foot");
    const s = streak();
    foot.innerHTML = "";
    foot.append(h("div", null, s ? (s === 1 ? "1 dia seguido de estudo" : s + " dias seguidos de estudo") : "Estude hoje para começar uma sequência"));
    if (Q) foot.append(syncLine());
    renderBottomNav();
  }

  // Linha de status da sincronização (rodapé da barra lateral e Ajustes)
  function syncText() {
    if (!Q) return "";
    const st = Q.status;
    if (!Q.session) return IS_WEB ? "" : "Sincronização desligada";
    if (st.state === "syncing") return "Sincronizando…";
    if (st.state === "error") return st.error && /conexão/.test(st.error) ? "Sem internet: as mudanças ficam guardadas" : "Erro ao sincronizar";
    if (st.at) { const d = new Date(st.at); return "Sincronizado às " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
    return "Sincronizado";
  }
  function syncLine() {
    return h("button", { class: "sync-line", title: Q && Q.status.error ? Q.status.error : "Sincronizar agora", onclick: () => { if (Q && Q.session) Q.syncNow(); else go({ name: "settings" }); } },
      h("i", { class: "sync-dot " + (Q.session ? Q.status.state : "off") }), syncText());
  }
  if (Q) Q.onStatus(() => { const f = document.querySelector(".sync-line"); if (f) f.replaceWith(syncLine()); const a = document.querySelector(".acct-status"); if (a) a.textContent = syncText(); });

  // Barra inferior (tablet em pé e telas estreitas)
  function renderBottomNav() {
    const bar = document.getElementById("bottom-nav"); if (!bar) return;
    bar.innerHTML = "";
    const it = (label, ic, r, active, count) => bar.append(h("button", { class: active ? "active" : "", onclick: () => go(r), "aria-label": label }, icon(ic), h("span", null, label), count ? h("b", null, count) : null));
    it("Hoje", "home", { name: "home" }, route.name === "home");
    it("Curso", "list", { name: "curso" }, ["curso", "unit", "lesson"].includes(route.name));
    it("Caderno", "book", { name: "caderno" }, route.name === "caderno");
    if (HAS_BOOKS) it("Livros", "shelf", { name: "livros" }, route.name === "livros");
    it("Flashcards", "cards", { name: "decks" }, route.name === "decks" || route.name === "review", totalDue() || null);
    it("Ajustes", "gear", { name: "settings" }, route.name === "settings" || route.name === "progress");
  }

  function render() {
    applyTheme();
    renderNav();
    const main = document.getElementById("main"); main.innerHTML = "";
    const views = { home: viewHome, curso: viewCurso, unit: viewUnit, lesson: viewLesson, caderno: viewCaderno, livros: viewLivros, decks: viewDecks, review: viewReview, progress: viewProgress, settings: viewSettings };
    main.append((views[route.name] || viewHome)());
  }

  function greeting() { const hr = new Date().getHours(); return hr < 12 ? "Buongiorno" : hr < 18 ? "Buon pomeriggio" : "Buonasera"; }

  function courseNotice() {
    if (course.ok || course.reason === "preview" || course.reason === "web") return null;
    return h("div", { class: "notice" },
      h("b", null, "Não encontrei os vídeos do curso. "),
      "Os exercícios funcionam normalmente. Para assistir às aulas aqui, aponte a pasta ",
      h("i", null, "I'italiano Essenziale"), " em ",
      h("button", { class: "btn-ghost btn", onclick: () => go({ name: "settings" }) }, "Ajustes"), ".");
  }

  // ───────────── Hoje ─────────────
  function viewHome() {
    const page = h("div", { class: "page" });
    const n = nextStep();
    const exTotal = ALL_UNITS.reduce((s, u) => s + unitItems(u).length, 0);
    const exDone = ALL_UNITS.reduce((s, u) => s + unitItems(u).filter((it) => itemDone(u, it)).length, 0);
    const learned = DECKS.reduce((s, d) => s + deckStats(d).learned, 0);
    const name = store.settings.name ? ", " + store.settings.name : "";
    page.append(h("section", { class: "hello" },
      h("div", null, h("h1", null, greeting() + name + "."), h("p", null, "Curso L'italiano essenziale do Percorso 1 ao 5, com o caderno de cada aula. Para praticar mais, o Caderno de questões traz também o Dire, Fare, Partire! e os falsos cognatos.")),
      h("div", { class: "stats" },
        h("div", { class: "stat" }, h("b", null, streak()), h("span", null, "dias seguidos")),
        h("div", { class: "stat" }, h("b", null, totalDue()), h("span", null, "cartas para revisar")),
        h("div", { class: "stat" }, h("b", null, exDone + "/" + exTotal), h("span", null, "exercícios e páginas")),
        h("div", { class: "stat" }, h("b", null, learned), h("span", null, "palavras estudadas")))));
    const notice = courseNotice(); if (notice) page.append(notice);

    if (n) {
      const vids = videosOf(n.unit);
      const title = n.kind === "video" ? ("Assista ao vídeo " + n.video + " da " + unitLabel(n.unit))
        : n.kind === "ex" ? ("Exercício " + n.ex.n + ": " + n.ex.title)
        : ("Caderno da " + unitLabel(n.unit) + ", página " + n.page.p);
      const sub = n.kind === "video" ? (vids[n.video - 1] ? vids[n.video - 1].name : n.unit.it) : (n.unit.percorso.it + " · " + unitLabel(n.unit) + " · " + n.unit.it);
      page.append(h("section", { class: "next" },
        h("div", null, h("div", { class: "kicker" }, n.kind === "video" ? "Próxima aula" : "Próximo exercício"), h("h2", null, title), h("p", null, sub)),
        h("button", { class: "btn btn-primary", onclick: () => go({ name: "lesson", unit: n.unit.id, video: n.video, ex: n.ex ? n.ex.id : null, page: n.page ? n.page.img : null }) }, n.kind === "video" ? "Assistir" : "Fazer agora")));
    } else {
      page.append(h("section", { class: "next" }, h("div", null, h("div", { class: "kicker" }, "Curso completo"), h("h2", null, "Complimenti! Você terminou o L'italiano essenziale."), h("p", null, "Continue com o Dire, Fare, Partire! no Caderno de questões e com os flashcards."))));
    }

    const pc = n ? n.unit.percorso : percById(store.settings.percorso);
    page.append(h("div", { class: "section-title" }, h("h2", null, pc.it), h("span", { class: "muted small" }, pc.pt)));
    const path = h("div", { class: "path", style: "grid-template-columns:repeat(" + pc.units.length + ",1fr)" });
    for (const u of pc.units) {
      const pr = unitProgress(u);
      path.append(h("button", { class: "path-unit", onclick: () => go({ name: "unit", unit: u.id }) },
        h("span", { class: "u" }, unitLabel(u)), h("span", { class: "t" }, u.it), h("span", { class: "d" }, u.about || u.pt),
        h("div", { class: "bar" + (pr >= 1 ? " done" : "") }, h("i", { style: "width:" + Math.round(pr * 100) + "%" }))));
    }
    page.append(path);

    const mini = h("div", { class: "decks-mini" });
    DECKS.slice(0, 3).forEach((d) => mini.append(deckTile(d)));
    page.append(h("div", { class: "section-title", style: "margin-top:40px" }, h("h2", null, "Flashcards"), h("button", { class: "btn btn-ghost", onclick: () => go({ name: "decks" }) }, "Ver todos os baralhos")));
    page.append(mini);
    return page;
  }

  // ───────────── Curso (lista para o tablet) ─────────────
  function viewCurso() {
    const page = h("div", { class: "page" });
    page.append(h("div", { class: "unit-head" }, h("div", null, h("h1", null, "L'italiano essenziale"), h("p", null, IS_WEB ? "Os exercícios e o caderno de cada unidade. As videoaulas ficam no app do PC." : "Escolha uma unidade."))));
    COURSE.forEach((pc) => {
      page.append(h("div", { class: "section-title", style: "margin-top:26px" }, h("h2", null, pc.it), h("span", { class: "muted small" }, pc.pt)));
      const path = h("div", { class: "path path-wrap" });
      pc.units.forEach((u) => {
        const pr = unitProgress(u);
        path.append(h("button", { class: "path-unit", onclick: () => go({ name: "unit", unit: u.id }) },
          h("span", { class: "u" }, unitLabel(u)), h("span", { class: "t" }, u.it), h("span", { class: "d" }, u.pt),
          h("div", { class: "bar" + (pr >= 1 ? " done" : "") }, h("i", { style: "width:" + Math.round(pr * 100) + "%" }))));
      });
      page.append(path);
    });
    return page;
  }

  // ───────────── Unità ─────────────
  function viewUnit() {
    const u = unitById(route.unit); const tab = route.tab || "steps";
    const page = h("div", { class: "page" });
    const pr = unitProgress(u);
    const wbPath = course.percorsi && course.percorsi[u.percorso.folder] && course.percorsi[u.percorso.folder].workbook;
    page.append(h("div", { class: "unit-head" },
      h("div", null, h("div", { class: "u" }, u.percorso.it + " · " + unitLabel(u)), h("h1", null, u.it), h("p", null, u.pt + (u.about ? (/[?!.]$/.test(u.pt) ? " " : ". ") + u.about : ""))),
      h("div", { class: "row" },
        wbPath && api && (u.kind === "ex" || u.pages.length) ? h("button", { class: "btn", onclick: () => api.openFile(wbPath) }, icon("pdf"), "Abrir caderno em PDF") : null,
        h("span", { class: "muted small" }, Math.round(pr * 100) + "% concluído"))));
    const notice = courseNotice(); if (notice) page.append(notice);

    if (u.kind === "ex") {
      const tabs = h("div", { class: "tabs", role: "tablist" });
      [["steps", "Aulas e exercícios"], ["notes", "Resumo de gramática"]].forEach(([k, l]) =>
        tabs.append(h("button", { class: "tab" + (tab === k ? " active" : ""), role: "tab", "aria-selected": tab === k ? "true" : "false", onclick: () => go({ name: "unit", unit: u.id, tab: k }) }, l)));
      page.append(tabs);
      if (tab === "notes") {
        const g = h("div", { class: "notes" });
        u.notes.forEach((n) => g.append(h("div", { class: "note" }, h("h3", null, n.title), h("div", { html: n.body }))));
        page.append(g);
        return page;
      }
    } else page.append(h("div", { style: "height:22px" }));

    const steps = h("div", { class: "steps" });
    const vids = videosOf(u); const nv = videoCount(u);
    if (!nv) steps.append(h("p", { class: "muted" }, IS_WEB ? "Esta unidade não tem exercícios." : "Nenhum vídeo encontrado para esta unidade."));
    for (let v = 1; v <= nv; v++) {
      const vid = vids[v - 1]; const w = watched(u, v);
      const items = u.kind === "ex" ? u.exercises.filter((e) => e.afterVideo === v) : u.pages.filter((p) => p.videos.includes(v));
      const doneN = items.filter((it) => itemDone(u, it)).length;
      steps.append(h("div", { class: "video-row" },
        h("button", { class: "play" + (w ? " watched" : "") + (IS_WEB ? " web" : ""), "aria-label": (IS_WEB ? "Abrir exercícios da aula " : "Assistir vídeo ") + v, onclick: () => go({ name: "lesson", unit: u.id, video: v }) }, icon(w ? "check" : IS_WEB ? "book" : "play")),
        h("div", null, h("h3", null, (IS_WEB ? "Aula " : "Vídeo ") + v), h("div", { class: "sub" }, IS_WEB ? (w ? "Vídeo assistido no PC" : "O vídeo desta aula fica no app do PC") : vid ? vid.name : "Arquivo de vídeo não encontrado")),
        h("span", { class: "muted small" }, items.length ? doneN + " de " + items.length + (u.kind === "ex" ? " exercícios" : (items.length === 1 ? " página" : " páginas")) : "sem exercícios no caderno")));
      if (items.length) {
        const list = h("div", { class: "ex-list" });
        items.forEach((it) => {
          if (u.kind === "ex") {
            const st = store.ex[it.id];
            list.append(h("button", { class: "ex-row", onclick: () => go({ name: "lesson", unit: u.id, video: v, ex: it.id }) },
              h("span", { class: "dot" + (st && st.done ? " done" : st ? " part" : "") }), h("span", { class: "n" }, it.n ? "Ex. " + it.n : ""),
              h("span", { class: "t" }, it.title), h("span", { class: "k" }, st && st.score != null ? Math.round(st.score * 100) + "%" : TYPE_LABEL[it.type] || "")));
          } else {
            const exs = it.ex.length ? it.ex.map((e) => e.n).join(", ") : "continuação";
            list.append(h("button", { class: "ex-row", onclick: () => go({ name: "lesson", unit: u.id, video: v, page: it.img }) },
              h("span", { class: "dot" + (pageDone(it) ? " done" : store.pages[it.img] ? " part" : "") }), h("span", { class: "n" }, "Pág. " + it.p),
              h("span", { class: "t" }, it.ex.length ? "Exercícios " + exs + (it.ex[0].title ? " — " + it.ex[0].title.slice(0, 60) : "") : "Continuação do exercício anterior"), h("span", { class: "k" }, "editável")));
          }
        });
        steps.append(list);
      }
    }
    page.append(steps);
    return page;
  }
  const TYPE_LABEL = { fill: "completar", choice: "escolher", match: "ligar", stress: "sílaba forte", spell: "soletrar", conj: "conjugar", transform: "transformar", translate: "traduzir", multi: "achar erros", read: "ler em voz alta", listen: "escuta", info: "leitura", open: "escrever", gaps: "escuta", pick: "escuta", dictation: "ditado", quiz: "quiz" };

  // ───────────── Aula: vídeo + caderno ─────────────
  // ───────────── Vídeo + exercícios da unidade ─────────────
  // O mesmo vídeo continua tocando quando a tela é redesenhada: dá para trocar de exercício ouvindo o áudio.
  let live = null; // { key, el }
  function videoEl(u, v) {
    const vid = videosOf(u)[v - 1]; if (!vid) return null;
    const k = vKey(u, v);
    if (live && live.key === k) return live.el;
    if (live) { try { live.el.pause(); } catch (e) {} }
    const video = h("video", { controls: true, preload: "metadata", playsinline: true, src: vid.url });
    const st = store.videos[k] || {};
    video.addEventListener("loadedmetadata", () => { if (st.t && st.t < video.duration - 5) video.currentTime = st.t; });
    let last = 0;
    const keep = () => { const rec = store.videos[k] || {}; rec.t = video.currentTime; store.videos[k] = rec; save(); };
    video.addEventListener("timeupdate", () => {
      const now = Date.now(); if (now - last < 4000) return; last = now;
      const rec = store.videos[k] || {}; rec.t = video.currentTime;
      if (video.duration && video.currentTime / video.duration > 0.9 && !rec.watched) { rec.watched = true; markStudy(); toast("Vídeo marcado como assistido"); renderNav(); }
      store.videos[k] = rec; save();
    });
    video.addEventListener("pause", keep);
    live = { key: k, el: video };
    return video;
  }
  const livePlaying = (u) => !!(live && live.key.startsWith(u.id + ":") && !live.el.paused && document.body.contains(live.el));
  const vWord = IS_WEB ? "Aula " : "Vídeo ";

  // Painel do vídeo: player, troca de vídeo e "já assisti". compact = cartão horizontal (Caderno).
  function videoPanel(u, v, onVideo, opts) {
    opts = opts || {};
    const vnav = h("div", { class: "vnav" });
    for (let i = 1; i <= videoCount(u); i++) vnav.append(h("button", { class: "vchip" + (i === v ? " active" : "") + (watched(u, i) ? " watched" : ""), onclick: () => onVideo(i) }, vWord + i));
    const wbtn = h("label", { class: "check small" },
      h("input", { type: "checkbox", checked: watched(u, v), onchange: (e) => { const k = vKey(u, v); const r = store.videos[k] || {}; r.watched = e.target.checked; store.videos[k] = r; if (r.watched) markStudy(); save(); renderNav(); } }),
      IS_WEB ? "Já assisti ao vídeo desta aula no PC" : "Já assisti a este vídeo");
    if (IS_WEB) return h("div", { class: "player-web" + (opts.compact ? " vbox-web" : "") }, vnav, wbtn);
    const vid = videosOf(u)[v - 1];
    const media = videoEl(u, v) || h("div", { class: "empty-video" }, h("div", null, h("b", null, "Vídeo " + v + " não encontrado."), h("br"), "Confira a pasta do curso em Ajustes."));
    const info = h("div", { class: "vinfo" }, h("h2", null, "Vídeo " + v), vid ? h("div", { class: "muted small" }, vid.name) : null,
      opts.hint ? h("p", { class: "vhint" }, icon("speak"), h("span", null, opts.hint, opts.other ? h("button", { class: "linkish", onclick: opts.other.go }, opts.other.label) : null)) : null, vnav, wbtn);
    return h("div", { class: opts.compact ? "vbox" : "player" }, h("div", { class: "vmedia" }, media), info);
  }
  // Onde está o áudio de um exercício (os áudios ficam no fim do vídeo; a correção, no começo do seguinte)
  function audioHint(ex) {
    if (!ex || !ex.instr) return "";
    const t = ex.instr.replace(/<[^>]+>/g, "");
    const m = t.match(/[áa]udio\s*(\d+)[^.]*?v[íi]deo\s*(\d+)/i);
    if (m) return "Este exercício usa o áudio " + m[1] + ", no final do vídeo " + m[2] + ".";
    if (/[áa]udio|ouça|leitura do professor|compare/i.test(t)) return "Este exercício usa o áudio do final do vídeo " + (ex.afterVideo || 1) + ".";
    return "";
  }
  // Abas de todos os exercícios da unidade, agrupados pelo vídeo a que pertencem
  function exerciseTabs(u, exs, cur, pick) {
    const tabs = h("div", { class: "ex-tabs grouped" });
    const vids = [...new Set(exs.map((e) => e.afterVideo || 0))];
    vids.forEach((vv) => {
      const g = h("div", { class: "ex-group" }, h("span", { class: "ex-group-label" }, vv ? vWord + vv : "Extra"));
      exs.filter((e) => (e.afterVideo || 0) === vv).forEach((e) => g.append(h("button", { class: "ex-tab" + (e === cur ? " active" : ""), onclick: () => pick(e) },
        h("span", { class: "dot" + (isDone(e) ? " done" : "") }), e.n ? "Ex. " + e.n : e.title)));
      tabs.append(g);
    });
    return tabs;
  }
  // Exercícios interativos da unidade (Percorso 1) com o vídeo junto. mk(patch) monta a rota da tela atual.
  function unitStudy(u, r, mk, compact) {
    const exs = u.exercises;
    const firstOf = (vv) => exs.find((e) => e.afterVideo === vv && !isDone(e)) || exs.find((e) => e.afterVideo === vv);
    const cur = exs.find((e) => e.id === r.ex) || (r.video && firstOf(r.video)) || exs.find((e) => !isDone(e) && e.type !== "info") || exs[0];
    const v = r.video || cur.afterVideo || 1;
    // ao trocar de exercício, o vídeo acompanha — a não ser que esteja tocando
    const pickEx = (e) => go(mk({ ex: e.id, video: livePlaying(u) ? v : e.afterVideo || v }));
    const pickVideo = (i) => { const e = firstOf(i); go(mk({ video: i, ex: e ? e.id : cur.id })); };
    const ev = cur.afterVideo || v;
    const panel = videoPanel(u, v, pickVideo, { compact, hint: audioHint(cur), other: ev !== v ? { label: "Trocar para o vídeo " + ev, go: () => go(mk({ ex: cur.id, video: ev })) } : null });
    const i = exs.indexOf(cur); const nx = exs[i + 1];
    const sheet = renderExercise(cur, {
      next: nx ? () => pickEx(nx) : null,
      nextLabel: nx ? (nx.afterVideo !== cur.afterVideo ? "Próximo: " + vWord.toLowerCase() + nx.afterVideo : "Próximo exercício") : "Continuar",
      redo: () => go(mk({ ex: cur.id, video: v, _r: Math.random() }))
    });
    return { panel, tabs: exerciseTabs(u, exs, cur, pickEx), sheet };
  }

  function viewLesson() {
    const u = unitById(route.unit); const v = route.video || 1;
    const page = h("div", { class: "page page-wide" });
    const mk = (p) => Object.assign({ name: "lesson", unit: u.id, keepScroll: true }, p);
    const wrap = h("div", { class: "lesson" + (IS_WEB ? " no-video" : "") });
    if (u.kind === "ex") {
      const st = unitStudy(u, route, mk, false);
      const vv = route.video || (u.exercises.find((e) => e.id === route.ex) || {}).afterVideo || v;
      page.append(h("div", { class: "crumbs" }, h("button", { onclick: () => go({ name: "unit", unit: u.id }) }, unitLabel(u) + " · " + u.it), h("span", null, "›"), h("span", null, vWord + vv)));
      wrap.append(st.panel, h("div", null, st.tabs, st.sheet));
    } else {
      page.append(h("div", { class: "crumbs" }, h("button", { onclick: () => go({ name: "unit", unit: u.id }) }, unitLabel(u) + " · " + u.it), h("span", null, "›"), h("span", null, vWord + v)));
      wrap.append(videoPanel(u, v, (i) => go(mk({ video: i, page: null, keepScroll: false })), {}));
      const side = h("div");
      // Percorsi 2–5: o caderno inteiro da unidade, rolando até a página deste vídeo
      if (!u.pages.length) side.append(h("div", { class: "sheet" }, h("div", { class: "sheet-head" }, h("h2", null, "Sem caderno para esta aula")), h("p", { class: "instr" }, "Esta unidade só tem vídeos.")));
      else {
        side.append(h("p", { class: "wb-hint", style: "margin:0 0 10px" }, "Escreva direto nas lacunas da página. Toque duas vezes em qualquer ponto da página para escrever onde não há lacuna."));
        const wb = workbookPages(u.pages, { compact: !IS_WEB });
        side.append(wb);
        const target = u.pages.find((p) => p.img === route.page) || u.pages.find((p) => p.videos.includes(v));
        if (target && !route.keepScroll) setTimeout(() => { const el = wb.querySelector('[data-img="' + target.img + '"]'); if (el) el.scrollIntoView({ block: "start" }); }, 60);
      }
      wrap.append(side);
    }
    page.append(wrap);
    return page;
  }

  // ───────────── Páginas editáveis ─────────────
  // Cada página: a imagem original + campos de texto sobre as lacunas detectadas + anotações livres (duplo clique).
  function workbookPages(pages, opts) {
    opts = opts || {};
    const wrap = h("div", { class: "wb" });
    pages.forEach((pg) => wrap.append(editablePage(pg, opts)));
    return wrap;
  }
  const fitObserver = new ResizeObserver((entries) => {
    for (const en of entries) {
      const W = en.contentRect.width; if (!W) continue;
      en.target.querySelectorAll(".f").forEach((f) => { f.style.fontSize = Math.max(10, Math.min(parseFloat(f.dataset.h) * W * parseFloat(en.target.dataset.ratio) * 0.95, 24)) + "px"; });
    }
  });
  function pageState(img) { return store.pages[img] || (store.pages[img] = { v: {}, notes: [] }); }
  function editablePage(pg, opts) {
    const box = h("section", { class: "wb-page", "data-img": pg.img });
    const exLabel = pg.ex && pg.ex.length ? "Exercícios " + pg.ex.map((e) => e.n).join(", ") : "";
    let showKey = false;
    const doneCb = h("input", { type: "checkbox", checked: pageDone(pg), onchange: (e) => { const st = pageState(pg.img); st.done = e.target.checked; if (st.done) markStudy(); save(); renderNav(); } });
    const keyBtn = pg.key ? h("button", { class: "btn", onclick: () => { showKey = !showKey; keyBtn.classList.toggle("on", showKey); keyBtn.textContent = showKey ? "Esconder gabarito" : "Ver gabarito"; draw(); } }, "Ver gabarito") : null;
    const clearBtn = h("button", { class: "btn btn-ghost", onclick: () => { if (confirm("Apagar o que você escreveu nesta página?")) { store.pages[pg.img] = { v: {}, notes: [], done: false }; save(); draw(); } } }, "Limpar");
    box.append(h("div", { class: "wb-bar" }, h("span", { class: "t" }, "Página " + pg.p), exLabel ? h("span", { class: "exs" }, exLabel) : null, h("span", { class: "sp" }), keyBtn, clearBtn,
      h("label", { class: "check small" }, doneCb, "Página feita")));
    const body = h("div");
    box.append(body);

    function canvas(src, editable) {
      const c = h("div", { class: "wb-canvas" + (editable ? "" : " keyview"), "data-ratio": pg.ratio });
      c.append(h("img", { src: imgUrl(src), alt: editable ? "Página " + pg.p + " do caderno" : "Gabarito da página " + pg.p, loading: "lazy", draggable: "false" }));
      if (!editable) return c;
      const st = store.pages[pg.img] || { v: {}, notes: [] };
      pg.fields.forEach((f, i) => {
        const inp = h("input", { class: "f" + (f.t === "c" ? " c" : ""), "data-h": f.h, spellcheck: "false", autocomplete: "off", "aria-label": f.t === "c" ? "Marcar" : "Lacuna",
          style: `left:${f.x * 100}%;top:${f.y * 100}%;width:${f.w * 100}%;height:${f.h * 100}%`, value: st.v[i] || "" });
        inp.addEventListener("input", () => { const s2 = pageState(pg.img); s2.v[i] = inp.value; save(); });
        if (f.t === "c") inp.addEventListener("mousedown", (e) => { if (!inp.value) { e.preventDefault(); inp.value = "X"; inp.focus(); inp.select(); const s2 = pageState(pg.img); s2.v[i] = "X"; save(); } });
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { const all = [...c.querySelectorAll(".f")]; const nx = all[all.indexOf(inp) + 1]; if (nx) nx.focus(); } });
        c.append(inp);
      });
      const addNote = (n, k) => {
        const inp = h("input", { class: "f note", "data-h": 0.016, value: n.t || "", style: `left:${n.x * 100}%;top:${n.y * 100}%;width:${(n.w || 0.22) * 100}%;height:1.6%`, "aria-label": "Anotação" });
        inp.addEventListener("input", () => { const s2 = pageState(pg.img); s2.notes[k].t = inp.value; save(); });
        inp.addEventListener("blur", () => { if (!inp.value.trim()) { const s2 = pageState(pg.img); s2.notes[k] = null; s2.notes = s2.notes.filter(Boolean); save(); draw(); } });
        c.append(inp); return inp;
      };
      (st.notes || []).forEach((n, k) => n && addNote(n, k));
      c.addEventListener("dblclick", (e) => {
        if (e.target !== c.querySelector("img")) return;
        const r = c.getBoundingClientRect();
        const n = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height - 0.008, w: 0.22, t: "" };
        const s2 = pageState(pg.img); s2.notes = s2.notes || []; s2.notes.push(n); save();
        const inp = addNote(n, s2.notes.length - 1); fitObserver.observe(c); setTimeout(() => inp.focus(), 0);
      });
      fitObserver.observe(c);
      return c;
    }
    function draw() {
      body.innerHTML = "";
      if (showKey && !opts.compact) body.append(h("div", { class: "wb-split" }, canvas(pg.img, true), canvas(pg.key, false)));
      else if (showKey) body.append(canvas(pg.key, false));
      else body.append(canvas(pg.img, true));
    }
    draw();
    return box;
  }

  // ───────────── Motor de exercícios ─────────────
  function renderExercise(ex, ctx) {
    ctx = ctx || {};
    const sheet = h("div", { class: "sheet" });
    sheet.append(h("div", { class: "sheet-head" }, ex.n ? h("span", { class: "n" }, "Esercizio " + ex.n) : null, h("h2", null, ex.title)));
    if (ex.instr) sheet.append(h("p", { class: "instr", html: ex.instr }));
    const R = RENDER[ex.type] || RENDER.info;
    const ctl = R(ex, sheet);
    const foot = h("div", { class: "sheet-foot" });
    const scoreEl = h("span");
    const nextBtn = ctx.next ? h("button", { class: "btn", onclick: ctx.next }, ctx.nextLabel || "Continuar") : null;

    function finish(score) {
      const rec = store.ex[ex.id] || {};
      rec.done = true; rec.at = Date.now();
      if (score != null) { rec.score = score; rec.best = Math.max(rec.best || 0, score); }
      store.ex[ex.id] = rec; markStudy(); save(); renderNav();
      if (score != null) {
        const pct = Math.round(score * 100);
        scoreEl.className = "score " + (pct >= 80 ? "good" : pct >= 50 ? "mid" : "low");
        scoreEl.textContent = pct + "% de acertos" + (pct === 100 ? " — perfetto!" : "");
      } else { scoreEl.className = "score good"; scoreEl.textContent = "Feito"; }
    }

    if (ctl && ctl.check) {
      const checkBtn = h("button", { class: "btn btn-primary", onclick: () => { const s = ctl.check(); finish(s); checkBtn.textContent = "Verificar de novo"; } }, icon("check"), "Verificar");
      foot.append(checkBtn);
      if (ctl.reset && ctx.redo) foot.append(h("button", { class: "btn btn-ghost", onclick: ctx.redo }, icon("redo"), "Refazer"));
    } else if (ctl && ctl.instant) {
      ctl.onComplete = (s) => finish(s);
    } else {
      foot.append(h("button", { class: "btn btn-primary", onclick: () => { if (ctl && ctl.save) ctl.save(); finish(null); } }, icon("check"), ex.type === "info" ? "Entendi" : "Marcar como feito"));
      if (ctl && ctl.autosave) ctl.autosave();
    }
    foot.append(scoreEl, h("span", { style: "flex:1" }), nextBtn);
    const prev = store.ex[ex.id];
    if (prev && prev.done) { scoreEl.className = "score " + (prev.score == null || prev.score >= .8 ? "good" : prev.score >= .5 ? "mid" : "low"); scoreEl.textContent = prev.score == null ? "Feito" : "Última vez: " + Math.round(prev.score * 100) + "%"; }
    sheet.append(foot);
    return sheet;
  }

  // Parser das lacunas: "Viv[o] in Italia" → partes de texto e lacunas.
  function parseFill(str) {
    const parts = []; const re = /\[([^\]]+)\]/g; let last = 0, m;
    while ((m = re.exec(str))) {
      const before = str.slice(last, m.index);
      parts.push({ text: before });
      const stemMatch = before.match(/([A-Za-zÀ-ÿ']+)$/);
      parts.push({ blank: m[1].split("|"), prefix: stemMatch ? stemMatch[1] : "" });
      last = re.lastIndex;
    }
    parts.push({ text: str.slice(last) });
    return parts;
  }

  let focusedBlank = null;
  const RENDER = {
    fill(ex, sheet) {
      const blanks = [];
      if (ex.bank) {
        const bank = h("div", { class: "bank" });
        ex.bank.forEach((w) => bank.append(h("button", { class: "chip", title: "Inserir na lacuna selecionada", onclick: () => { if (focusedBlank) { focusedBlank.value = w; const nx = blanks[blanks.indexOf(focusedBlank) + 1]; if (nx) nx.focus(); } } }, w)));
        sheet.append(bank);
      }
      const list = h("div", { class: "items" });
      ex.items.forEach((str, i) => {
        const row = h("div", { class: "item flow" }, h("span", { class: "idx" }, i + 1));
        parseFill(str).forEach((p) => {
          if (p.text != null) { if (p.text) row.append(p.text); return; }
          const w = Math.max(3, ...p.blank.map((a) => a.length)) + 2;
          const inp = h("input", { class: "blank", style: "width:" + (w * 0.62) + "em", autocomplete: "off", spellcheck: "false", "aria-label": "Lacuna" });
          inp.addEventListener("focus", () => { focusedBlank = inp; });
          inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { const nx = blanks[blanks.indexOf(inp) + 1]; if (nx) nx.focus(); } });
          inp._ans = p.blank; inp._prefix = p.prefix; blanks.push(inp); row.append(inp);
        });
        list.append(row);
      });
      sheet.append(list);
      return { reset: true, check() {
        let ok = 0;
        blanks.forEach((b) => {
          const g = grade(b.value, b._ans, b._prefix);
          b.classList.remove("ok", "near", "bad"); b.classList.add(g);
          if (b.nextSibling && b.nextSibling.className === "fix") b.nextSibling.remove();
          if (g !== "ok") b.after(h("span", { class: "fix" }, g === "near" ? "acento: " + b._ans[0] : b._ans[0]));
          if (g !== "bad") ok++;
        });
        return ok / blanks.length;
      } };
    },

    choice(ex, sheet) {
      const list = h("div", { class: "items" });
      const ctl = { instant: true };
      let answered = 0, right = 0;
      ex.items.forEach((it, i) => {
        const [text, ans, pt] = it; const accept = Array.isArray(ans) ? ans : [ans];
        const options = ex.pairs ? text.split(" / ") : ex.options;
        const row = h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), ex.pairs ? null : h("span", { html: text }));
        const plain = text.replace(/<[^>]+>/g, "");
        if (!ex.pairs && ex.options.length === 2 && plain.split(" ").length <= 3) row.append(speakBtn(plain));
        const opts = h("div", { class: "opts", style: ex.pairs ? "margin-left:0" : "" });
        const btns = options.map((o, k) => h("button", { class: "opt", onclick: () => {
          btns.forEach((b) => (b.disabled = true));
          const good = accept.includes(k);
          btns[k].classList.add(good ? "ok" : "bad");
          if (!good) accept.forEach((a) => btns[a].classList.add("was"));
          if (pt) row.append(h("span", { class: "pt" }, pt));
          answered++; if (good) right++;
          if (answered === ex.items.length && ctl.onComplete) ctl.onComplete(right / answered);
        } }, o));
        btns.forEach((b) => opts.append(b));
        row.append(opts); list.append(row);
      });
      sheet.append(list);
      return ctl;
    },

    match(ex, sheet) {
      const all = shuffle([...new Set(ex.items.flatMap((it) => it[1].split("|")))]);
      const sels = [];
      const list = h("div", { class: "items" });
      ex.items.forEach((it, i) => {
        const sel = h("select", { class: "match", "aria-label": "Oposto de " + it[0] }, h("option", { value: "" }, "escolha…"), all.map((w) => h("option", { value: w }, w)));
        sel._ans = it[1].split("|"); sels.push(sel);
        list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), it[0], h("span", { class: "muted" }, "↔"), sel));
      });
      sheet.append(list);
      if (ex.glossary) sheet.append(h("div", { class: "glossary" }, h("b", null, "Glossário: "), ex.glossary));
      return { reset: true, check() {
        let ok = 0;
        sels.forEach((s) => { const g = s._ans.includes(s.value); s.classList.remove("ok", "bad"); s.classList.add(g ? "ok" : "bad"); if (g) ok++;
          const row = s.parentNode; const old = row.querySelector(".pt"); if (old) old.remove();
          if (!g) row.append(h("span", { class: "pt" }, "Resposta: " + s._ans.join(" / "))); });
        return ok / sels.length;
      } };
    },

    stress(ex, sheet) {
      const ctl = { instant: true }; let answered = 0, right = 0;
      const list = h("div", { class: "items" });
      ex.items.forEach((w, i) => {
        const syls = w.split("-"); const target = syls.findIndex((s) => s.startsWith("^"));
        const clean = syls.map((s) => s.replace("^", ""));
        const word = clean.join("");
        const box = h("span", { class: "syl" });
        const btns = clean.map((s, k) => h("button", { onclick: () => {
          btns.forEach((b) => (b.disabled = true));
          const good = k === target; btns[k].classList.add(good ? "ok" : "bad"); if (!good) btns[target].classList.add("was");
          answered++; if (good) right++;
          if (answered === ex.items.length && ctl.onComplete) ctl.onComplete(right / answered);
        } }, s));
        btns.forEach((b) => box.append(b));
        list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), h("span", { style: "min-width:120px" }, word), speakBtn(word), box));
      });
      sheet.append(list);
      return ctl;
    },

    spell(ex, sheet) {
      const NAMES = { a: "a", bi: "b", ci: "c", tchi: "c", di: "d", e: "e", effe: "f", gi: "g", dji: "g", acca: "h", i: "i", elle: "l", emme: "m", enne: "n", o: "o", pi: "p", qu: "q", cu: "q", erre: "r", esse: "s", ti: "t", u: "u", vu: "v", vi: "v", zeta: "z", "i lunga": "j", cappa: "k", "doppia vu": "w", ics: "x", ipsilon: "y" };
      const SAY = { a: "a", b: "bi", c: "ci", d: "di", e: "e", f: "effe", g: "gi", h: "acca", i: "i", l: "elle", m: "emme", n: "enne", o: "o", p: "pi", q: "qu", r: "erre", s: "esse", t: "ti", u: "u", v: "vu", z: "zeta" };
      function decode(input) {
        const toks = noAccent(norm(input)).replace(/[–—,]/g, "-").split(/[\s\-]+/).filter(Boolean);
        let out = "";
        for (let k = 0; k < toks.length; k++) {
          let t = toks[k];
          if ((t === "doppia" || t === "doppio") && toks[k + 1]) { const l = NAMES[toks[k + 1]]; if (l) { out += l + l; k++; continue; } }
          if (toks[k + 1] && NAMES[t + " " + toks[k + 1]]) { out += NAMES[t + " " + toks[k + 1]]; k++; continue; }
          out += NAMES[t] || "?";
        }
        return out;
      }
      const inputs = [];
      const list = h("div", { class: "items" });
      ex.items.forEach((w, i) => {
        const inp = h("input", { class: "wide-input", placeholder: "ex.: gi u esse ci i o", autocomplete: "off", spellcheck: "false", "aria-label": "Soletre " + w });
        inp._w = noAccent(w); inputs.push(inp);
        list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), h("span", { style: "min-width:140px" }, w.toUpperCase()), inp));
      });
      sheet.append(list);
      return { reset: true, check() {
        let ok = 0;
        inputs.forEach((inp) => {
          const g = decode(inp.value) === inp._w; inp.classList.remove("ok", "bad"); inp.classList.add(g ? "ok" : "bad"); if (g) ok++;
          const row = inp.parentNode; const old = row.querySelector(".model"); if (old) old.remove();
          if (!g) row.append(h("span", { class: "model bad" }, inp._w.split("").map((c) => SAY[c] || c).join(" – ")));
        });
        return ok / inputs.length;
      } };
    },

    conj(ex, sheet) {
      const cells = [];
      const t = h("table", { class: "conj-ex" });
      t.append(h("tr", null, h("th"), ex.verbs.map((v) => h("th", null, v.inf, h("small", null, v.stem + "…")))));
      ex.persons.forEach((p) => {
        const tr = h("tr", null, h("td", { class: "p" }, PERSONS[p]));
        ex.verbs.forEach((v) => {
          const form = v.forms[p];
          const stem = form.startsWith(v.stem) ? v.stem : "";
          const inp = h("input", { class: "blank", autocomplete: "off", spellcheck: "false", "aria-label": v.inf + ", " + PERSONS[p] });
          inp._ans = [form.slice(stem.length)]; inp._prefix = stem; cells.push(inp);
          inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { const nx = cells[cells.indexOf(inp) + 1]; if (nx) nx.focus(); } });
          tr.append(h("td", null, inp));
        });
        t.append(tr);
      });
      sheet.append(h("div", { class: "table-scroll" }, t));
      return { reset: true, check() {
        let ok = 0;
        cells.forEach((c) => { const g = grade(c.value, c._ans, c._prefix); c.classList.remove("ok", "near", "bad"); c.classList.add(g); c.title = c._prefix + c._ans[0]; if (g !== "ok") { const cell = c.parentNode; const old = cell.querySelector(".fix"); if (old) old.remove(); cell.append(h("span", { class: "fix", style: "display:block;margin:0" }, c._prefix + c._ans[0])); } if (g !== "bad") ok++; });
        return ok / cells.length;
      } };
    },

    transform(ex, sheet) {
      const inputs = [];
      const list = h("div", { class: "items" });
      ex.items.forEach((it, i) => {
        const inp = h("input", { class: "wide-input", autocomplete: "off", spellcheck: "false", "aria-label": "Transforme: " + it.q });
        inp._it = it; inputs.push(inp);
        list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), h("span", { style: "flex-basis:100%" }, it.q), h("span", { class: "idx" }), inp));
      });
      sheet.append(list);
      return { reset: true, check() {
        let ok = 0;
        inputs.forEach((inp) => {
          const words = noAccent(norm(inp.value)).split(/[\s'()\/]+/);
          const g = inp._it.keys.every((k) => words.includes(noAccent(k)));
          inp.classList.remove("ok", "bad"); inp.classList.add(g ? "ok" : "bad"); if (g) ok++;
          const row = inp.parentNode; const old = row.querySelector(".model"); if (old) old.remove();
          row.append(h("span", { class: "model" + (g ? "" : " bad") }, (g ? "Modelo: " : "Resposta: ") + inp._it.model));
        });
        return ok / inputs.length;
      } };
    },

    translate(ex, sheet) {
      const inputs = [];
      const list = h("div", { class: "items" });
      ex.items.forEach((it, i) => {
        const inp = h("input", { class: "wide-input", autocomplete: "off", spellcheck: "false", "aria-label": "Traduza: " + it.q });
        inp._a = it.a; inputs.push(inp);
        list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), h("span", { style: "font-family:var(--ui);font-size:15px;min-width:210px" }, it.q), inp));
      });
      sheet.append(list);
      return { reset: true, check() {
        let ok = 0;
        inputs.forEach((inp) => {
          const g = grade(inp.value, inp._a); inp.classList.remove("ok", "bad"); inp.classList.add(g === "bad" ? "bad" : "ok"); if (g !== "bad") ok++;
          const row = inp.parentNode; const old = row.querySelector(".model"); if (old) old.remove();
          const a = inp._a[inp._a.length > 1 ? 1 : 0]; const shown = a.charAt(0).toUpperCase() + a.slice(1);
          row.append(h("span", { class: "model" + (g === "bad" ? " bad" : "") }, g === "near" ? "Atenção ao acento: " + shown : g === "ok" ? "Certo! " + shown : "Resposta: " + shown));
        });
        return ok / inputs.length;
      } };
    },

    multi(ex, sheet) {
      const boxes = [];
      const list = h("div", { class: "items" });
      ex.items.forEach((s, i) => {
        const cb = h("input", { type: "checkbox" }); boxes.push(cb);
        list.append(h("label", { class: "item check" }, cb, h("span", null, s)));
      });
      sheet.append(list);
      const explain = h("div");
      sheet.append(explain);
      return { reset: true, check() {
        let ok = 0;
        boxes.forEach((b, i) => { const should = ex.correct.includes(i); const row = b.parentNode; row.style.background = should ? "var(--pomodoro-soft)" : ""; if (b.checked === should) ok++; });
        explain.className = "explain"; explain.innerHTML = "<b>As frases erradas são a " + ex.correct.map((c) => c + 1).join(" e a ") + ".</b> " + (ex.explain || "");
        return ok / boxes.length;
      } };
    },

    read(ex, sheet) {
      const list = h("div", { class: "items" });
      const stressMode = ex.items.some((x) => x.it.includes("·"));
      ex.items.forEach((it, i) => {
        const say = it.it.replace(/·/g, "").replace(/ — (?=[A-ZÀ-Ý][a-zà-ÿ]).*$/, "").replace(/ — /g, ", ");
        const shown = stressMode
          ? it.it.split(" ").map((w) => w.split("·").map((s) => (s === s.toUpperCase() && /[A-ZÀ-Ý]/.test(s) ? "<b>" + s.toLowerCase() + "</b>" : s.toLowerCase())).join("")).join(" ")
          : it.it.replace(/</g, "&lt;");
        list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), speakBtn(stressMode ? say.toLowerCase() : say), h("span", { class: "read-it", html: shown }), h("span", { class: "pt" }, it.pt)));
      });
      sheet.append(list);
      if (!hasVoice()) sheet.append(h("p", { class: "muted small", style: "margin-top:12px" }, "Para ouvir a pronúncia pelo botão de som, instale uma voz italiana " + (IS_ANDROID ? "no tablet" : "no Windows") + " (veja Ajustes). O áudio do professor está no vídeo."));
      return {};
    },

    listen(ex, sheet) {
      const imgs = ex.img ? (Array.isArray(ex.img) ? ex.img : [ex.img]) : [];
      imgs.forEach((src) => sheet.append(h("img", { class: "ex-img", src, alt: "Exercício do caderno" })));
      const rec = store.ex[ex.id] || {};
      const ta = h("textarea", { class: "write", placeholder: "Anote aqui as suas respostas enquanto ouve…", "aria-label": "Suas respostas" }, rec.answers || "");
      sheet.append(ta);
      if (ex.check) sheet.append(h("p", { class: "muted small", style: "margin:10px 0 0" }, ex.check + " Este exercício depende do áudio do professor, então a correção é sua."));
      return { save() { const r = store.ex[ex.id] || {}; r.answers = ta.value; store.ex[ex.id] = r; save(); } };
    },

    // Exercícios de escuta transcritos: lacunas dentro das palavras, salvas automaticamente (a correção é pelo vídeo).
    gaps(ex, sheet) {
      const rec = store.ex[ex.id] || {}; const vals = rec.gaps || {};
      const grid = h("div", { class: "gaps" }); const inputs = [];
      ex.items.forEach((w, i) => {
        const cell = h("div", { class: "gap-word" }, h("span", { class: "idx" }, i + 1));
        w.split("_").forEach((part, k, arr) => {
          if (part) cell.append(part);
          if (k < arr.length - 1) {
            const key = i + ":" + k;
            const inp = h("input", { maxlength: "4", autocomplete: "off", spellcheck: "false", value: vals[key] || "", "aria-label": "Lacuna da palavra " + (i + 1) });
            inp.addEventListener("input", () => { const r = store.ex[ex.id] || {}; r.gaps = r.gaps || {}; r.gaps[key] = inp.value; store.ex[ex.id] = r; save(); });
            inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { const nx = inputs[inputs.indexOf(inp) + 1]; if (nx) nx.focus(); } });
            inputs.push(inp); cell.append(inp);
          }
        });
        grid.append(cell);
      });
      sheet.append(grid);
      if (ex.check) sheet.append(h("p", { class: "muted small", style: "margin:12px 0 0" }, ex.check + " As respostas ficam salvas para você conferir."));
      return {};
    },
    pick(ex, sheet) {
      const rec = store.ex[ex.id] || {}; const vals = rec.pick || {};
      const list = h("div", { class: "items" });
      ex.items.forEach((pair, i) => {
        const opts = h("div", { class: "opts", style: "margin-left:0" });
        const btns = pair.map((w, k) => h("button", { class: "opt" + (vals[i] === k ? " ok" : ""), onclick: () => {
          btns.forEach((b) => b.classList.remove("ok")); btns[k].classList.add("ok");
          const r = store.ex[ex.id] || {}; r.pick = r.pick || {}; r.pick[i] = k; store.ex[ex.id] = r; save();
        } }, w));
        btns.forEach((b) => opts.append(b));
        list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), opts));
      });
      sheet.append(list);
      if (ex.check) sheet.append(h("p", { class: "muted small", style: "margin:12px 0 0" }, ex.check));
      return {};
    },
    dictation(ex, sheet) {
      const rec = store.ex[ex.id] || {}; const vals = rec.list || [];
      const list = h("div", { class: "dict-list" });
      for (let i = 0; i < (ex.count || 10); i++) {
        const inp = h("input", { class: "wide-input", value: vals[i] || "", autocomplete: "off", spellcheck: "false", "aria-label": "Palavra " + (i + 1) });
        inp.addEventListener("input", () => { const r = store.ex[ex.id] || {}; r.list = r.list || []; r.list[i] = inp.value; store.ex[ex.id] = r; save(); });
        list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), inp));
      }
      sheet.append(list);
      if (ex.check) sheet.append(h("p", { class: "muted small", style: "margin:12px 0 0" }, ex.check));
      return {};
    },
    quiz(ex, sheet) {
      const ctl = { instant: true }; let answered = 0, right = 0;
      const list = h("div", { class: "items" });
      ex.items.forEach((it, i) => {
        const row = h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), h("span", null, it.q), speakBtn(it.say || it.q));
        const opts = h("div", { class: "opts", style: "flex-basis:100%;margin-left:28px" });
        const btns = it.options.map((o, k) => h("button", { class: "opt", onclick: () => {
          btns.forEach((b) => (b.disabled = true));
          const good = k === it.a; btns[k].classList.add(good ? "ok" : "bad"); if (!good) btns[it.a].classList.add("was");
          if (it.note) row.append(h("span", { class: "pt" }, it.note));
          answered++; if (good) right++;
          if (answered === ex.items.length && ctl.onComplete) ctl.onComplete(right / answered);
        } }, o));
        btns.forEach((b) => opts.append(b)); row.append(opts); list.append(row);
      });
      sheet.append(list);
      return ctl;
    },

    info(ex, sheet) { sheet.append(h("div", { class: "instr", html: ex.html })); return {}; },

    open(ex, sheet) {
      const rec = store.ex[ex.id] || {};
      if (ex.questions) {
        const answers = rec.list || [];
        const inputs = [];
        const list = h("div", { class: "items" });
        ex.questions.forEach((q, i) => {
          const inp = h("input", { class: "wide-input", placeholder: q[1], value: answers[i] || "", autocomplete: "off", "aria-label": q[0] });
          inputs.push(inp);
          list.append(h("div", { class: "item" }, h("span", { class: "idx" }, i + 1), speakBtn(q[0]), h("span", { style: "min-width:250px" }, q[0]), inp));
        });
        sheet.append(list);
        return { save() { const r = store.ex[ex.id] || {}; r.list = inputs.map((x) => x.value); store.ex[ex.id] = r; save(); } };
      }
      const ta = h("textarea", { class: "write", placeholder: "Scrivi qui…", "aria-label": "Seu texto" }, rec.answers || "");
      const counter = h("span", { class: "muted small" });
      const upd = () => { const n = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0; counter.textContent = n + " palavras"; };
      ta.addEventListener("input", upd); upd();
      const model = h("div", { class: "explain", style: "display:none" }, h("b", null, "Um modelo para se inspirar: "), h("i", null, ex.model));
      sheet.append(ta, h("div", { class: "row", style: "margin-top:8px" }, counter, h("span", { style: "flex:1" }),
        h("button", { class: "btn btn-ghost", onclick: () => { model.style.display = "block"; } }, "Ver um modelo"),
        h("button", { class: "btn btn-ghost", onclick: () => speak(ta.value) }, icon("speak"), "Ouvir meu texto")), model);
      return { save() { const r = store.ex[ex.id] || {}; r.answers = ta.value; store.ex[ex.id] = r; save(); } };
    }
  };

  // ───────────── Caderno de questões ─────────────
  // Fontes: o curso (Percorso 1 interativo, Percorsi 2–5 e testes em páginas editáveis),
  // o Dire, Fare, Partire! (páginas com gabarito) e os falsos cognatos (quiz e dicionário).
  const FALSI = DECKS.find((d) => d.id === "falsi");
  function falsiQuiz() {
    const cards = FALSI.cards;
    const items = cards.map((c, i) => {
      const wrong = shuffle(cards.filter((_, j) => j !== i)).slice(0, 3).map((x) => x[1]);
      const options = shuffle([c[1]].concat(wrong));
      return { q: "O que significa " + c[0] + "?", say: c[0], options, a: options.indexOf(c[1]), note: c[2] || "" };
    });
    return { id: "falsi-quiz", n: "", type: "quiz", title: "O que significa?", instr: "Escolha o significado em português. Cuidado: a palavra parecida em português quase nunca é a resposta.", items: shuffle(items).slice(0, 20) };
  }
  function cadSources() {
    const S = [];
    COURSE.forEach((pc) => pc.units.forEach((u) => {
      if (u.kind === "ex") S.push({ key: "c:" + u.id, group: "curso", parent: pc.it, label: unitLabel(u) + " · " + u.it, u, count: u.exercises.length, unitWord: "exercícios" });
      else if (u.pages.length) S.push({ key: "c:" + u.id, group: "curso", parent: pc.it, label: unitLabel(u) + " · " + u.it, u, pages: u.pages, count: u.pages.length });
    }));
    WB.tests.forEach((t) => S.push({ key: "t:" + t.id, group: "curso", parent: "Testes", label: t.it, sub: t.pt, pages: t.pages, count: t.pages.length }));
    WB.dfp.lezioni.forEach((l) => S.push({ key: "d:" + l.id, group: "dfp", parent: "Dire, Fare, Partire!", label: "Lezione " + l.n + " · " + l.it, sub: l.pt, pages: l.pages, count: l.pages.length, lez: l }));
    S.push({ key: "f:quiz", group: "falsi", parent: "Falsos cognatos", label: "Quiz: o que significa?", quiz: true, count: 20, unitWord: "perguntas" });
    S.push({ key: "f:diz", group: "falsi", parent: "Falsos cognatos", label: "Dicionário completo", diz: true, count: DIZ.length, unitWord: "verbetes" });
    return S;
  }
  function viewCaderno() {
    const S = cadSources();
    const cur = S.find((x) => x.key === route.src) || S.find((x) => x.key === store.settings.lastCad) || S[0];
    if (store.settings.lastCad !== cur.key) { store.settings.lastCad = cur.key; save(); }
    const wrap = h("div", { class: "caderno" });
    const tree = h("nav", { class: "tree", "aria-label": "Fontes do caderno" }, h("h2", null, "Caderno de questões"));
    const treeToggle = h("button", { class: "btn tree-toggle", onclick: () => tree.classList.toggle("open") }, icon("list"), cur.parent + " · " + cur.label);
    const groups = [["curso", "L'italiano essenziale"], ["dfp", "Dire, Fare, Partire!"], ["falsi", "Falsos cognatos"]];
    groups.forEach(([g, gl]) => {
      tree.append(h("div", { class: "src" }, gl));
      const parents = [...new Set(S.filter((x) => x.group === g).map((x) => x.parent))];
      parents.forEach((par) => {
        const kids = S.filter((x) => x.group === g && x.parent === par);
        const leafs = kids.map((x) => {
          const done = x.pages ? x.pages.filter(pageDone).length : x.u ? x.u.exercises.filter(isDone).length : null;
          return h("button", { class: "leaf" + (x === cur ? " active" : ""), onclick: () => go({ name: "caderno", src: x.key }) },
            h("span", null, x.label), h("span", { class: "c" }, done != null ? done + "/" + x.count : x.count));
        });
        if (g === "falsi") leafs.forEach((l) => tree.append(l));
        else tree.append(h("details", { open: kids.includes(cur) || null }, h("summary", null, par, h("span", { class: "c" }, kids.length)), leafs));
      });
    });
    const main = h("div", { class: "cad-main" });
    main.append(treeToggle);
    wrap.append(tree, main);

    if (cur.u && cur.u.kind === "ex") {
      const u = cur.u;
      main.append(h("div", { class: "cad-head" }, h("div", { class: "u" }, u.percorso.it + " · " + unitLabel(u) + " · vídeos e exercícios"), h("h1", null, u.it), h("p", null, u.pt)));
      const st = unitStudy(u, route, (p) => Object.assign({ name: "caderno", src: cur.key, keepScroll: true }, p), true);
      main.append(st.panel, st.tabs, st.sheet);
      return wrap;
    }
    if (cur.quiz) {
      main.append(h("div", { class: "cad-head" }, h("div", { class: "u" }, "Falsos cognatos · " + FALSI.cards.length + " palavras"), h("h1", null, "Falsi amici"), h("p", null, "20 perguntas sorteadas a cada rodada.")));
      main.append(renderExercise(falsiQuiz(), { next: () => go({ name: "caderno", src: cur.key, _r: Math.random() }), nextLabel: "Nova rodada" }));
      return wrap;
    }
    if (cur.diz) {
      main.append(h("div", { class: "cad-head" }, h("div", { class: "u" }, "Marilei Amadeu Sabino"), h("h1", null, "Dicionário de falsos cognatos"), h("p", null, "Falso cognato: o sentido é totalmente diferente. Cognato enganoso: tem sentidos em comum, mas também outros que enganam.")));
      const q = h("input", { class: "dict-search", type: "search", placeholder: "Buscar palavra em italiano ou português…", "aria-label": "Buscar no dicionário", value: route.q || "" });
      const list = h("div", { class: "dict" });
      const fill = () => {
        const t = noAccent(norm(q.value)); list.innerHTML = "";
        DIZ.filter((e) => !t || noAccent(e.it.toLowerCase()).includes(t) || noAccent(e.pt.toLowerCase()).includes(t)).slice(0, 120).forEach((e) => {
          list.append(h("details", null, h("summary", null, e.it, h("small", null, "≠ " + e.pt), h("span", { class: "tag" + (e.f ? " f" : "") }, e.f ? "falso cognato" : "cognato enganoso"), speakBtn(e.it.split(" / ")[0])), h("p", null, e.body)));
        });
        if (!list.children.length) list.append(h("p", { class: "muted" }, "Nenhum verbete encontrado para essa busca."));
      };
      q.addEventListener("input", fill); fill();
      main.append(q, list);
      if (api) main.append(h("p", { class: "muted small", style: "margin-top:20px" }, h("button", { class: "btn btn-ghost", onclick: () => openBookByName("Dicionário de Falsos Cognatos.pdf") }, icon("pdf"), "Abrir o PDF original")));
      return wrap;
    }
    // páginas editáveis
    const head = h("div", { class: "cad-head" });
    if (cur.u) head.append(h("div", { class: "u" }, cur.u.percorso.it + " · " + unitLabel(cur.u)), h("h1", null, cur.u.it), h("p", null, cur.u.pt));
    else head.append(h("div", { class: "u" }, cur.parent), h("h1", null, cur.lez ? cur.lez.it : cur.label), h("p", null, (cur.sub || "") + (cur.pages.some((p) => p.key) ? " · cada página tem o gabarito ao lado" : "")));
    main.append(head);
    if (cur.u && videoCount(cur.u)) {
      const u = cur.u; const v = route.video || 1;
      main.append(videoPanel(u, v, (i) => go({ name: "caderno", src: cur.key, video: i, toVideo: true, keepScroll: true }), { compact: true }));
      if (route.toVideo) setTimeout(() => { const pg = u.pages.find((p) => (p.videos || []).includes(v)); const el = pg && main.querySelector('[data-img="' + pg.img + '"]'); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80);
    }
    const idx = h("div", { class: "ex-index" });
    const exAll = cur.pages.flatMap((p) => p.ex.map((e) => ({ e, p })));
    exAll.forEach(({ e, p }) => idx.append(h("button", { class: pageDone(p) ? "done" : "", title: e.title, onclick: () => { const el = main.querySelector('[data-img="' + p.img + '"]'); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); } }, (cur.lez ? "Es. " : "Ex. ") + e.n + (e.title ? " · " + e.title : ""))));
    if (exAll.length) main.append(idx);
    main.append(h("p", { class: "wb-hint", style: "margin:0 0 14px" }, "Escreva direto nas lacunas. Nos parênteses ( ), um clique marca X. Clique duas vezes em qualquer lugar da página para escrever onde não há lacuna. Tudo fica salvo."));
    main.append(workbookPages(cur.pages, {}));
    if (cur.lez && api) main.append(h("p", { style: "margin-top:20px" }, h("button", { class: "btn btn-ghost", onclick: () => openBookByName("Dire, Fare, Partire.pdf") }, icon("pdf"), "Abrir o livro em PDF")));
    return wrap;
  }

  // ───────────── Flashcards ─────────────
  function deckTile(d) {
    const s = deckStats(d);
    return h("button", { class: "deck", onclick: () => go({ name: "review", deck: d.id }) },
      h("span", { class: "t" }, d.it), h("span", { class: "d" }, d.pt),
      h("span", { class: "meta" }, h("span", null, h("b", null, s.total), " cartas"), h("span", { class: "due" }, s.due ? s.due + " para revisar" : s.fresh ? s.fresh + " novas" : "em dia")));
  }
  function viewDecks() {
    const page = h("div", { class: "page" });
    page.append(h("div", { class: "unit-head" }, h("div", null, h("h1", null, "Flashcards"), h("p", null, "Cada carta volta no momento certo: as que você erra aparecem logo, as que você sabe espaçam. 10 cartas novas por sessão."))));
    const g = h("div", { class: "deck-grid", style: "margin-top:24px" });
    DECKS.forEach((d) => g.append(deckTile(d)));
    page.append(g);
    return page;
  }

  let session = null;
  function buildSession(deck) {
    const now = Date.now(); const due = [], fresh = [];
    deck.cards.forEach((_, i) => { const c = store.cards[cKey(deck, i)]; if (!c) fresh.push(i); else if (c.due <= now) due.push(i); });
    return { deck: deck.id, queue: shuffle(due).concat(fresh.slice(0, 10)), flipped: false, done: 0 };
  }
  function viewReview() {
    const deck = DECKS.find((d) => d.id === route.deck);
    if (!session || session.deck !== deck.id) session = buildSession(deck);
    const page = h("div", { class: "page" });
    page.append(h("div", { class: "crumbs" }, h("button", { onclick: () => { session = null; go({ name: "decks" }); } }, "Flashcards"), h("span", null, "›"), h("span", null, deck.it)));
    const box = h("div", { class: "review" });
    if (!session.queue.length) {
      box.append(h("div", { class: "card", style: "cursor:default" }, h("div", { class: "front" }, "Fatto!"), h("div", { class: "back" }, session.done ? "Você revisou " + session.done + " cartas." : "Nada para revisar agora neste baralho."), h("div", { class: "extra" }, "Volte amanhã para a próxima revisão.")));
      box.append(h("div", { class: "row", style: "justify-content:center;margin-top:16px" }, h("button", { class: "btn", onclick: () => { session = null; go({ name: "decks" }); } }, "Voltar aos baralhos")));
      page.append(box); return page;
    }
    const i = session.queue[0]; const card = deck.cards[i];
    const c = store.cards[cKey(deck, i)];
    box.append(h("div", { class: "review-top" }, h("span", null, session.queue.length + " restantes"), h("span", null, c ? "revisão" : "carta nova")));
    const front = card[0];
    const cardEl = h("div", { class: "card", tabindex: "0", role: "button", "aria-label": "Virar carta", onclick: () => flip() },
      h("span", { class: "speak" }, speakBtn(front.replace(/\(.*?\)/g, ""))),
      h("div", { class: "front" }, front));
    if (session.flipped) { cardEl.append(h("hr"), h("div", { class: "back" }, card[1])); if (card[2]) cardEl.append(h("div", { class: "extra" }, card[2])); }
    else cardEl.append(h("div", { class: "extra", style: "margin-top:16px" }, "Clique ou aperte espaço para ver a tradução"));
    box.append(cardEl);
    if (session.flipped) {
      const g = h("div", { class: "grades" });
      [["De novo", 0, "again"], ["Difícil", 1, ""], ["Bom", 2, "good"], ["Fácil", 3, ""]].forEach(([l, n, cls]) => {
        const preview = schedule(c, n);
        g.append(h("button", { class: "grade " + cls, onclick: () => answer(n) }, h("b", null, l), h("small", null, n === 0 ? "1 min" : fmtIvl(preview.ivl))));
      });
      box.append(g);
    }
    box.append(h("div", { class: "kbd" }, "Atalhos: espaço vira · 1 de novo · 2 difícil · 3 bom · 4 fácil · S ouvir"));
    page.append(box);
    function flip() { if (!session.flipped) { session.flipped = true; render(); } }
    function answer(n) {
      const k = cKey(deck, i); store.cards[k] = schedule(store.cards[k], n);
      session.queue.shift(); if (n === 0) session.queue.splice(Math.min(3, session.queue.length), 0, i); else session.done++;
      session.flipped = false; markStudy(); save(); render();
    }
    page._keys = (e) => {
      if (e.key === " ") { e.preventDefault(); flip(); }
      else if (session.flipped && /^[1-4]$/.test(e.key)) answer(parseInt(e.key, 10) - 1);
      else if (e.key.toLowerCase() === "s") speak(front.replace(/\(.*?\)/g, ""));
    };
    return page;
  }
  document.addEventListener("keydown", (e) => {
    if (route.name !== "review") return;
    if (/input|textarea|select/i.test(e.target.tagName)) return;
    const pg = document.querySelector("#main > .page"); if (pg && pg._keys) pg._keys(e);
  });

  // ───────────── Progresso ─────────────
  function viewProgress() {
    const page = h("div", { class: "page" });
    page.append(h("div", { class: "unit-head" }, h("div", null, h("h1", null, "Progresso"), h("p", null, "Dias de estudo, unidades e flashcards."))));
    page.append(h("h2", { style: "font-size:16px;margin:24px 0 4px" }, "Dias de estudo nas últimas 20 semanas"));
    const heat = h("div", { class: "heat" });
    const start = new Date(); start.setDate(start.getDate() - (7 * 20 - 1) - start.getDay());
    const t = today();
    for (let d = new Date(start); d <= new Date(); d.setDate(d.getDate() + 1)) {
      const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      heat.append(h("i", { class: (store.days[k] ? "on" : "") + (k === t ? " today" : ""), title: k }));
    }
    page.append(heat);
    const tb = h("table", { class: "table" }, h("tr", null, h("th", null, "Unità"), h("th", null, "Vídeos assistidos"), h("th", null, "Exercícios ou páginas"), h("th", null, "Média de acertos")));
    ALL_UNITS.forEach((u) => {
      const nv = videoCount(u); let w = 0; for (let i = 1; i <= nv; i++) if (watched(u, i)) w++;
      const items = unitItems(u); const done = items.filter((it) => itemDone(u, it)).length;
      const scores = u.kind === "ex" ? u.exercises.map((e) => store.ex[e.id]).filter((r) => r && r.score != null).map((r) => r.score) : [];
      tb.append(h("tr", null, h("td", null, unitLabel(u) + " · ", h("i", null, u.it)), h("td", null, w + " de " + nv), h("td", null, done + " de " + items.length), h("td", null, scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 100) + "%" : "—")));
    });
    const dfpPages = WB.dfp.lezioni.flatMap((l) => l.pages);
    tb.append(h("tr", null, h("td", null, h("i", null, "Dire, Fare, Partire!")), h("td", null, "—"), h("td", null, dfpPages.filter(pageDone).length + " de " + dfpPages.length + " páginas"), h("td", null, "—")));
    page.append(tb);
    const tb2 = h("table", { class: "table", style: "margin-top:20px" }, h("tr", null, h("th", null, "Baralho"), h("th", null, "Estudadas"), h("th", null, "Para revisar"), h("th", null, "Novas")));
    DECKS.forEach((d) => { const s = deckStats(d); tb2.append(h("tr", null, h("td", null, d.pt), h("td", null, s.learned + " de " + s.total), h("td", null, s.due), h("td", null, s.fresh))); });
    page.append(tb2);
    return page;
  }

  // ───────────── Ajustes ─────────────
  function viewSettings() {
    const page = h("div", { class: "page" });
    page.append(h("div", { class: "unit-head" }, h("div", null, h("h1", null, "Ajustes"))));
    const wrap = h("div", { style: "margin-top:24px;max-width:760px" });

    const nameIn = h("input", { class: "wide-input", value: store.settings.name || "", placeholder: "Seu nome", style: "font-family:var(--ui);max-width:260px" });
    wrap.append(h("div", { class: "panel" }, h("h2", null, "Seu nome"), h("p", null, "Aparece na saudação da tela inicial."),
      h("div", { class: "row" }, nameIn, h("button", { class: "btn", onclick: () => { store.settings.name = nameIn.value.trim(); save(); toast("Nome salvo"); } }, "Salvar nome"))));

    // Tema
    const roles = h("div", { class: "roles" });
    const setRole = (ri, key) => { const t = store.settings.theme.slice(); const j = t.indexOf(key); [t[ri], t[j]] = [t[j], t[ri]]; store.settings.theme = t; save(); render(); };
    ROLE_NAMES.forEach((rn, ri) => {
      const sw = h("div", { class: "swatches", role: "radiogroup", "aria-label": "Cor " + rn.toLowerCase() });
      Object.entries(COLORS).forEach(([k, c]) => sw.append(h("button", { class: "swatch" + (store.settings.theme[ri] === k ? " active" : ""), role: "radio", "aria-checked": store.settings.theme[ri] === k ? "true" : "false", onclick: () => setRole(ri, k) }, h("i", { style: "background:" + c.base }), c.name)));
      roles.append(h("div", { class: "role" }, h("span", { class: "lbl" }, "Cor " + rn.toLowerCase(), h("small", null, ["barra lateral e destaques", "botões e progresso", "detalhes e contadores"][ri])), sw));
    });
    const presets = h("div", { class: "presets" });
    const perms = [["verde","rosso","bianco"],["verde","bianco","rosso"],["rosso","verde","bianco"],["rosso","bianco","verde"],["bianco","verde","rosso"],["bianco","rosso","verde"]];
    perms.forEach((pm) => presets.append(h("button", { class: "preset" + (pm.join() === store.settings.theme.join() ? " active" : ""), title: pm.map((k) => COLORS[k].name).join(", "), onclick: () => { store.settings.theme = pm.slice(); save(); render(); } },
      h("span", { class: "mini" }, h("i", { style: "background:" + COLORS[pm[0]].base }), h("i", { style: "background:" + COLORS[pm[1]].base }), h("i", { style: "background:" + COLORS[pm[2]].base })))));
    wrap.append(h("div", { class: "panel" }, h("h2", null, "Cores do app"), h("p", null, "O verde, o branco e o vermelho da bandeira. Escolha qual cor tem cada papel; se escolher uma cor que já está em outro papel, as duas trocam de lugar."), roles, h("p", { style: "margin:16px 0 0" }, "Ou escolha uma das seis combinações:"), presets));

    const acct = accountPanel(); if (acct) wrap.prepend(acct);
    if (!IS_WEB) {
    const pathBox = h("div", { class: "path-box" }, course.root || "Pasta não encontrada");
    wrap.append(h("div", { class: "panel" }, h("h2", null, "Pasta do curso"),
      h("p", null, IS_ANDROID ? "A pasta com Percorso 1, Percorso 2 e os outros, de onde vêm os vídeos. O app procura sozinho dentro de Download; se mudar a pasta de lugar, escolha de novo aqui." : "A pasta que contém Percorso 1, Percorso 2 e os outros. Por padrão o app procura ao lado da pasta dele."),
      pathBox,
      h("div", { class: "row" },
        h("button", { class: "btn btn-primary", disabled: !api, onclick: async () => { const r = await api.chooseRoot(); if (r) { await scanCourse(); toast(course.ok ? "Pasta do curso encontrada" : "Essa pasta não tem o Percorso 1"); render(); } } }, "Escolher pasta"),
        course.ok ? h("span", { class: "muted small" }, Object.values(course.percorsi).reduce((s, p) => s + Object.values(p.units).reduce((a, v) => a + v.length, 0), 0) + " vídeos encontrados em " + Object.keys(course.percorsi).length + " percorsi") : null)));
    if (!IS_ANDROID) wrap.append(h("div", { class: "panel" }, h("h2", null, "Atalho na Área de Trabalho"), h("p", null, "O app cria o atalho sozinho na primeira vez que abre. Se você apagou o atalho, crie de novo aqui."),
      h("button", { class: "btn", disabled: !api || !api.createShortcut, onclick: async () => { const ok = await api.createShortcut(); toast(ok ? "Atalho criado na Área de Trabalho" : "Não consegui criar o atalho"); } }, "Criar atalho")));
    }

    if (IS_ANDROID) {
      const b = readBackup();
      wrap.append(h("div", { class: "panel" }, h("h2", null, "Cópia de segurança"),
        h("p", null, "O app guarda sozinho uma cópia do seu progresso, das páginas escritas e dos flashcards em ", h("b", null, "Download › Quaderno › progresso.json"), ". Se reinstalar o app, ele volta com tudo."),
        h("div", { class: "row" },
          h("button", { class: "btn btn-primary", onclick: () => { toast(writeBackup() ? "Cópia salva" : "Não consegui salvar a cópia (veja a permissão de arquivos)"); render(); } }, "Salvar cópia agora"),
          b ? h("button", { class: "btn", onclick: () => { if (confirm("Trocar o progresso atual pelo da cópia de " + new Date(b.savedAt || 0).toLocaleString("pt-BR") + "?")) { applyBackup(b); toast("Progresso restaurado"); render(); } } }, "Restaurar a cópia") : null,
          h("span", { class: "muted small" }, b && b.savedAt ? "Última cópia: " + new Date(b.savedAt).toLocaleString("pt-BR") : "Nenhuma cópia ainda"))));
      const ver = AQ.contentVersion();
      wrap.append(h("div", { class: "panel" }, h("h2", null, "Conteúdo do curso"),
        h("p", null, "Exercícios, páginas dos cadernos e livros, guardados dentro do app" + (ver ? " (versão " + ver + ")" : "") + ". Para instalar uma versão nova, baixe o novo Quaderno-conteudo.zip e toque em Atualizar."),
        h("button", { class: "btn", onclick: () => { writeBackup(); AQ.openSetup(); } }, "Atualizar conteúdo")));
    }

    const voiceSel = h("select", { class: "match", style: "margin:0;font-family:var(--ui)", onchange: (e) => { store.settings.voice = e.target.value; save(); } },
      voices.length ? voices.map((v) => h("option", { value: v.name, selected: v.name === store.settings.voice }, v.name)) : h("option", null, "Nenhuma voz italiana instalada"));
    const rate = h("input", { type: "range", min: "0.6", max: "1.2", step: "0.05", value: store.settings.rate || 0.9, oninput: (e) => { store.settings.rate = parseFloat(e.target.value); save(); } });
    if (IS_ANDROID) wrap.append(h("div", { class: "panel" }, h("h2", null, "Voz para pronúncia"),
      h("p", null, hasVoice() ? "Usada nos botões de som dos exercícios e flashcards." : "O tablet ainda não tem a voz em italiano. Toque em Instalar voz, escolha Italiano e baixe; depois feche e abra o app."),
      h("div", { class: "row" }, h("label", { class: "row small muted" }, "Velocidade", rate), h("button", { class: "btn", onclick: () => speak("Ciao! Come stai? Io sto benissimo.") }, icon("speak"), "Testar"),
        hasVoice() ? null : h("button", { class: "btn", onclick: () => AQ.installVoice() }, "Instalar voz"))));
    else wrap.append(h("div", { class: "panel" }, h("h2", null, "Voz para pronúncia"),
      h("p", null, hasVoice() ? "Usada nos botões de som dos exercícios e flashcards." : IS_WEB ? "O tablet precisa de uma voz italiana. No Android: Configurações › Gerenciamento geral › Idioma › Texto para fala › Mecanismo do Google › Instalar dados de voz › Italiano." : "O Windows precisa de uma voz italiana. Abra Configurações › Hora e idioma › Fala › Adicionar vozes, escolha Italiano e reinicie o app."),
      h("div", { class: "row" }, voiceSel, h("label", { class: "row small muted" }, "Velocidade", rate), h("button", { class: "btn", onclick: () => speak("Ciao! Come stai? Io sto benissimo.") }, icon("speak"), "Testar"))));

    if (IS_WEB) wrap.append(h("div", { class: "panel" }, h("h2", null, "Progresso"), h("p", null, "Dias de estudo, unidades e flashcards."), h("button", { class: "btn", onclick: () => go({ name: "progress" }) }, icon("chart"), "Ver progresso")));
    wrap.append(h("div", { class: "panel" }, h("h2", null, "Apagar progresso"), h("p", null, "Zera exercícios, vídeos assistidos e flashcards. Não dá para desfazer."),
      h("button", { class: "btn", style: "color:var(--pomodoro)", onclick: () => { if (confirm("Apagar todo o progresso?" + (IS_ANDROID ? " A cópia de segurança também será substituída." : ""))) { store.ex = {}; store.videos = {}; store.cards = {}; store.days = {}; save(); toast("Progresso apagado"); render(); } } }, "Apagar todo o progresso")));
    page.append(wrap);
    return page;
  }

  // ───────────── Livros ─────────────
  // No tablet: a estante fica em Download/Quaderno/Livros e os PDFs abrem dentro do app (pdf.js).
  // No PC: os dois livros da pasta Livros, abertos no leitor de PDF do Windows.
  const HAS_BOOKS = IS_ANDROID || !!(api && api.openBook);
  const PC_BOOKS = ["Dire, Fare, Partire.pdf", "Dicionário de Falsos Cognatos.pdf"];
  function bookList() {
    if (IS_ANDROID) { try { return JSON.parse(AQ.books()); } catch (e) { return []; } }
    return PC_BOOKS.map((name) => ({ name, cover: "", own: false }));
  }
  function bookTitle(name) { return name.replace(/\.pdf$/i, "").replace(/[_]+/g, " "); }
  function bookProgress() { try { return JSON.parse(localStorage.getItem("quaderno.livros")) || {}; } catch (e) { return {}; } }
  function openBookIn(b) {
    if (IS_ANDROID) { markStudy(); location.href = "pdfjs/web/viewer.html?file=" + encodeURIComponent(b.url); return; }
    api.openBook(b.name);
  }
  function openBookByName(name) {
    const b = bookList().find((x) => x.name === name);
    if (b) openBookIn(b); else toast("Esse livro não está na estante. Adicione o PDF na aba Livros.");
  }
  window.__coversReady = () => { if (route.name === "livros") remoteRender(); };
  window.__booksAdded = (names, err) => {
    if (names && names.length) toast(names.length === 1 ? "Livro adicionado: " + bookTitle(names[0]) : names.length + " livros adicionados");
    else if (err) toast(err);
    if (route.name === "livros") render();
  };
  function viewLivros() {
    const page = h("div", { class: "page" });
    const books = bookList();
    const prog = bookProgress();
    page.append(h("div", { class: "unit-head" }, h("div", null, h("h1", null, "Livros"),
      h("p", null, IS_ANDROID ? "Toque num livro para ler. O app guarda a página onde você parou." : "Os livros abrem no leitor de PDF do computador."))));
    const shelf = h("div", { class: "shelf" });
    books.forEach((b) => {
      const pr = prog[b.name] || {};
      const pages = pr.pages || b.pages || 0;
      const cover = b.cover ? h("img", { src: b.cover, alt: "" }) : h("span", { class: "cover-fallback" }, h("i", { class: "tric" }), h("b", null, bookTitle(b.name)));
      const meta = pr.page > 1 && pages ? "Página " + pr.page + " de " + pages : pages ? pages + " páginas" : b.size ? (b.size / 1048576).toFixed(b.size > 10485760 ? 0 : 1) + " MB" : "PDF";
      const card = h("div", { class: "book" },
        h("button", { class: "cover", onclick: () => openBookIn(b), "aria-label": "Ler " + bookTitle(b.name) }, cover,
          pr.page > 1 && pages ? h("span", { class: "book-bar" }, h("i", { style: "width:" + Math.min(100, Math.round(100 * pr.page / pages)) + "%" })) : null),
        h("div", { class: "book-info" },
          h("div", null, h("h3", null, bookTitle(b.name)), h("p", null, meta)),
          IS_ANDROID ? h("div", { class: "book-tools" },
            h("button", { class: "icon-btn", title: "Abrir em outro app", "aria-label": "Abrir " + bookTitle(b.name) + " em outro app", onclick: () => { if (!AQ.openFile(b.path)) toast("Nenhum outro leitor de PDF instalado"); } }, icon("out")),
            h("button", { class: "icon-btn", title: "Tirar da estante", "aria-label": "Tirar " + bookTitle(b.name) + " da estante", onclick: () => {
              if (!confirm("Tirar \u201c" + bookTitle(b.name) + "\u201d da estante? O PDF é apagado de Download/Quaderno/Livros.")) return;
              if (AQ.removeBook(b.name)) { const p2 = bookProgress(); delete p2[b.name]; localStorage.setItem("quaderno.livros", JSON.stringify(p2)); toast("Livro tirado da estante"); render(); } else toast("Não consegui apagar o arquivo");
            } }, icon("trash"))) : null));
      shelf.append(card);
    });
    if (IS_ANDROID) shelf.append(h("div", { class: "book" }, h("button", { class: "cover add", onclick: () => AQ.addBook() }, icon("plus"), h("span", null, "Adicionar livro")),
      h("div", { class: "book-info" }, h("div", null, h("h3", null, "Seus PDFs"), h("p", null, "Escolha um ou mais arquivos")))));
    page.append(shelf);
    if (IS_ANDROID) {
      page.append(h("p", { class: "muted small shelf-note" }, "Os livros ficam em ", h("b", null, "Download › Quaderno › Livros"), ". Um PDF colocado nessa pasta também aparece aqui."));
      if (books.some((b) => !b.cover)) setTimeout(() => AQ.makeCovers(), 50);
    }
    return page;
  }

  // ───────────── Conta e sincronização ─────────────
  const CONTENT_VERSION = 3; // aumente quando o conteúdo do curso mudar, para o PC reenviar ao tablet
  function loginForm(onDone) {
    const email = h("input", { class: "wide-input", type: "email", placeholder: "seu e-mail", autocomplete: "username", style: "font-family:var(--ui)" });
    const pass = h("input", { class: "wide-input", type: "password", placeholder: "senha (mínimo 6 caracteres)", autocomplete: "current-password", style: "font-family:var(--ui)" });
    const msg = h("p", { class: "small", style: "margin:10px 0 0;min-height:1em" });
    const busy = (b) => { [inBtn, upBtn].forEach((x) => (x.disabled = b)); };
    const run = async (fn) => {
      msg.style.color = ""; msg.textContent = "Um momento…"; busy(true);
      try { const r = await fn(); if (r === "confirm") { msg.textContent = "Conta criada. Confirme pelo link enviado ao seu e-mail e depois toque em Entrar."; busy(false); return; } msg.textContent = ""; Q.noteChange(); await Q.syncNow(); onDone(); }
      catch (e) { msg.style.color = "var(--pomodoro)"; msg.textContent = e.message; busy(false); }
    };
    const inBtn = h("button", { class: "btn btn-primary", onclick: () => run(() => Q.signIn(email.value.trim(), pass.value)) }, "Entrar");
    const upBtn = h("button", { class: "btn", onclick: () => run(async () => { const r = await Q.signUp(email.value.trim(), pass.value); return r.confirm ? "confirm" : r; }) }, "Criar conta");
    pass.addEventListener("keydown", (e) => { if (e.key === "Enter") inBtn.click(); });
    return h("div", { class: "login-form" }, email, pass, h("div", { class: "row", style: "margin-top:10px" }, inBtn, upBtn), msg);
  }
  function accountPanel() {
    if (!Q) return null;
    const box = h("div", { class: "panel" });
    box.append(h("h2", null, IS_WEB ? "Conta e sincronização" : "Sincronização com o tablet"));
    if (!Q.session) {
      box.append(h("p", null, "Entre com a mesma conta no PC e no tablet. O progresso, os flashcards, o que você escreve nas páginas e as cores passam de um para o outro. Na primeira vez, toque em Criar conta."), loginForm(() => { render(); if (api) maybeUploadContent(); }));
      return box;
    }
    box.append(h("p", null, "Conectado como ", h("b", null, Q.session.user.email), ". O progresso, os flashcards, as páginas escritas e as cores vão e voltam entre o PC e o tablet."),
      h("div", { class: "row" }, h("button", { class: "btn btn-primary", onclick: () => Q.syncNow() }, icon("sync"), "Sincronizar agora"), h("span", { class: "acct-status muted small" }, syncText()), h("span", { style: "flex:1" }),
        h("button", { class: "btn btn-ghost", onclick: () => { if (confirm("Sair da conta? O progresso continua salvo neste aparelho e na nuvem.")) { Q.signOut(); if (IS_WEB) location.reload(); else render(); } } }, "Sair")));
    if (api && api.uploadContent) {
      const sent = JSON.parse(localStorage.getItem("quaderno.content.sent") || "null");
      const info = h("span", { class: "muted small" }, sent ? "Conteúdo enviado em " + new Date(sent.at).toLocaleString("pt-BR") + (sent.v < CONTENT_VERSION ? " (há uma versão mais nova)" : "") : "O conteúdo do curso ainda não foi enviado para o tablet.");
      box.append(h("p", { style: "margin-top:18px" }, "As páginas e os exercícios do curso ficam guardados de forma privada na sua conta, para o tablet baixar."),
        h("div", { class: "row" }, h("button", { class: "btn", onclick: () => uploadContent(true) }, "Enviar conteúdo para o tablet"), info));
    }
    return box;
  }
  let uploading = false;
  async function uploadContent(manual) {
    if (!api || !api.uploadContent || !Q || !Q.session || uploading) return;
    uploading = true;
    const off = api.onUploadProgress((p) => toast("Enviando conteúdo para o tablet: " + p.done + " de " + p.total));
    try {
      // o app pendura referências internas nas unidades (percorso, kind); elas não vão para o arquivo
      const content = JSON.stringify({ version: CONTENT_VERSION, PERCORSO1: window.PERCORSO1, WORKBOOKS: window.WORKBOOKS, DIZIONARIO: window.DIZIONARIO, DECKS: window.DECKS }, (k, v) => (k === "percorso" || k === "kind" ? undefined : v));
      const r = await api.uploadContent({ url: Q.CFG.url, key: Q.CFG.key, bucket: Q.CFG.bucket, token: await Q.token(), content });
      if (!r.ok) throw new Error(r.error || "falha no envio");
      localStorage.setItem("quaderno.content.sent", JSON.stringify({ v: CONTENT_VERSION, at: Date.now() }));
      toast(r.uploaded ? "Conteúdo enviado: " + r.uploaded + " páginas" : "Conteúdo do tablet atualizado");
      if (route.name === "settings") render();
    } catch (e) { toast("Não consegui enviar o conteúdo: " + e.message); }
    finally { uploading = false; off && off(); }
  }
  function maybeUploadContent() {
    const sent = JSON.parse(localStorage.getItem("quaderno.content.sent") || "null");
    if (!sent || sent.v < CONTENT_VERSION) setTimeout(() => uploadContent(false), 1500);
  }

  // Mudanças vindas do outro aparelho: redesenha sem atrapalhar quem está digitando
  let pendingRender = false;
  function remoteRender() {
    const a = document.activeElement;
    if (a && /input|textarea|select/i.test(a.tagName) && document.getElementById("main").contains(a)) {
      if (!pendingRender) { pendingRender = true; a.addEventListener("blur", () => { pendingRender = false; setTimeout(remoteRender, 50); }, { once: true }); }
      return;
    }
    const m = document.getElementById("main"); const top = m.scrollTop;
    render(); m.scrollTop = top;
  }
  if (Q) Q.init({ getStore: () => store, persist, onRemote: remoteRender });
  if (api && Q && Q.session) maybeUploadContent();

  // ───────────── Início ─────────────
  scanCourse().then(render);
  render();
})();
