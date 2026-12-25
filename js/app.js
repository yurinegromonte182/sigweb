(() => {
  const CFG = window.SIGWEB_CONFIG || {};
  const PAGE_SIZE = 120;

  const LAYER_DEFS = [
    {
      key: "lotes",
      label: "Lotes",
      localUrl: "./dados/lotes.geojson",
      color: "#10b981",
      fillColor: "#10b981",
      fillOpacity: 0.28,
      weight: 1.2,
      visible: false,
      order: 4,
    },
    {
      key: "quadras",
      label: "Quadras",
      localUrl: "./dados/quadras.geojson",
      color: "#f59e0b",
      fillColor: "url(#quadras-hatch)",
      fillOpacity: 0.78,
      weight: 2.2,
      visible: true,
      order: 3,
    },
    {
      key: "logradouros",
      label: "Logradouros",
      localUrl: "./dados/logradouros.geojson",
      color: "#38bdf8",
      fillColor: "#0ea5e9",
      fillOpacity: 0.24,
      weight: 1.5,
      visible: true,
      order: 2,
    },
    {
      key: "curvas_nivel",
      label: "Curvas de Nível",
      localUrl: "./dados/curvas_nivel.geojson",
      color: "#fb923c",
      fillOpacity: 0,
      weight: 1.1,
      visible: false,
      order: 1,
    },
    {
      key: "drenagem",
      label: "Drenagem",
      localUrl: "./dados/drenagem.geojson",
      color: "#60a5fa",
      fillOpacity: 0,
      weight: 1.4,
      visible: false,
      order: 0,
    },
  ];

  document.getElementById("app-title").textContent =
    `GeoUrban — ${CFG.MUNICIPIO_NOME || "SIGWeb"}`;

  // Mapa Leaflet
  const map = L.map("map", {
    center: CFG.INITIAL_CENTER || [-6.998, -36.712],
    zoom: CFG.INITIAL_ZOOM || 15,
    maxZoom: 21,
  });

  L.control.scale({ imperial: false, metric: true }).addTo(map);

  const basemaps = {
    google_sat: L.tileLayer("https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", {
      maxZoom: 21,
      attribution: "Google Satellite",
    }),
    google_hybrid: L.tileLayer("https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
      maxZoom: 21,
      attribution: "Google Hybrid",
    }),
    osm: L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }),
  };

  let activeBasemap = basemaps.google_sat.addTo(map);

  const orthoLayer = L.tileLayer(CFG.ORTHO_TILES_URL || "./dados/ortomosaico_tiles/{z}/{x}/{y}.png", {
    minZoom: CFG.ORTHO_MIN_ZOOM || 14,
    maxNativeZoom: CFG.ORTHO_MAX_NATIVE_ZOOM || 19,
    maxZoom: CFG.ORTHO_MAX_ZOOM || 21,
    opacity: 1.0,
    errorTileUrl:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  }).addTo(map);

  // Estado das camadas e tabela
  const state = {
    layers: {}, // key -> { def, geojson, leafletLayer, items: [{ id, props, layer }] }
    activeTab: "quadras",
    searchText: "",
    filterMap: false,
    currentPage: 1,
    selectedFeatureId: null,
    highlightLayer: L.featureGroup().addTo(map),
    contourLabelsLayer: L.layerGroup().addTo(map),
  };

  const coordsReadout = document.getElementById("coords-readout");
  map.on("mousemove zoomend", (ev) => {
    const ll = ev.latlng || map.getCenter();
    coordsReadout.textContent =
      `Lat: ${ll.lat.toFixed(6)} | Lon: ${ll.lng.toFixed(6)} | Zoom: ${map.getZoom()}`;
  });
  map.on("zoomend moveend", refreshContourLabels);

  // Troca de mapa base
  document.querySelectorAll('input[name="basemap"]').forEach((radio) => {
    radio.addEventListener("change", (ev) => {
      const next = basemaps[ev.target.value];
      if (!next || next === activeBasemap) return;
      map.removeLayer(activeBasemap);
      activeBasemap = next.addTo(map);
      activeBasemap.bringToBack();
    });
  });

  // Controle do ortomosaico
  const orthoToggle = document.getElementById("toggle-ortho");
  const orthoOpacity = document.getElementById("ortho-opacity");
  const orthoOpacityVal = document.getElementById("ortho-opacity-val");

  orthoToggle.addEventListener("change", () => {
    if (orthoToggle.checked) {
      orthoLayer.addTo(map);
    } else {
      map.removeLayer(orthoLayer);
    }
  });

  orthoOpacity.addEventListener("input", () => {
    const pct = Number(orthoOpacity.value);
    orthoOpacityVal.textContent = `${pct}%`;
    orthoLayer.setOpacity(pct / 100);
  });

  function formatValue(val) {
    if (val === null || val === undefined || val === "") return "";
    if (typeof val === "number") return Number.isInteger(val) ? String(val) : val.toFixed(2);
    return String(val);
  }

  function buildPopupHtml(def, props) {
    const entries = Object.entries(props || {}).filter(([, v]) => v !== null && v !== undefined && v !== "");
    const rows = entries
      .slice(0, 12)
      .map(([k, v]) => `<tr><td>${k}</td><td>${formatValue(v)}</td></tr>`)
      .join("");
    return `
      <div>
        <strong>${def.label}</strong>
        <table class="popup-table">${rows || "<tr><td>Sem atributos</td></tr>"}</table>
      </div>
    `;
  }

  function getContourElevation(props) {
    const raw = (props || {}).elev ?? (props || {}).ELEV;
    if (raw === null || raw === undefined || raw === "") return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  }

  function getLineMidpointLatLng(layer) {
    if (!layer || typeof layer.getLatLngs !== "function") return null;
    const raw = layer.getLatLngs();
    if (!Array.isArray(raw) || !raw.length) return null;

    // Suporta LineString (LatLng[]) e MultiLineString (LatLng[][])
    let line = Array.isArray(raw[0]) ? null : raw;
    if (!line) {
      let bestLen = -1;
      for (const part of raw) {
        if (Array.isArray(part) && part.length > bestLen) {
          bestLen = part.length;
          line = part;
        }
      }
    }
    if (!line || !line.length) return null;
    return line[Math.floor(line.length / 2)];
  }

  function refreshContourLabels() {
    state.contourLabelsLayer.clearLayers();
    const entry = state.layers.curvas_nivel;
    if (!entry || !entry.def.visible || !map.hasLayer(entry.leafletLayer)) return;

    const zoom = map.getZoom();
    if (zoom < 16) return;

    const onlyMasters = zoom < 18;
    const minSpacingPx = zoom >= 19 ? 58 : 74;
    const viewBounds = map.getBounds().pad(0.08);
    const placedPoints = [];

    for (const item of entry.items) {
      const elev = getContourElevation(item.props);
      if (elev === null) continue;
      const isMaster = Math.abs(elev % 5) < 0.001;
      if (onlyMasters && !isMaster) continue;

      const mid = getLineMidpointLatLng(item.layer);
      if (!mid || !viewBounds.contains(mid)) continue;

      const pt = map.latLngToLayerPoint(mid);
      const collides = placedPoints.some(
        (prev) => Math.hypot(pt.x - prev.x, pt.y - prev.y) < minSpacingPx
      );
      if (collides) continue;

      placedPoints.push(pt);
      const labelText = Number.isInteger(elev) ? String(elev) : elev.toFixed(1);
      const icon = L.divIcon({
        className: `contour-elev-label${isMaster ? " is-master" : ""}`,
        html: `<span>${labelText}</span>`,
        iconSize: null,
      });
      L.marker(mid, { icon, interactive: false, keyboard: false }).addTo(
        state.contourLabelsLayer
      );
    }
  }

  function ensureQuadrasHatchPattern() {
    const svgEl = map.getPanes().overlayPane.querySelector("svg");
    if (!svgEl || svgEl.querySelector("#quadras-hatch")) return;

    const svgNS = "http://www.w3.org/2000/svg";
    let defs = svgEl.querySelector("defs");
    if (!defs) {
      defs = document.createElementNS(svgNS, "defs");
      svgEl.insertBefore(defs, svgEl.firstChild);
    }

    const pattern = document.createElementNS(svgNS, "pattern");
    pattern.setAttribute("id", "quadras-hatch");
    pattern.setAttribute("width", "8");
    pattern.setAttribute("height", "8");
    pattern.setAttribute("patternUnits", "userSpaceOnUse");
    pattern.setAttribute("patternTransform", "rotate(45)");

    const bgRect = document.createElementNS(svgNS, "rect");
    bgRect.setAttribute("width", "8");
    bgRect.setAttribute("height", "8");
    bgRect.setAttribute("fill", "#f59e0b");
    bgRect.setAttribute("fill-opacity", "0.10");

    const line = document.createElementNS(svgNS, "line");
    line.setAttribute("x1", "0");
    line.setAttribute("y1", "0");
    line.setAttribute("x2", "0");
    line.setAttribute("y2", "8");
    line.setAttribute("stroke", "#f59e0b");
    line.setAttribute("stroke-width", "1.6");
    line.setAttribute("stroke-opacity", "0.65");

    pattern.appendChild(bgRect);
    pattern.appendChild(line);
    defs.appendChild(pattern);
  }

  function featureStyle(def, feature) {
    if (def.key === "curvas_nivel") {
      const elev = getContourElevation(feature.properties) ?? 0;
      const isMaster = Math.abs(elev % 5) < 0.001;
      return {
        color: isMaster ? "#ea580c" : "#fb923c",
        weight: isMaster ? 1.8 : 0.85,
        opacity: isMaster ? 0.9 : 0.55,
      };
    }
    return {
      color: def.color,
      fillColor: def.fillColor || def.color,
      fillOpacity: def.fillOpacity ?? 0.2,
      weight: def.weight ?? 1.5,
      opacity: 0.9,
    };
  }

  function highlightFeature(item, zoomTo = true) {
    state.highlightLayer.clearLayers();
    if (!item || !item.layer) return;

    const hl = L.geoJSON(item.feature, {
      style: {
        color: "#fde047",
        weight: 4,
        fillColor: "#fde047",
        fillOpacity: 0.35,
      },
    }).addTo(state.highlightLayer);

    if (zoomTo && hl.getBounds().isValid()) {
      map.fitBounds(hl.getBounds(), { padding: [40, 40], maxZoom: 19 });
    }
    state.selectedFeatureId = item.id;
    item.layer.openPopup();
    renderTableBody();
  }

  async function fetchLayerGeoJson(def) {
    const useSupabase = Boolean(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
    if (useSupabase) {
      try {
        const base = CFG.SUPABASE_URL.replace(/\/+$/, "");
        const muniId = CFG.MUNICIPIO_ID || 1;
        const pageSize = 1000;
        const allRows = [];
        let offset = 0;

        while (true) {
          const url = `${base}/rest/v1/vw_sigweb_camadas?select=id,codigo,geojson,props&camada=eq.${def.key}&municipio_id=eq.${muniId}&order=id.asc`;
          const resp = await fetch(url, {
            headers: {
              apikey: CFG.SUPABASE_ANON_KEY,
              Authorization: `Bearer ${CFG.SUPABASE_ANON_KEY}`,
              Range: `${offset}-${offset + pageSize - 1}`,
            },
          });
          if (!resp.ok) throw new Error(`Supabase HTTP ${resp.status}`);
          const batch = await resp.json();
          allRows.push(...batch);
          if (batch.length < pageSize) break;
          offset += pageSize;
        }

        return {
          type: "FeatureCollection",
          features: allRows.map((r) => ({
            type: "Feature",
            id: r.id,
            geometry: r.geojson,
            properties: r.props || { codigo: r.codigo },
          })),
        };
      } catch (supaErr) {
        console.warn(`Fallback local para ${def.key}:`, supaErr);
      }
    }

    const resp = await fetch(def.localUrl);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} ao carregar ${def.localUrl}`);
    return resp.json();
  }

  function createLeafletLayer(def, geojson, searchLower = "") {
    const items = [];
    const filteredGeojson =
      searchLower && state.filterMap
        ? {
            type: "FeatureCollection",
            features: geojson.features.filter((f) => featureMatches(f.properties, searchLower)),
          }
        : geojson;

    const leafletLayer = L.geoJSON(filteredGeojson, {
      style: (feature) => featureStyle(def, feature),
      onEachFeature: (feature, layer) => {
        const idx = items.length;
        const item = {
          id: `${def.key}_${idx}`,
          feature,
          props: feature.properties || {},
          layer,
        };
        items.push(item);

        layer.bindPopup(() => buildPopupHtml(def, item.props));
        layer.on("click", () => {
          state.selectedFeatureId = item.id;
          if (state.activeTab === def.key) {
            renderTableBody();
          }
        });
      },
    });

    if (def.key === "quadras") {
      leafletLayer.on("add", ensureQuadrasHatchPattern);
    }

    return { leafletLayer, items };
  }

  function featureMatches(props, queryLower) {
    if (!queryLower) return true;
    return Object.values(props || {}).some((val) =>
      String(val ?? "").toLowerCase().includes(queryLower)
    );
  }

  function getFilteredItems(layerKey) {
    const entry = state.layers[layerKey];
    if (!entry) return [];
    const q = state.searchText.trim().toLowerCase();
    if (!q) return entry.items;
    return entry.items.filter((item) => featureMatches(item.props, q));
  }

  function rebuildLayerForFilter(layerKey) {
    const entry = state.layers[layerKey];
    if (!entry) return;
    const wasOnMap = map.hasLayer(entry.leafletLayer);
    if (wasOnMap) map.removeLayer(entry.leafletLayer);

    const q = state.searchText.trim().toLowerCase();
    const { leafletLayer, items } = createLeafletLayer(entry.def, entry.geojson, q);
    entry.leafletLayer = leafletLayer;
    entry.items = items;
    if (wasOnMap) entry.leafletLayer.addTo(map);
    if (layerKey === "curvas_nivel") refreshContourLabels();
  }

  function renderSidebar() {
    const container = document.getElementById("vector-layers-list");
    container.innerHTML = "";

    LAYER_DEFS.forEach((def) => {
      const entry = state.layers[def.key];
      const countLabel = entry && entry.loaded
        ? entry.geojson.features.length
        : entry && entry.loading
          ? "..."
          : def.key === "lotes"
            ? "abrir"
            : "...";

      const card = document.createElement("div");
      card.className = "layer-card";
      const swatchStyle =
        def.key === "quadras"
          ? `background: repeating-linear-gradient(-45deg, ${def.color}, ${def.color} 2px, rgba(245,158,11,0.12) 2px, rgba(245,158,11,0.12) 5px); border: 1.5px solid ${def.color};`
          : `background:${def.color}`;

      card.innerHTML = `
        <div class="layer-header">
          <label class="check-row">
            <input type="checkbox" data-layer-toggle="${def.key}" ${def.visible ? "checked" : ""} />
            <span class="swatch" style="${swatchStyle}"></span>
            <span>${def.label}</span>
          </label>
          <div class="layer-actions-inline">
            <span class="count-badge">${countLabel}</span>
            <button class="btn btn-small btn-secondary" data-open-tab="${def.key}" type="button" title="Abrir na tabela">Tab</button>
          </div>
        </div>
      `;
      container.appendChild(card);
    });

    container.querySelectorAll("[data-layer-toggle]").forEach((chk) => {
      chk.addEventListener("change", (ev) => {
        const key = ev.target.getAttribute("data-layer-toggle");
        const entry = state.layers[key];
        if (!entry) return;
        entry.def.visible = ev.target.checked;
        if (ev.target.checked) {
          if (!entry.loaded) {
            ensureLayerLoaded(key);
          } else {
            entry.leafletLayer.addTo(map);
            if (key === "quadras") ensureQuadrasHatchPattern();
          }
        } else if (entry.leafletLayer) {
          map.removeLayer(entry.leafletLayer);
        }
        if (key === "curvas_nivel") {
          refreshContourLabels();
        }
      });
    });

    container.querySelectorAll("[data-open-tab]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        const key = ev.target.getAttribute("data-open-tab");
        document.getElementById("attribute-panel").classList.remove("collapsed");
        setActiveTab(key);
        map.invalidateSize();
      });
    });
  }

  function renderTabs() {
    const tabsEl = document.getElementById("table-tabs");
    tabsEl.innerHTML = "";
    LAYER_DEFS.forEach((def) => {
      const entry = state.layers[def.key];
      const totalLabel = entry && entry.loaded
        ? `(${entry.geojson.features.length})`
        : entry && entry.loading
          ? "(...)"
          : "";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tab-btn ${state.activeTab === def.key ? "active" : ""}`;
      btn.textContent = `${def.label} ${totalLabel}`.trim();
      btn.addEventListener("click", () => setActiveTab(def.key));
      tabsEl.appendChild(btn);
    });
  }

  function setActiveTab(key) {
    if (state.filterMap && state.activeTab !== key) {
      const prevKey = state.activeTab;
      state.activeTab = key;
      rebuildLayerForFilter(prevKey);
      rebuildLayerForFilter(key);
    } else {
      state.activeTab = key;
    }
    state.currentPage = 1;
    renderTabs();
    renderTableBody();
    const entry = state.layers[key];
    if (entry && !entry.loaded) {
      ensureLayerLoaded(key);
    }
  }

  function renderTableBody() {
    const entry = state.layers[state.activeTab];
    const thead = document.getElementById("attribute-thead");
    const tbody = document.getElementById("attribute-tbody");
    const statusText = document.getElementById("table-status-text");
    const pageInfo = document.getElementById("page-info");

    if (!entry) {
      thead.innerHTML = "";
      tbody.innerHTML = "";
      statusText.textContent = "Camada indisponível.";
      return;
    }

    if (!entry.loaded) {
      thead.innerHTML = "";
      tbody.innerHTML = "";
      statusText.textContent = entry.loading
        ? `Carregando ${entry.def.label}...`
        : `Clique em '${entry.def.label}' para carregar os dados.`;
      pageInfo.textContent = "1 / 1";
      return;
    }

    const filtered = getFilteredItems(state.activeTab);
    const totalFiltered = filtered.length;
    const totalAll = entry.geojson.features.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
    state.currentPage = Math.min(state.currentPage, totalPages);

    const start = (state.currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(start, start + PAGE_SIZE);

    const sampleProps = (entry.items[0] && entry.items[0].props) || {};
    const columns = Object.keys(sampleProps);

    thead.innerHTML = columns.length
      ? `<tr>${columns.map((c) => `<th>${c}</th>`).join("")}</tr>`
      : "<tr><th>Sem colunas</th></tr>";

    tbody.innerHTML = "";
    const frag = document.createDocumentFragment();
    pageItems.forEach((item) => {
      const tr = document.createElement("tr");
      if (item.id === state.selectedFeatureId) {
        tr.classList.add("selected-row");
      }
      tr.innerHTML = columns
        .map((col) => `<td title="${formatValue(item.props[col])}">${formatValue(item.props[col])}</td>`)
        .join("");
      tr.addEventListener("click", () => highlightFeature(item, true));
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);

    statusText.textContent = state.searchText
      ? `${entry.def.label}: ${totalFiltered} encontrado(s) de ${totalAll}`
      : `${entry.def.label}: ${totalAll} feição(ões)`;
    pageInfo.textContent = `${state.currentPage} / ${totalPages}`;
  }

  function applySearch(newText) {
    state.searchText = newText;
    state.currentPage = 1;
    document.getElementById("table-search-input").value = newText;
    document.getElementById("global-search-input").value = newText;

    if (state.filterMap) {
      rebuildLayerForFilter(state.activeTab);
    }
    renderTableBody();
  }

  // Eventos da Tabela e Pesquisa
  const tableSearchInput = document.getElementById("table-search-input");
  const globalSearchInput = document.getElementById("global-search-input");

  tableSearchInput.addEventListener("input", (ev) => applySearch(ev.target.value));
  globalSearchInput.addEventListener("input", (ev) => applySearch(ev.target.value));

  document.getElementById("global-search-btn").addEventListener("click", () => {
    document.getElementById("attribute-panel").classList.remove("collapsed");
    map.invalidateSize();
    const matches = getFilteredItems(state.activeTab);
    if (matches.length > 0) {
      highlightFeature(matches[0], true);
    }
  });

  document.getElementById("table-filter-map").addEventListener("change", (ev) => {
    state.filterMap = ev.target.checked;
    rebuildLayerForFilter(state.activeTab);
    renderTableBody();
  });

  document.getElementById("table-clear-btn").addEventListener("click", () => {
    state.highlightLayer.clearLayers();
    state.selectedFeatureId = null;
    applySearch("");
  });

  document.getElementById("page-prev").addEventListener("click", () => {
    if (state.currentPage > 1) {
      state.currentPage -= 1;
      renderTableBody();
    }
  });

  document.getElementById("page-next").addEventListener("click", () => {
    const total = getFilteredItems(state.activeTab).length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.currentPage < totalPages) {
      state.currentPage += 1;
      renderTableBody();
    }
  });

  async function downloadLayerCsv(layerKey) {
    const entry = await ensureLayerLoaded(layerKey);
    if (!entry || !entry.items.length) return;
    const rows = entry.items;
    const cols = Object.keys(rows[0].props || {});
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = [
      cols.join(";"),
      ...rows.map((r) => cols.map((c) => escapeCsv(r.props[c])).join(";")),
    ];
    const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${layerKey}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function renderDownloadsGrid() {
    const grid = document.getElementById("downloads-cards-grid");
    if (!grid) return;
    grid.innerHTML = "";

    LAYER_DEFS.forEach((def) => {
      const entry = state.layers[def.key];
      const countMeta = entry && entry.loaded
        ? `${entry.geojson.features.length} feição(ões) • `
        : "";

      const card = document.createElement("article");
      card.className = "download-card";
      card.innerHTML = `
        <div class="download-card-icon">
          <i class="bi bi-layers"></i>
        </div>
        <h3 class="download-card-title">${def.label}</h3>
        <span class="download-card-meta">${countMeta}EPSG:31984</span>
        <div class="download-card-links">
          <a
            class="download-link"
            href="./dados/downloads/${def.key}_shapefile.zip"
            download="${def.key}_shapefile.zip"
          >
            <i class="bi bi-map"></i>
            <span>Shapefile</span>
          </a>
          <a
            class="download-link"
            href="./dados/downloads/${def.key}.dxf"
            download="${def.key}.dxf"
          >
            <i class="bi bi-bounding-box"></i>
            <span>DXF</span>
          </a>
          <button
            class="download-link download-link-btn"
            type="button"
            data-download-csv="${def.key}"
          >
            <i class="bi bi-table"></i>
            <span>CSV</span>
          </button>
        </div>
      `;
      grid.appendChild(card);
    });

    grid.querySelectorAll("[data-download-csv]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        const key = ev.currentTarget.getAttribute("data-download-csv");
        downloadLayerCsv(key);
      });
    });
  }

  document.getElementById("btn-toggle-table").addEventListener("click", () => {
    document.getElementById("attribute-panel").classList.toggle("collapsed");
    map.invalidateSize();
  });

  document.getElementById("table-close-btn").addEventListener("click", () => {
    document.getElementById("attribute-panel").classList.add("collapsed");
    map.invalidateSize();
  });

  function fitCityExtent() {
    const quadras = state.layers.quadras;
    if (quadras && quadras.leafletLayer.getBounds().isValid()) {
      map.fitBounds(quadras.leafletLayer.getBounds(), { padding: [25, 25] });
    }
  }

  document.getElementById("btn-fit-extent").addEventListener("click", fitCityExtent);

  function reorderVisibleLayers() {
    const ordered = [...LAYER_DEFS].sort((a, b) => a.order - b.order);
    for (const def of ordered) {
      const entry = state.layers[def.key];
      if (entry && entry.loaded && entry.def.visible && map.hasLayer(entry.leafletLayer)) {
        entry.leafletLayer.bringToFront();
      }
    }
    if (state.layers.quadras && state.layers.quadras.loaded && state.layers.quadras.def.visible) {
      ensureQuadrasHatchPattern();
    }
  }

  async function ensureLayerLoaded(layerKey) {
    const entry = state.layers[layerKey];
    if (!entry) return null;
    if (entry.loaded) return entry;
    if (entry.promise) return entry.promise;

    entry.loading = true;
    renderSidebar();
    renderTabs();
    if (state.activeTab === layerKey) renderTableBody();

    entry.promise = (async () => {
      try {
        const geojson = await fetchLayerGeoJson(entry.def);
        const q = state.searchText.trim().toLowerCase();
        const { leafletLayer, items } = createLeafletLayer(entry.def, geojson, q);
        entry.geojson = geojson;
        entry.leafletLayer = leafletLayer;
        entry.items = items;
        entry.loaded = true;
      } catch (err) {
        console.warn(`Falha ao carregar ${layerKey}:`, err);
        const empty = { type: "FeatureCollection", features: [] };
        const { leafletLayer, items } = createLeafletLayer(entry.def, empty);
        entry.geojson = empty;
        entry.leafletLayer = leafletLayer;
        entry.items = items;
        entry.loaded = true;
      } finally {
        entry.loading = false;
      }

      if (entry.def.visible) {
        entry.leafletLayer.addTo(map);
        reorderVisibleLayers();
      }
      if (layerKey === "curvas_nivel") {
        refreshContourLabels();
      }
      renderSidebar();
      renderTabs();
      renderDownloadsGrid();
      if (state.activeTab === layerKey) {
        renderTableBody();
      }
      return entry;
    })();

    return entry.promise;
  }

  async function init() {
    const sourceBadge = document.getElementById("data-source-badge");
    if (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY) {
      sourceBadge.textContent = "Fonte: Supabase PostGIS";
    }

    for (const def of LAYER_DEFS) {
      const empty = { type: "FeatureCollection", features: [] };
      const { leafletLayer, items } = createLeafletLayer(def, empty);
      state.layers[def.key] = {
        def,
        geojson: empty,
        leafletLayer,
        items,
        loaded: false,
        loading: false,
        promise: null,
      };
    }

    renderSidebar();
    renderTabs();
    renderTableBody();
    renderDownloadsGrid();

    // 1. Carrega primeiro em paralelo as camadas iniciais visíveis (Quadras + Logradouros)
    await Promise.all([
      ensureLayerLoaded("logradouros"),
      ensureLayerLoaded("quadras"),
    ]);
    fitCityExtent();

    // 2. Carrega Curvas de Nível e Drenagem em paralelo em segundo plano;
    //    Lotes fica sob demanda para carregar somente quando o usuário abrir/ativar.
    Promise.all([
      ensureLayerLoaded("curvas_nivel"),
      ensureLayerLoaded("drenagem"),
    ]);
  }

  init();
})();
