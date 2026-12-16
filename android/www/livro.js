/* Quaderno: ajustes no leitor de PDF (pdf.js) — botão de voltar para a estante e marcador de página. */
(function () {
  "use strict";
  const params = new URLSearchParams(location.search);
  const file = params.get("file") || "";
  const name = decodeURIComponent(file.split("/").pop() || "");
  const KEY = "quaderno.livros";
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const back = () => { location.href = "../../index.html#livros"; };
  window.__quadernoBack = () => { back(); return true; };

  document.addEventListener("webviewerloaded", () => {
    const O = window.PDFViewerApplicationOptions;
    if (!O) return;
    O.set("disablePreferences", true);
    O.set("annotationEditorMode", -1); // sem ferramentas de desenho: anotações não ficariam salvas
    O.set("enableHWA", true);
    O.set("sidebarViewOnLoad", 0);
  });

  const css = document.createElement("style");
  css.textContent = `
    #secondaryOpenFile, #printButton, #secondaryPrint, #downloadButton, #secondaryDownload, #editorModeButtons, #editorModeSeparator, #viewBookmark, #viewBookmarkSeparator { display: none !important; }
    .q-back { display: inline-flex; align-items: center; gap: 6px; height: 28px; margin: 2px 6px 0 2px; padding: 0 12px 0 8px; border: 0; border-radius: 6px; background: #008C45; color: #fff; font: 600 13px system-ui, sans-serif; cursor: pointer; }
    .q-back svg { width: 16px; height: 16px; }
    .q-title { font: 600 13px system-ui, sans-serif; color: var(--main-color); margin: 9px 8px 0 4px; max-width: 34vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    @media (max-width: 640px) { .q-title { display: none; } }
    @media (pointer: coarse) { .q-back { height: 32px; } }`;
  document.head.append(css);

  document.addEventListener("DOMContentLoaded", () => {
    const left = document.getElementById("toolbarViewerLeft");
    if (left) {
      const b = document.createElement("button");
      b.className = "q-back"; b.type = "button"; b.title = "Voltar para os livros";
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>Livros';
      b.addEventListener("click", back);
      const t = document.createElement("span"); t.className = "q-title"; t.textContent = name.replace(/\.pdf$/i, "");
      left.prepend(b, t);
    }
    const A = () => window.PDFViewerApplication;
    const wait = setInterval(() => {
      if (!A() || !A().initializedPromise) return;
      clearInterval(wait);
      A().initializedPromise.then(() => {
        A().eventBus.on("pagesloaded", (e) => {
          const s = read(); const r = s[name] || {};
          s[name] = Object.assign(r, { pages: e.pagesCount, at: Date.now(), page: r.page || 1 });
          localStorage.setItem(KEY, JSON.stringify(s));
          // volta para onde parou (se o pdf.js não tiver feito isso sozinho)
          if (r.page > 1 && A().page === 1) A().page = r.page;
        });
        A().eventBus.on("pagechanging", (e) => {
          const s = read(); s[name] = Object.assign(s[name] || {}, { page: e.pageNumber, at: Date.now() });
          localStorage.setItem(KEY, JSON.stringify(s));
        });
      });
    }, 50);
  });
})();
