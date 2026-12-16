/* Quaderno — login e sincronização com o Supabase, sem dependências.
   Usado pelo app do PC e pela versão para tablet. Cada item de progresso vira uma linha
   na tabela sync_items; a gravação mais recente vence. */
(function () {
  "use strict";

  const CFG = {
    url: "https://yciqlbfflcqsmukhwcev.supabase.co",
    key: "sb_publishable_LWUjwk7iK7FQTmwb8emwtQ_8lbGTLvf",
    bucket: "conteudo"
  };
  const K_AUTH = "quaderno.auth", K_SNAP = "quaderno.sync.snap", K_DIRTY = "quaderno.sync.dirty", K_CURSOR = "quaderno.sync.cursor", K_LAST = "quaderno.sync.last";
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  // ───── Sessão ─────
  let session = ls.get(K_AUTH, null);
  const listeners = new Set();
  let status = { state: session ? "idle" : "signed-out", at: ls.get(K_LAST, null), error: null };
  function setStatus(s) { status = Object.assign({}, status, s); listeners.forEach((f) => { try { f(status); } catch (e) {} }); }

  async function authCall(path, body) {
    const r = await fetch(CFG.url + "/auth/v1/" + path, { method: "POST", headers: { apikey: CFG.key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(friendly(j.msg || j.error_description || j.message || j.error || ("Erro " + r.status)));
    return j;
  }
  function friendly(m) {
    const s = String(m);
    if (/invalid login credentials/i.test(s)) return "E-mail ou senha incorretos.";
    if (/email not confirmed/i.test(s)) return "Falta confirmar o e-mail. Abra o link que o Supabase enviou para a sua caixa de entrada (se ele abrir uma página de erro, tudo bem: a conta fica confirmada mesmo assim).";
    if (/already registered|already exists/i.test(s)) return "Já existe uma conta com esse e-mail. Use Entrar.";
    if (/password should be at least/i.test(s)) return "A senha precisa ter pelo menos 6 caracteres.";
    if (/failed to fetch|networkerror|load failed/i.test(s)) return "Sem conexão com a internet.";
    return s;
  }
  function keep(j) {
    session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, user: { id: j.user.id, email: j.user.email } };
    ls.set(K_AUTH, session);
  }
  async function signIn(email, password) {
    keep(await authCall("token?grant_type=password", { email, password }));
    setStatus({ state: "idle", error: null });
    return session.user;
  }
  async function signUp(email, password) {
    const j = await authCall("signup", { email, password });
    if (j.access_token) { keep(j); setStatus({ state: "idle", error: null }); return { user: session.user, confirm: false }; }
    return { user: null, confirm: true };
  }
  function signOut() {
    session = null;
    [K_AUTH, K_SNAP, K_DIRTY, K_CURSOR, K_LAST].forEach(ls.del);
    setStatus({ state: "signed-out", at: null, error: null });
  }
  let refreshing = null;
  async function token() {
    if (!session) throw new Error("Entre na sua conta para sincronizar.");
    if (Date.now() < session.expires_at - 60000) return session.access_token;
    if (!refreshing) refreshing = authCall("token?grant_type=refresh_token", { refresh_token: session.refresh_token })
      .then(keep)
      .catch((e) => { if (!/conexão/.test(e.message)) { signOut(); } throw e; })
      .finally(() => { refreshing = null; });
    await refreshing;
    return session.access_token;
  }
  async function rest(method, path, body, extra) {
    const t = await token();
    const r = await fetch(CFG.url + path, {
      method, body: body == null ? undefined : (body instanceof Blob || body instanceof ArrayBuffer ? body : JSON.stringify(body)),
      headers: Object.assign({ apikey: CFG.key, Authorization: "Bearer " + t, "Content-Type": "application/json" }, extra || {})
    });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(friendly(j.message || j.msg || j.error || ("Erro " + r.status))); }
    return r;
  }

  // ───── Estado local ⇄ chaves ─────
  // Só entram na sincronização o progresso e as preferências que valem para todos os aparelhos.
  function flatten(store) {
    const m = {};
    for (const [k, v] of Object.entries(store.ex || {})) m["ex:" + k] = v;
    for (const [k, v] of Object.entries(store.pages || {})) m["pg:" + k] = v;
    for (const [k, v] of Object.entries(store.videos || {})) m["vid:" + k] = v;
    for (const [k, v] of Object.entries(store.cards || {})) m["card:" + k] = v;
    for (const [k, v] of Object.entries(store.days || {})) m["day:" + k] = v;
    const st = store.settings || {};
    m["set:name"] = st.name || "";
    m["set:theme"] = st.theme || null;
    return m;
  }
  function applyKey(store, k, v) {
    const i = k.indexOf(":"); const ns = k.slice(0, i), id = k.slice(i + 1);
    const map = { ex: "ex", pg: "pages", vid: "videos", card: "cards", day: "days" }[ns];
    if (map) { store[map] = store[map] || {}; if (v == null) delete store[map][id]; else store[map][id] = v; }
    else if (ns === "set") { store.settings = store.settings || {}; if (v != null) store.settings[id] = v; }
  }

  let getStore = null, onRemote = null, persist = null;
  let snap = ls.get(K_SNAP, null);   // chave → JSON da última versão sincronizada ou vista
  let dirty = ls.get(K_DIRTY, {});   // chave → ts da mudança local ainda não enviada

  // Chamado pelo app a cada save(): descobre o que mudou desde a última vez.
  function noteChange() {
    if (!getStore) return;
    const flat = flatten(getStore());
    const now = Date.now();
    if (!snap) {
      // primeira vez neste aparelho: tudo que já existe aqui entra como "antigo",
      // para não apagar o que já estiver salvo na nuvem por outro aparelho
      snap = {};
      for (const [k, v] of Object.entries(flat)) { snap[k] = JSON.stringify(v); dirty[k] = 1; }
    } else {
      for (const [k, v] of Object.entries(flat)) { const j = JSON.stringify(v); if (snap[k] !== j) { snap[k] = j; dirty[k] = now; } }
      for (const k of Object.keys(snap)) if (!(k in flat)) { delete snap[k]; dirty[k] = now; }
    }
    ls.set(K_SNAP, snap); ls.set(K_DIRTY, dirty);
    schedule(2500);
  }

  let timer = null, running = null;
  function schedule(ms) { if (!session) return; clearTimeout(timer); timer = setTimeout(syncNow, ms); }

  async function push() {
    const keys = Object.keys(dirty);
    if (!keys.length) return 0;
    const flat = flatten(getStore());
    for (let i = 0; i < keys.length; i += 400) {
      const part = keys.slice(i, i + 400);
      const rows = part.map((k) => ({ user_id: session.user.id, k, v: k in flat ? flat[k] : null, ts: dirty[k] }));
      await rest("POST", "/rest/v1/sync_items?on_conflict=user_id,k", rows, { Prefer: "resolution=merge-duplicates,return=minimal" });
      part.forEach((k) => { if (dirty[k] === rows.find((r) => r.k === k).ts) delete dirty[k]; });
      ls.set(K_DIRTY, dirty);
    }
    return keys.length;
  }
  async function pull() {
    let cursor = ls.get(K_CURSOR, null), changed = 0;
    for (;;) {
      const q = "/rest/v1/sync_items?select=k,v,ts,updated_at&order=updated_at.asc&limit=1000" + (cursor ? "&updated_at=gt." + encodeURIComponent(cursor) : "");
      const rows = await (await rest("GET", q)).json();
      if (!rows.length) break;
      const store = getStore();
      for (const r of rows) {
        if (dirty[r.k] && dirty[r.k] > r.ts) continue; // a mudança local é mais nova; ela será enviada
        const j = JSON.stringify(r.v == null ? undefined : r.v);
        if (snap[r.k] !== j) { applyKey(store, r.k, r.v); changed++; }
        if (r.v == null) delete snap[r.k]; else snap[r.k] = j;
        delete dirty[r.k];
      }
      cursor = rows[rows.length - 1].updated_at;
      ls.set(K_CURSOR, cursor); ls.set(K_SNAP, snap); ls.set(K_DIRTY, dirty);
      if (rows.length < 1000) break;
    }
    if (changed) { persist && persist(); onRemote && onRemote(changed); }
    return changed;
  }

  async function syncNow() {
    if (!session || !getStore) return;
    if (running) return running;
    clearTimeout(timer);
    setStatus({ state: "syncing", error: null });
    running = (async () => {
      try {
        await pull();
        await push();
        const at = new Date().toISOString(); ls.set(K_LAST, at);
        setStatus({ state: "idle", at, error: null });
      } catch (e) {
        setStatus({ state: session ? "error" : "signed-out", error: e.message });
      } finally { running = null; timer = setTimeout(syncNow, 30000); }
    })();
    return running;
  }

  // ───── Conteúdo do curso (bucket privado) ─────
  async function download(path) {
    return rest("GET", "/storage/v1/object/authenticated/" + CFG.bucket + "/" + path.split("/").map(encodeURIComponent).join("/"));
  }
  async function signUrls(paths, expiresIn) {
    const out = {};
    for (let i = 0; i < paths.length; i += 300) {
      const part = paths.slice(i, i + 300);
      const res = await (await rest("POST", "/storage/v1/object/sign/" + CFG.bucket, { expiresIn, paths: part })).json();
      res.forEach((x) => { if (x.signedURL) out[x.path] = CFG.url + "/storage/v1" + x.signedURL; });
    }
    return out;
  }

  window.QSync = {
    CFG,
    init(opts) {
      getStore = opts.getStore; onRemote = opts.onRemote; persist = opts.persist;
      window.addEventListener("focus", () => schedule(300));
      document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(300); });
      window.addEventListener("online", () => schedule(300));
      if (session) { noteChange(); schedule(500); }
    },
    noteChange, syncNow, signIn, signUp, signOut, token, download, signUrls,
    get session() { return session; },
    get status() { return status; },
    pending() { return Object.keys(dirty).length; },
    onStatus(f) { listeners.add(f); return () => listeners.delete(f); }
  };
})();
