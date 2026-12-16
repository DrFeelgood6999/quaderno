/* Quaderno no Android: liga o app à parte nativa (window.AndroidQuaderno) e carrega o conteúdo instalado. */
(function () {
  "use strict";
  const A = window.AndroidQuaderno;
  window.QUADERNO_ANDROID = true;
  window.QUADERNO_DATA_URL = A.dataUrl();
  let rootResolve = null;
  window.__rootChosen = (p) => { if (rootResolve) { rootResolve(p); rootResolve = null; } };
  window.api = {
    android: true,
    scan: async () => JSON.parse(A.scan()),
    root: async () => A.courseRoot(),
    chooseRoot: () => new Promise((res) => { rootResolve = res; A.chooseRoot(); }),
    openFile: async (p) => A.openFile(p),
    openBook: async (n) => A.openBook(n),
    backup: (json) => A.backup(json),
    readBackup: () => A.readBackup()
  };
  // conteúdo do curso (fica dentro do app) e depois o app
  const files = ["data/percorso1.js", "data/workbooks.js", "data/dizionario.js", "data/flashcards.js"];
  let i = 0;
  const next = () => {
    const s = document.createElement("script");
    if (i < files.length) { s.src = window.QUADERNO_DATA_URL + files[i++]; s.onload = next; s.onerror = () => A.openSetup(); }
    else s.src = "app.js";
    document.body.append(s);
  };
  next();
})();
