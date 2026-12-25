(() => {
  const MOBILE_BREAKPOINT = 992;
  const sidebarEl = document.getElementById("sidebar");
  const attrPanelEl = document.getElementById("attribute-panel");
  const vectorListEl = document.getElementById("vector-layers-list");
  const tableTbodyEl = document.getElementById("attribute-tbody");
  const globalSearchBtn = document.getElementById("global-search-btn");
  const globalSearchInput = document.getElementById("global-search-input");

  function isMobile() {
    return window.innerWidth < MOBILE_BREAKPOINT;
  }

  function triggerMapResize() {
    window.dispatchEvent(new Event("resize"));
  }

  function closeMobileDrawer() {
    if (!isMobile() || !sidebarEl || typeof bootstrap === "undefined") return;
    const instance = bootstrap.Offcanvas.getInstance(sidebarEl);
    if (instance) {
      instance.hide();
    }
  }

  // No celular, inicia com a tabela recolhida para priorizar a visualização do mapa
  if (isMobile() && attrPanelEl && !attrPanelEl.classList.contains("collapsed")) {
    attrPanelEl.classList.add("collapsed");
    setTimeout(triggerMapResize, 150);
  }

  // Recalcula o tamanho do mapa quando o painel lateral ou a tela mudam
  if (sidebarEl) {
    sidebarEl.addEventListener("hidden.bs.offcanvas", triggerMapResize);
    sidebarEl.addEventListener("shown.bs.offcanvas", triggerMapResize);
  }

  // Ao clicar no botão "Tab" dentro do painel no celular, fecha o menu para mostrar a tabela
  if (vectorListEl) {
    vectorListEl.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-open-tab]")) {
        closeMobileDrawer();
        setTimeout(triggerMapResize, 220);
      }
    });
  }

  // Ao tocar numa linha da tabela no celular, recolhe a tabela para destacar o lote no mapa
  if (tableTbodyEl) {
    tableTbodyEl.addEventListener("click", (ev) => {
      if (!isMobile() || !attrPanelEl) return;
      if (ev.target.closest("tr")) {
        attrPanelEl.classList.add("collapsed");
        setTimeout(triggerMapResize, 120);
      }
    });
  }

  // Permite disparar a busca pelo botão "Ir/Buscar" do teclado virtual do celular
  if (globalSearchInput && globalSearchBtn) {
    globalSearchInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        globalSearchBtn.click();
      }
    });
  }
})();
