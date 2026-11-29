/*
  Map service: Leaflet map creation behind the OSM tile consent, the main map instance of the
  Map tab, overlays for enabled layers, location markers and focus().
*/
P.define('map', (use) => {
  const util = use('util');
  const store = use('store');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);
  const layers = use('layers');
  const TILE_CONSENT = 'osm-tiles';
  const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';
  const LEAFLET_PREFIX = '<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>';
  const PRIVACY = 'https://osmfoundation.org/wiki/Privacy_Policy';

  let main = null;
  let pendingFocus = null;
  let pickHandler = null;

  const hasTileConsent = () => use('net').consent.has(TILE_CONSENT);

  function askTileConsent() {
    return use('net').consent.ask(TILE_CONSENT, {
      provider: 'OpenStreetMap Foundation',
      dataSent: t('map.consent.tilesData'),
      privacyUrl: PRIVACY,
    });
  }

  function defaultView() {
    const saved = store.get().location?.saved;
    if (saved) return { center: [saved.lat, saved.lon], zoom: 9 };
    return { center: [48, 10], zoom: 4 };
  }

  // Creates a Leaflet map with OSM tiles after consent. Resolves null when consent is refused.
  async function createMap(el, { center, zoom } = {}) {
    const L = window.L;
    if (!L || !el) return null;
    if (!hasTileConsent()) {
      const ok = await askTileConsent();
      if (!ok) return null;
    }
    if (!el.isConnected) return null;
    const motion = use('ui').motionOK();
    const view = defaultView();
    const map = L.map(el, {
      center: center || view.center,
      zoom: zoom ?? view.zoom,
      zoomAnimation: motion,
      fadeAnimation: motion,
      markerZoomAnimation: motion,
      worldCopyJump: true,
      minZoom: 2,
      zoomControl: false,
    });
    L.control.zoom({ zoomInTitle: t('map.zoomIn'), zoomOutTitle: t('map.zoomOut') }).addTo(map);
    map.attributionControl.setPrefix(LEAFLET_PREFIX);
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: OSM_ATTR,
      referrerPolicy: 'strict-origin-when-cross-origin',
      keepBuffer: 1,
      className: 'base-tiles',
    }).addTo(map);
    watchSize(map, el);
    return map;
  }

  // Leaflet measures its container once; re-measure when the layout around it changes size.
  function watchSize(map, el) {
    if (!('ResizeObserver' in window)) return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (el.isConnected && map._loaded) map.invalidateSize({ pan: false });
      });
    });
    ro.observe(el);
    map.on('unload', () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    });
  }

  function locIcon(kind) {
    return window.L.divIcon({ className: `loc-pin loc-pin-${kind}`, iconSize: [22, 22], iconAnchor: [11, 11] });
  }

  // Leaflet writes string tooltips as HTML, so labels (Nominatim names, imported data) go in as text nodes.
  const tipNode = (text) => util.h('span', { class: 'loc-tip' }, String(text ?? ''));

  function drawLocations() {
    if (!main) return;
    const L = window.L;
    const { saved, compare } = store.get().location || {};
    for (const k of ['saved', 'compare']) {
      if (main.markers[k]) {
        main.markers[k].remove();
        main.markers[k] = null;
      }
    }
    if (saved) {
      main.markers.saved = L.marker([saved.lat, saved.lon], { icon: locIcon('saved'), keyboard: false, zIndexOffset: 1000, title: t('map.location.savedMarker') })
        .bindTooltip(tipNode(saved.label || t('map.location.savedMarker')), { direction: 'top', offset: [0, -10] }).addTo(main.map);
    }
    if (compare) {
      main.markers.compare = L.marker([compare.lat, compare.lon], { icon: locIcon('compare'), keyboard: false, zIndexOffset: 900, title: t('map.location.compareMarker') })
        .bindTooltip(tipNode(compare.label || t('map.location.compareMarker')), { direction: 'top', offset: [0, -10] }).addTo(main.map);
    }
  }

  function setPick(p) {
    if (!main) return;
    if (main.markers.pick) {
      main.markers.pick.remove();
      main.markers.pick = null;
    }
    if (p) main.markers.pick = window.L.marker([p.lat, p.lon], { icon: locIcon('pick'), keyboard: false, zIndexOffset: 1100 }).addTo(main.map);
  }

  function removeOverlay(id) {
    const o = main?.overlays.get(id);
    if (o) {
      o.remove();
      main.overlays.delete(id);
    }
  }

  function renderOverlay(id) {
    if (!main) return;
    removeOverlay(id);
    const layer = layers.get(id);
    if (!layer || !layers.enabled(id) || typeof layer.render !== 'function') return;
    if (!layers.hasConsent(layer)) return;
    const r = layers.result(id);
    const data = layer.tiles && !layer.fetch ? { tiles: true } : (r?.data ?? layers.data(id)?.data);
    if (data == null) return;
    try {
      const ov = layer.render(window.L, main.map, data);
      if (ov) {
        ov.addTo(main.map);
        main.overlays.set(id, ov);
      }
    } catch (err) {
      console.error(`map: rendering layer ${id} failed`, err);
    }
  }

  function renderAllOverlays() {
    if (!main) return;
    for (const id of [...main.overlays.keys()]) removeOverlay(id);
    for (const l of layers.enabledLayers()) renderOverlay(l.id);
  }

  function highlight(lat, lon) {
    if (!main) return;
    if (main.markers.focus) main.markers.focus.remove();
    main.markers.focus = window.L.circleMarker([lat, lon], { radius: 16, weight: 3, fill: false, className: 'lyr-focus', interactive: false }).addTo(main.map);
  }

  function openPopupFor(layerId, key) {
    const ov = main?.overlays.get(layerId);
    if (!ov || key == null || typeof ov.eachLayer !== 'function') return;
    ov.eachLayer((m) => {
      if (m.feature?.id === key && typeof m.openPopup === 'function') m.openPopup();
    });
  }

  function applyFocus(f) {
    if (!main || !f) return;
    const z = f.zoom ?? Math.max(main.map.getZoom(), 9);
    main.map.setView([f.lat, f.lon], z, { animate: use('ui').motionOK() });
    highlight(f.lat, f.lon);
    if (f.layerId != null) openPopupFor(f.layerId, f.key);
  }

  // Centers the main map on a point; navigates to the Map tab when it is not on screen.
  function focus(lat, lon, zoom, opts = {}) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return;
    const f = { lat: Number(lat), lon: Number(lon), zoom, ...opts };
    if (main && main.map.getContainer().isConnected) {
      applyFocus(f);
      main.map.getContainer().scrollIntoView({ block: 'nearest', behavior: use('ui').motionOK() ? 'smooth' : 'auto' });
      return;
    }
    pendingFocus = f;
    const router = use('router');
    const cur = router.current();
    if (cur.section !== 'map' || cur.tab !== 'map') router.go(router.href('map', 'map'));
  }

  async function mountMain(el, { ask = true } = {}) {
    unmountMain();
    if (!ask && !hasTileConsent()) return null;
    const f = pendingFocus;
    const map = await createMap(el, f ? { center: [f.lat, f.lon], zoom: f.zoom ?? 10 } : {});
    if (!map) return null;
    main = { map, el, overlays: new Map(), markers: {} };
    layers.setCenterProvider(() => (main ? main.map.getCenter() : null));
    map.on('click', (e) => pickHandler?.({ lat: e.latlng.lat, lon: util.round(((e.latlng.lng + 540) % 360) - 180, 6) }));
    drawLocations();
    renderAllOverlays();
    if (pendingFocus) {
      applyFocus(pendingFocus);
      pendingFocus = null;
    }
    return map;
  }

  function unmountMain() {
    if (!main) return;
    try {
      main.map.remove();
    } catch {
      /* the container may already be detached */
    }
    main = null;
  }

  events.on('layer:data', ({ id, loading } = {}) => {
    if (!loading) renderOverlay(id);
  });
  events.on('theme:change', () => renderAllOverlays());
  events.on('state:change', (changed) => {
    if (!main) return;
    if (changed.includes('location')) drawLocations();
    if (changed.includes('byo')) renderAllOverlays();
  });

  return {
    createMap,
    focus,
    instance: () => main?.map || null,
    hasTileConsent,
    askTileConsent,
    mountMain,
    unmountMain,
    setPick,
    onPick: (fn) => { pickHandler = fn; },
    takePendingFocus: () => pendingFocus,
    renderOverlay,
    TILE_CONSENT,
    layers,
    all: () => layers.all(),
    get: (id) => layers.get(id),
    data: (id) => layers.data(id),
    refresh: (id, o) => layers.refresh(id, o),
    enabled: (id) => layers.enabled(id),
    setEnabled: (id, on) => layers.setEnabled(id, on),
  };
});
