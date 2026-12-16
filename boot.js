/* Quaderno para tablet — entrada: login, conteúdo do curso (privado no Supabase) e depois o app. */
(function () {
  "use strict";
  window.QUADERNO_WEB = true;
  const Q = window.QSync;
  const boot = document.getElementById("boot");

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) { if (k.startsWith("on")) n.addEventListener(k.slice(2), attrs[k]); else if (k === "class") n.className = attrs[k]; else n.setAttribute(k, attrs[k]); }
    kids.flat().forEach((c) => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
    return n;
  }
  function card(...kids) {
    boot.innerHTML = "";
    boot.append(el("div", { class: "boot-card" },
      el("img", { src: "assets/icon-192.png", alt: "", class: "boot-logo" }),
      el("h1", null, "Quaderno"), ...kids));
  }

  function loginScreen(msgText) {
    const email = el("input", { type: "email", placeholder: "seu e-mail", autocomplete: "username" });
    const pass = el("input", { type: "password", placeholder: "senha", autocomplete: "current-password" });
    const msg = el("p", { class: "boot-msg" }, msgText || "");
    const go = async (fn) => {
      msg.className = "boot-msg"; msg.textContent = "Um momento…";
      try {
        const r = await fn();
        if (r && r.confirm) { msg.textContent = "Conta criada. Confirme pelo link enviado ao seu e-mail e depois toque em Entrar."; return; }
        start();
      } catch (e) { msg.className = "boot-msg err"; msg.textContent = e.message; }
    };
    const enter = el("button", { class: "btn btn-primary", onclick: () => go(() => Q.signIn(email.value.trim(), pass.value)) }, "Entrar");
    pass.addEventListener("keydown", (e) => { if (e.key === "Enter") enter.click(); });
    card(el("p", null, "Entre com a mesma conta que você usa no app do PC."), email, pass, enter,
      el("button", { class: "btn btn-ghost", onclick: () => go(() => Q.signUp(email.value.trim(), pass.value)) }, "Criar conta"), msg);
    email.focus();
  }

  async function loadContent() {
    const cache = "caches" in window ? await caches.open("quaderno-conteudo") : null;
    try {
      const txt = await (await Q.download("data/content.json")).text();
      if (cache) await cache.put("content.json", new Response(txt, { headers: { "Content-Type": "application/json" } }));
      return JSON.parse(txt);
    } catch (e) {
      const hit = cache && (await cache.match("content.json"));
      if (hit) return hit.json();
      throw e;
    }
  }
  async function loadUrls(content) {
    const paths = new Set();
    const add = (pages) => (pages || []).forEach((p) => { if (p.img) paths.add(p.img); if (p.key) paths.add(p.key); });
    content.WORKBOOKS.percorsi.forEach((pc) => pc.units.forEach((u) => add(u.pages)));
    content.WORKBOOKS.tests.forEach((t) => add(t.pages));
    content.WORKBOOKS.dfp.lezioni.forEach((l) => add(l.pages));
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem("quaderno.urls")); } catch (e) {}
    if (saved && saved.v === content.version && saved.exp - Date.now() > 86400000) return saved.map;
    try {
      const map = await Q.signUrls([...paths], 7 * 86400);
      localStorage.setItem("quaderno.urls", JSON.stringify({ v: content.version, exp: Date.now() + 7 * 86400000, map }));
      return map;
    } catch (e) { if (saved) return saved.map; throw e; }
  }

  async function start() {
    if (!Q.session) return loginScreen();
    card(el("p", { class: "boot-msg" }, "Carregando o curso…"));
    let content;
    try {
      content = await loadContent();
      window.CONTENT_URLS = await loadUrls(content);
    } catch (e) {
      if (!Q.session) return loginScreen("Sua sessão expirou. Entre de novo.");
      const notSent = /not.?found|não encontr|404|400/i.test(e.message);
      card(el("p", { class: "boot-msg err" }, notSent
        ? "O conteúdo do curso ainda não está na sua conta. No PC, abra o Quaderno, vá em Ajustes › Sincronização com o tablet, entre com esta conta e toque em Enviar conteúdo para o tablet."
        : "Não consegui carregar o curso: " + e.message),
        el("button", { class: "btn btn-primary", onclick: start }, "Tentar de novo"),
        el("button", { class: "btn btn-ghost", onclick: () => { Q.signOut(); loginScreen(); } }, "Sair da conta"));
      return;
    }
    window.PERCORSO1 = content.PERCORSO1; window.WORKBOOKS = content.WORKBOOKS;
    window.DIZIONARIO = content.DIZIONARIO; window.DECKS = content.DECKS;
    boot.remove(); document.body.classList.remove("booting");
    const s = document.createElement("script"); s.src = "app.js?v=" + (window.QUADERNO_BUILD || ""); document.body.append(s);
  }
  start();
})();
