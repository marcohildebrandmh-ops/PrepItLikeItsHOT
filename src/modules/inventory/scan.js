P.define('inventory.scan', (use) => {
  const { h, clear, fmtNumber, fmtAge } = use('util');
  const ui = use('ui');
  const net = use('net');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const inv = () => use('inventory');

  const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
  const OFF_FIELDS = 'product_name,product_name_de,product_name_fr,product_name_es,brands,quantity,nutriments,categories_tags';
  const OFF_PRIVACY = 'https://world.openfoodfacts.org/privacy';
  const OFF_DATA = 'https://world.openfoodfacts.org/data';
  const MAX_SIDE = 1280;
  const WATER_TAGS = ['en:waters', 'en:mineral-waters', 'en:spring-waters', 'en:natural-mineral-waters', 'en:still-waters', 'en:drinking-water'];
  const PET_BABY_TAGS = ['en:pet-food', 'en:dog-food', 'en:cat-food', 'en:dogs-food', 'en:cats-food', 'en:baby-foods', 'en:baby-milks', 'en:infant-formulas'];
  const MASS = { kg: 1000, g: 1, mg: 0.001, oz: 28.3495, lb: 453.592 };
  const VOLUME = { l: 1000, dl: 100, cl: 10, ml: 1, floz: 29.5735 };

  const offUrl = (code) => `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`;
  const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

  // Decoders: the native BarcodeDetector where it exists, otherwise the bundled ZXing 1D subset.

  function zxingDecoder() {
    const Z = window.ZXingOneD;
    if (!Z || typeof Z.MultiFormatUPCEANReader !== 'function') return null;
    const hints = new Map();
    const F = Z.BarcodeFormat;
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    const readers = [new Z.MultiFormatUPCEANReader(hints), new Z.Code128Reader()];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    function decodePixels(width, height) {
      const { data } = ctx.getImageData(0, 0, width, height);
      const lum = new Uint8ClampedArray(width * height);
      for (let i = 0, j = 0; j < lum.length; i += 4, j += 1) lum[j] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
      const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(lum, width, height)));
      for (const reader of readers) {
        try {
          const res = reader.decode(bitmap, hints);
          const text = res?.getText?.();
          if (text) return text;
        } catch {
          /* NotFound/Checksum/Format exceptions mean "no barcode in this frame" */
        }
      }
      return null;
    }

    return {
      kind: 'zxing',
      async detect(source) {
        const sw = source.videoWidth || source.naturalWidth || source.width;
        const sh = source.videoHeight || source.naturalHeight || source.height;
        if (!sw || !sh) return null;
        const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
        const w = Math.max(1, Math.round(sw * scale));
        const hgt = Math.max(1, Math.round(sh * scale));
        canvas.width = w;
        canvas.height = hgt;
        ctx.drawImage(source, 0, 0, w, hgt);
        return decodePixels(w, hgt);
      },
    };
  }

  async function createDecoder() {
    if ('BarcodeDetector' in window) {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        const formats = FORMATS.filter((f) => supported.includes(f));
        if (formats.length) {
          const det = new window.BarcodeDetector({ formats });
          return {
            kind: 'native',
            async detect(source) {
              const found = await det.detect(source);
              return found?.[0]?.rawValue || null;
            },
          };
        }
      } catch {
        /* fall back to the bundled decoder */
      }
    }
    return zxingDecoder();
  }

  // Barcode helpers

  function gtinCheck(code) {
    const digits = code.split('').map(Number);
    const check = digits.pop();
    const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
    return (10 - (sum % 10)) % 10 === check;
  }

  function validateCode(raw) {
    const code = String(raw || '').replace(/[\s-]/g, '');
    if (!code) return { code, error: 'empty' };
    if (/^\d+$/.test(code)) {
      if (![8, 12, 13, 14].includes(code.length)) return { code, error: 'length' };
      const upcE = code.length === 8 && /^[01]/.test(code);
      if (!upcE && !gtinCheck(code)) return { code, error: 'check' };
      return { code, gtin: true };
    }
    if (/^[A-Za-z0-9.\- ]{1,48}$/.test(code)) return { code, gtin: false };
    return { code, error: 'chars' };
  }

  function parseQuantity(str) {
    if (!str) return null;
    const s = String(str).toLowerCase().replace(/,/g, '.').replace(/fl\.?\s*oz/g, 'floz');
    const m = s.match(/(?:(\d+)\s*[x×*]\s*)?(\d+(?:\.\d+)?)\s*(kg|mg|g|dl|cl|ml|l|floz|oz|lb)(?![a-z])/);
    if (!m) return null;
    const count = m[1] ? Number(m[1]) : 1;
    const amount = Number(m[2]);
    const unit = m[3];
    if (!amount || !Number.isFinite(amount)) return null;
    if (MASS[unit]) return { count, amount, unit, grams: amount * MASS[unit] };
    return { count, amount, unit, ml: amount * VOLUME[unit] };
  }

  function parseProduct(p, code) {
    const lang = i18n.lang();
    const name = String(p[`product_name_${lang}`] || p.product_name || '').trim();
    const brand = String(p.brands || '').split(',')[0].trim();
    let display = name || brand || code;
    if (name && brand && !name.toLowerCase().includes(brand.toLowerCase())) display = `${name} (${brand})`;
    const tags = Array.isArray(p.categories_tags) ? p.categories_tags : [];
    let category = 'food';
    if (tags.some((x) => WATER_TAGS.includes(x))) category = 'water';
    else if (tags.some((x) => PET_BABY_TAGS.includes(x))) category = 'pets_baby';
    const n = p.nutriments || {};
    let kcal100 = num(n['energy-kcal_100g']);
    let fromKj = false;
    if (kcal100 == null && num(n['energy-kj_100g']) != null) {
      kcal100 = num(n['energy-kj_100g']) / 4.184;
      fromKj = true;
    }
    const qty = parseQuantity(p.quantity);
    const base = qty ? qty.grams ?? qty.ml : null;
    const baseUnit = qty?.grams != null ? 'g' : 'ml';
    const prefill = { name: display.slice(0, 120), category, quantity: qty?.count || 1, unit: 'pack', barcode: code };
    const derivation = [];
    const fmt = (v, d = 0) => fmtNumber(v, { maximumFractionDigits: d });

    if (category === 'water') {
      if (qty?.ml) {
        prefill.litersPerUnit = Math.round(qty.ml) / 1000;
        prefill.unit = 'pcs';
      }
    } else if (kcal100 != null && base) {
      const per = Math.round((kcal100 * base) / 100);
      prefill.kcalPerUnit = per;
      derivation.push(t(fromKj ? 'inventory.scan.deriveKj' : 'inventory.scan.deriveKcal100', { kcal: fmt(kcal100, 1), unit: baseUnit }));
      derivation.push(t('inventory.scan.deriveSize', { size: fmt(base, 1), unit: baseUnit, raw: p.quantity }));
      if (qty.count > 1) derivation.push(t('inventory.scan.derivePack', { count: qty.count }));
      derivation.push(t('inventory.scan.deriveResult', { kcal: fmt(per) }));
      if (baseUnit === 'ml') derivation.push(t('inventory.scan.deriveMl'));
    } else if (kcal100 != null) {
      derivation.push(t('inventory.scan.deriveKcal100', { kcal: fmt(kcal100, 1), unit: 'g' }));
      derivation.push(t('inventory.scan.deriveNoSize'));
    } else {
      derivation.push(t('inventory.scan.deriveNoKcal'));
    }
    return { prefill, derivation, display, brand, quantity: p.quantity || '', kcal100, category };
  }

  async function lookup(code) {
    if (!net.online()) return { status: 'offline' };
    const ok = await net.consent.ask('openfoodfacts', {
      provider: 'Open Food Facts',
      dataSent: t('inventory.scan.consentData'),
      privacyUrl: OFF_PRIVACY,
    });
    if (!ok) return { status: 'declined' };
    const res = await net.fetchJSON(offUrl(code), { timeout: 12000, cacheId: `off:${code}` });
    if (!res.data) {
      if (res.error?.kind === 'http' && res.error.status === 404) return { status: 'notfound' };
      return { status: 'error', error: res.error };
    }
    const data = res.data;
    if (!data || data.status === 0 || !data.product) return { status: 'notfound' };
    return { status: 'found', product: parseProduct(data.product, code), fromCache: res.fromCache, fetchedAt: res.fetchedAt };
  }

  async function imageFromFile(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(file);
      } catch {
        /* try the <img> route below */
      }
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  async function fileToDataUrl(file) {
    const img = await imageFromFile(file);
    const sw = img.width || img.naturalWidth;
    const sh = img.height || img.naturalHeight;
    const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.round(sw * scale);
    c.height = Math.round(sh * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  }

  // UI

  function render(el) {
    const api = inv();
    let decoder = null;
    let stream = null;
    let track = null;
    let running = false;
    let timer = null;
    let torchOn = false;
    let busy = false;
    let disposed = false;

    const status = h('p', { class: 'inv-scan-status', role: 'status', 'aria-live': 'polite' }, t('inventory.scan.preparing'));
    const engineLine = h('p', { class: 'meta-line inv-engine' });
    const video = h('video', { class: 'inv-video-el', playsinline: '', muted: '', autoplay: '', 'aria-label': t('inventory.scan.videoLabel') });
    video.muted = true;
    video.playsInline = true;
    const placeholder = h('div', { class: 'inv-video-off' }, ui.icon('camera', { size: 32 }), h('span', null, t('inventory.scan.cameraOff')));
    const stage = h('div', { class: 'inv-video', dataset: { state: 'off' } }, video, h('div', { class: 'inv-reticle', 'aria-hidden': 'true' }), placeholder);

    const startBtn = ui.button({ icon: 'camera', label: t('inventory.scan.start'), variant: 'primary', attrs: { id: 'inv-scan-start' }, onClick: () => start() });
    const stopBtn = ui.button({ icon: 'camera-off', label: t('inventory.scan.stop'), attrs: { id: 'inv-scan-stop', hidden: true }, onClick: () => stop(true) });
    const torchBtn = ui.button({ icon: 'flashlight', label: t('inventory.scan.torchOn'), variant: 'ghost', attrs: { id: 'inv-scan-torch', hidden: true, 'aria-pressed': 'false' }, onClick: () => toggleTorch() });
    const photoInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'visually-hidden', id: 'inv-scan-photo', tabindex: '-1', 'aria-hidden': 'true' });
    const photoBtn = ui.button({ icon: 'image', label: t('inventory.scan.fromPhoto'), variant: 'ghost', attrs: { id: 'inv-scan-photo-btn' }, onClick: () => photoInput.click() });

    const codeInput = h('input', { id: 'inv-code', type: 'text', class: 'input', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false', maxlength: 48, placeholder: t('inventory.scan.manualPlaceholder'), 'aria-describedby': 'inv-code-hint inv-code-err' });
    const codeErr = h('p', { class: 'field-error', id: 'inv-code-err', hidden: true });
    const result = h('div', { class: 'inv-scan-result', id: 'inv-scan-result', 'aria-live': 'polite' });

    const manualForm = h('form', {
      class: 'inv-manual', novalidate: true,
      on: {
        submit: (e) => {
          e.preventDefault();
          handleCode(codeInput.value, 'manual');
        },
      },
    },
    h('div', { class: 'field' },
      h('label', { class: 'label', for: 'inv-code' }, t('inventory.scan.manualLabel')),
      h('div', { class: 'inv-manual-row' }, codeInput,
        ui.button({ icon: 'search', label: t('inventory.scan.lookup'), variant: 'primary', type: 'submit', attrs: { id: 'inv-code-go' } })),
      h('p', { class: 'hint', id: 'inv-code-hint' }, t('inventory.scan.manualHint')),
      codeErr));

    el.append(
      ui.section({ title: t('inventory.scan.cameraTitle'), lede: t('inventory.scan.cameraLede'), cls: 'inv-scan-cam' },
        stage,
        h('div', { class: 'actions-row' }, startBtn, stopBtn, torchBtn, photoBtn, photoInput),
        status, engineLine),
      ui.section({ title: t('inventory.scan.manualTitle'), lede: t('inventory.scan.manualLede') }, manualForm, result,
        h('p', { class: 'source-line inv-attrib' }, ui.externalLink(OFF_DATA, t('inventory.scan.attribution')), ' · ', t('inventory.scan.privacyNote'))),
      aiBlock());

    function setStatus(msg, level) {
      status.textContent = msg;
      status.dataset.level = level || '';
    }

    function setCodeError(msg) {
      codeErr.textContent = msg || '';
      codeErr.hidden = !msg;
      if (msg) codeInput.setAttribute('aria-invalid', 'true');
      else codeInput.removeAttribute('aria-invalid');
    }

    createDecoder().then((d) => {
      if (disposed) return;
      decoder = d;
      el.dataset.engine = d ? d.kind : 'none';
      if (!d) {
        engineLine.textContent = t('inventory.scan.engineNone');
        startBtn.disabled = true;
        photoBtn.disabled = true;
        setStatus(t('inventory.scan.manualOnly'));
        return;
      }
      engineLine.textContent = t(d.kind === 'native' ? 'inventory.scan.engineNative' : 'inventory.scan.engineZxing');
      if (!navigator.mediaDevices?.getUserMedia) {
        startBtn.disabled = true;
        setStatus(t('inventory.scan.noCameraApi'));
      } else {
        setStatus(t('inventory.scan.ready'));
      }
    }).catch(() => {
      el.dataset.engine = 'none';
      setStatus(t('inventory.scan.manualOnly'));
    });

    async function start() {
      if (running || !decoder) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus(t('inventory.scan.noCameraApi'), 'warning');
        return;
      }
      setStatus(t('inventory.scan.starting'));
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch (err) {
        const key = err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'camDenied'
          : err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError' ? 'camMissing' : 'camError';
        setStatus(t(`inventory.scan.${key}`), 'warning');
        return;
      }
      if (disposed) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        /* autoplay with muted video normally succeeds; frames are still read below */
      }
      track = stream.getVideoTracks()[0] || null;
      const caps = track?.getCapabilities?.() || {};
      torchBtn.hidden = !caps.torch;
      running = true;
      stage.dataset.state = 'on';
      startBtn.hidden = true;
      stopBtn.hidden = false;
      setStatus(t('inventory.scan.scanning'));
      tick();
    }

    async function tick() {
      if (!running) return;
      if (video.readyState >= 2 && !busy) {
        busy = true;
        let code = null;
        try {
          code = await decoder.detect(video);
        } catch {
          code = null;
        }
        busy = false;
        if (code && running) {
          stop(false);
          navigator.vibrate?.(60);
          handleCode(code, 'camera');
          return;
        }
      }
      timer = setTimeout(tick, decoder?.kind === 'native' ? 120 : 260);
    }

    function stop(announce) {
      running = false;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((tr) => tr.stop());
      stream = null;
      track = null;
      torchOn = false;
      video.srcObject = null;
      stage.dataset.state = 'off';
      startBtn.hidden = false;
      stopBtn.hidden = true;
      torchBtn.hidden = true;
      torchBtn.setAttribute('aria-pressed', 'false');
      if (announce) setStatus(t('inventory.scan.stopped'));
    }

    async function toggleTorch() {
      if (!track) return;
      try {
        await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
        torchOn = !torchOn;
        torchBtn.setAttribute('aria-pressed', String(torchOn));
        torchBtn.querySelector('.btn-label').textContent = t(torchOn ? 'inventory.scan.torchOff' : 'inventory.scan.torchOn');
      } catch {
        torchBtn.hidden = true;
      }
    }

    photoInput.addEventListener('change', async () => {
      const file = photoInput.files?.[0];
      photoInput.value = '';
      if (!file || !decoder) return;
      setStatus(t('inventory.scan.decodingPhoto'));
      try {
        const img = await imageFromFile(file);
        const code = await decoder.detect(img);
        if (code) handleCode(code, 'photo');
        else setStatus(t('inventory.scan.photoNone'), 'warning');
      } catch {
        setStatus(t('inventory.scan.photoNone'), 'warning');
      }
    });

    function addButton(prefill, opts = {}) {
      return ui.button({ icon: 'plus', label: t('inventory.scan.addManual'), variant: opts.primary ? 'primary' : 'secondary', attrs: { id: 'inv-scan-add' }, onClick: () => api.openAdd(prefill, opts.form || {}) });
    }

    function message(level, title, text, action) {
      clear(result).appendChild(h('div', { class: ['inv-msg', `inv-msg-${level}`] },
        ui.status(level, title), text ? h('p', null, text) : null, action ? h('div', { class: 'actions-row' }, action) : null));
    }

    async function handleCode(raw, via) {
      const v = validateCode(raw);
      codeInput.value = v.code;
      if (v.error) {
        setCodeError(t(`inventory.scan.err.${v.error}`));
        if (via === 'manual') codeInput.focus();
        return;
      }
      setCodeError(null);
      setStatus(t(via === 'manual' ? 'inventory.scan.lookingUp' : 'inventory.scan.detected', { code: v.code }), 'ok');
      if (!v.gtin) {
        message('unknown', t('inventory.scan.notGtinTitle'), t('inventory.scan.notGtinText'), addButton({ barcode: v.code }, { primary: true }));
        return;
      }
      clear(result).appendChild(h('p', { class: 'meta-line', 'aria-busy': 'true' }, t('inventory.scan.lookingUp', { code: v.code })));
      const res = await lookup(v.code);
      if (disposed) return;
      if (res.status === 'offline') return message('warning', t('inventory.scan.offlineTitle'), t('inventory.scan.offlineText'), addButton({ barcode: v.code }, { primary: true }));
      if (res.status === 'declined') return message('unknown', t('inventory.scan.declinedTitle'), t('inventory.scan.declinedText'), addButton({ barcode: v.code }, { primary: true }));
      if (res.status === 'notfound') return message('watch', t('inventory.scan.notFoundTitle'), t('inventory.scan.notFoundText', { code: v.code }), addButton({ barcode: v.code }, { primary: true }));
      if (res.status === 'error') return message('warning', t('inventory.scan.errorTitle'), net.errorText(res.error), addButton({ barcode: v.code }, { primary: true }));

      const p = res.product;
      const formOpts = { derivation: p.derivation, source: 'off' };
      clear(result).appendChild(h('div', { class: 'inv-product' },
        h('p', { class: 'kicker' }, t('inventory.scan.found')),
        h('h3', { class: 'inv-product-name' }, p.display),
        h('dl', { class: 'facts inv-product-facts' },
          h('div', null, h('dt', null, t('inventory.form.barcode')), h('dd', { class: 'num' }, v.code)),
          p.quantity ? h('div', null, h('dt', null, t('inventory.scan.packageSize')), h('dd', null, p.quantity)) : null,
          p.kcal100 != null ? h('div', null, h('dt', null, t('inventory.scan.energy')), h('dd', { class: 'num' }, `${fmtNumber(p.kcal100, { maximumFractionDigits: 0 })} kcal / 100 g`)) : null,
          h('div', null, h('dt', null, t('inventory.form.category')), h('dd', null, api.categoryLabel(p.category)))),
        p.derivation.length ? h('ul', { class: 'inv-derivation-list' }, p.derivation.map((l) => h('li', { class: 'num' }, l))) : null,
        res.fromCache ? h('p', { class: 'hint' }, t('inventory.scan.fromCache', { age: fmtAge(res.fetchedAt) })) : null,
        h('div', { class: 'actions-row' },
          ui.button({ icon: 'plus', label: t('inventory.scan.reviewAdd'), variant: 'primary', attrs: { id: 'inv-scan-add' }, onClick: () => api.openAdd(p.prefill, formOpts) })),
        h('p', { class: 'source-line' }, ui.externalLink(OFF_DATA, t('inventory.scan.attribution')))));
      api.openAdd(p.prefill, formOpts);
    }

    const onHidden = () => {
      if (document.visibilityState === 'hidden' && running) stop(true);
    };
    document.addEventListener('visibilitychange', onHidden);

    return () => {
      disposed = true;
      stop(false);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }

  function aiBlock() {
    const api = inv();
    let ai = null;
    try {
      ai = P.has('ai') ? P.use('ai') : null;
    } catch {
      ai = null;
    }
    const available = !!(ai && typeof ai.visionAvailable === 'function' && typeof ai.vision === 'function' && ai.visionAvailable());
    if (!available) {
      return ui.section({ title: t('inventory.scan.aiTitle'), lede: t('inventory.scan.aiUnavailable'), cls: 'inv-ai' },
        h('p', null, h('a', { href: use('router').href('settings', 'keys'), class: 'inv-link' }, ui.icon('key-round', { size: 16 }), ' ', t('inventory.scan.aiSetup'))));
    }
    const out = h('div', { class: 'inv-ai-out', 'aria-live': 'polite' });
    const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'visually-hidden', id: 'inv-ai-photo', tabindex: '-1' });
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      file.value = '';
      if (!f) return;
      clear(out).appendChild(h('p', { class: 'meta-line', 'aria-busy': 'true' }, t('inventory.scan.aiWorking')));
      let res;
      try {
        res = await ai.vision(await fileToDataUrl(f));
      } catch (err) {
        res = { ok: false, error: err?.message };
      }
      clear(out);
      const found = res?.ok && Array.isArray(res.items) ? res.items.filter((x) => x && x.name) : [];
      if (!found.length) {
        out.appendChild(h('div', { class: 'inv-msg' }, ui.status('watch', t('inventory.scan.aiNone')), res?.error ? h('p', { class: 'hint' }, String(res.error).slice(0, 240)) : null));
        return;
      }
      out.append(h('p', { class: 'meta-line' }, t('inventory.scan.aiReview', { count: found.length })),
        h('ul', { class: 'inv-list' }, found.map((x) => {
          const cat = api.categories.some((c) => c.id === x.category) ? x.category : 'food';
          const prefill = { name: String(x.name).slice(0, 120), category: cat, quantity: num(x.quantity) ?? 1, unit: api.units.includes(x.unit) ? x.unit : api.category(cat).defaultUnit };
          return h('li', { class: 'inv-row inv-row-ai' },
            h('span', { class: 'inv-row-icon' }, ui.icon(api.category(cat).icon, { size: 20 })),
            h('div', { class: 'inv-row-main' }, h('span', { class: 'inv-row-title' }, prefill.name),
              h('p', { class: 'inv-row-meta' }, h('span', null, api.categoryLabel(cat)), h('span', { class: 'num' }, `${fmtNumber(prefill.quantity)} ${api.unitLabel(prefill.unit)}`))),
            h('div', { class: 'inv-row-actions' }, ui.button({ icon: 'plus', label: t('inventory.scan.aiAdd'), size: 'sm', attrs: { 'aria-label': t('inventory.scan.aiAddNamed', { name: prefill.name }) }, onClick: () => api.openAdd(prefill) })));
        })));
    });
    return ui.section({ title: t('inventory.scan.aiTitle'), lede: t('inventory.scan.aiLede'), cls: 'inv-ai' },
      file,
      h('div', { class: 'actions-row' }, ui.button({ icon: 'image', label: t('inventory.scan.aiButton'), attrs: { id: 'inv-ai-btn' }, onClick: () => file.click() })),
      h('p', { class: 'hint' }, t('inventory.scan.aiPrivacy')),
      out);
  }

  return { render, lookup, parseProduct, parseQuantity, validateCode, createDecoder };
});
