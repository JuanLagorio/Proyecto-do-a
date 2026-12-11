/* ════════════════════════════════════════════════════════════════
   DOÑA SOL · Tienda
   Catálogo, filtros, carrito y envío del pedido por WhatsApp.
   Los datos y la configuración están en js/productos.js
   ════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const D = window.DONASOL;
  if (!D) return;
  document.documentElement.classList.add('js');

  /* ─── Utilidades ─────────────────────────────────────────────── */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const byId = Object.fromEntries(D.productos.map(p => [p.id, p]));
  const CATS = Object.keys(D.categorias);

  const ICON = id => `<svg class="ico" aria-hidden="true"><use href="#${id}"/></svg>`;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const isNum = v => typeof v === 'number' && isFinite(v);
  const money = n => `${D.moneda} ${Math.round(n).toLocaleString('es-UY')}`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const waUrl = text => `https://wa.me/${D.whatsapp}` + (text ? `?text=${encodeURIComponent(text)}` : '');
  const tintOf = p => `var(--tint-${p.cat})`;
  const zoomAttr = (p, factor = 1) => p.zoom ? ` style="--z:${(p.zoom * factor).toFixed(2)}"` : '';
  const sizeOk = (id, t) => !!byId[id] && byId[id].tamanos.some(s => s.t === t);
  const sizeObj = (id, t) => byId[id] && byId[id].tamanos.find(x => x.t === t);
  const priceOf = (id, t) => { const s = sizeObj(id, t); return s ? s.precio : null; };
  /* Botellas (1 L, 500 ml…): precio fijo en productos.js, por encargue o en la fábrica */
  const isBottle = s => !!s && isNum(s.botella);
  const bottleLine = (id, t) => isBottle(sizeObj(id, t)) ? 'Por encargue o en la fábrica' : '';
  /* Foto según el tamaño: si el tamaño elegido tiene foto propia (la botella), se ve esa.
     Las fotos de botella son verticales: sin zoom propio van casi sin agrandar, para no cortar la tapa */
  const look = (p, t) => { const s = sizeObj(p.id, t); return s && s.img ? { img: s.img, zoom: s.zoom || (s.cover ? null : 1.05), cover: s.cover, fondo: s.fondo } : p; };
  let hasPrices = false;

  /* Kits de a litro: precio fijo, puesto en productos.js (esos tamaños no están en el panel) */
  const kitById = Object.fromEntries((D.kits || []).map(k => [k.id, k]));
  const comboKits = k => (k.combo || []).map(id => kitById[id]).filter(Boolean);
  const kitPrice = k => isNum(k.precio) ? k.precio : null;
  const kitSum = k => {
    if (isNum(k.porSeparado)) return k.porSeparado;
    const subs = comboKits(k);
    return subs.length && subs.every(s => isNum(s.porSeparado)) ? subs.reduce((a, s) => a + s.porSeparado, 0) : null;
  };
  const kitText = k => k.incluye
    || (k.combo ? comboKits(k).map(s => `${s.nombre}: ${kitText(s)}`).join(' + ')
      : (k.items || []).map(i => Array.isArray(i) ? i[1] : i.p || i).join(', '));

  const store = {
    get(k, fb) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* almacenamiento no disponible */ } }
  };

  D.productos.forEach(p => {
    p._s = norm([p.nombre, p.desc, D.categorias[p.cat], p.tamanos.map(s => s.t).join(' ')].join(' '));
  });

  /* ─── Datos fijos en la página ───────────────────────────────── */
  const GREETING = '¡Hola, Doña Sol! Quería hacer una consulta.';
  $$('[data-wa]').forEach(a => { a.href = waUrl(GREETING); });
  $$('[data-wa-number]').forEach(el => { el.textContent = D.whatsappVisible; });
  $$('[data-count-products]').forEach(el => { el.textContent = D.productos.length; });
  $$('[data-line-count]').forEach(el => {
    const cats = D.lineas[el.dataset.lineCount] || [];
    el.textContent = D.productos.filter(p => cats.includes(p.cat)).length;
  });
  $$('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

  /* ─── Páginas ────────────────────────────────────────────────────
     Cada sección del menú es una página propia: se muestra una por vez
     según el #ancla de la dirección, y el botón Atrás del navegador
     vuelve a la anterior. */
  const main = $('main');
  const pages = $$('main > [data-page]');
  const pageLinks = $$('.nav__links a, .menu__links a');
  const BASE_TITLE = document.title;
  let page = null;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  function resolve(hash) {
    let el = null;
    try { if (hash && hash.length > 1) el = document.getElementById(decodeURIComponent(hash.slice(1))); } catch (e) { /* ancla inválida */ }
    const host = el && el.closest('main > [data-page]');
    return host ? { name: host.dataset.page, el } : { name: page || 'inicio', el: null };
  }

  const titleFor = name => {
    const titled = pages.find(s => s.dataset.page === name && s.dataset.title);
    return titled ? `${titled.dataset.title} · Doña Sol` : BASE_TITLE;
  };

  function showPage(hash, y) {
    const { name, el } = resolve(hash);
    const first = pages.find(s => s.dataset.page === name);
    const changed = name !== page;
    if (changed) {
      const initial = page === null;
      page = name;
      pages.forEach(s => { s.hidden = s.dataset.page !== name; });
      document.body.dataset.page = name;
      document.title = titleFor(name);
      pageLinks.forEach(a => {
        if (resolve(a.getAttribute('href')).name === name) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      if (!initial && !reduced) {
        main.classList.remove('page-in');
        void main.offsetWidth;
        main.classList.add('page-in');
      }
      if (!initial) pageViewed();
    }
    const behavior = changed || reduced ? 'auto' : 'smooth';
    if (isNum(y)) window.scrollTo(0, y);
    else if (el && el !== first) el.scrollIntoView({ behavior });
    else window.scrollTo({ top: 0, behavior });
    return changed;
  }

  function navigate(hash) {
    if (hash !== location.hash) {
      history.replaceState({ y: window.scrollY }, '');
      history.pushState(null, '', hash);
    }
    if (!showPage(hash)) return;
    // Lectores de pantalla: llevar el foco al título de la página nueva
    const target = resolve(hash).el || pages.find(s => s.dataset.page === page);
    const title = target && $('h1, h2', target);
    if (title) {
      title.setAttribute('tabindex', '-1');
      title.focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', () => {
    const st = history.state;
    showPage(location.hash, st && isNum(st.y) ? st.y : undefined);
  });

  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.target || a.getAttribute('href').length < 2) return;
    e.preventDefault();
    navigate(a.getAttribute('href'));
  });

  $$('[data-top]').forEach(b => b.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }));

  showPage(location.hash);

  /* ─── Métricas ───────────────────────────────────────────────────
     Google Analytics y Clarity, con los IDs de js/productos.js → analitica.
     Hasta que la persona acepta el aviso de cookies, Google mide sin
     guardar cookies (modo de consentimiento) y Clarity no se carga. */
  const AN = D.analitica || {};
  // v2: desde que está el píxel de Meta se le vuelve a preguntar a todos una vez
  const CONSENT_KEY = window.DONASOL_COOKIES || 'donasol.cookies.v2';
  let consent = store.get(CONSENT_KEY, null);   // 'si' | 'no' | null = todavía no respondió
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  const track = (name, params = {}) => { if (AN.google) window.gtag('event', name, params); };
  /* Google no registra solo los cambios de #sección: cada página se avisa a mano
     (showPage la llama al cambiar de sección; la primera la manda gtag config) */
  function pageViewed() { track('page_view', { page_title: document.title, page_location: location.href }); }

  /* Píxel de Meta: el código base está en el <head> de index.html y no manda
     nada sin permiso. Un mismo clic nunca manda dos veces el mismo evento.
     PageView va uno solo por visita (el del <head>): cambiar de sección no
     suma otro, y Meta igual descarta un segundo PageView en la misma carga. */
  const META = !!window.META_PIXEL_ID && typeof window.fbq === 'function';
  let clickNo = 0, inClick = false, metaClickNo = -1;
  const metaThisClick = new Set();
  document.addEventListener('click', () => {
    clickNo++;
    inClick = true;
    setTimeout(() => { inClick = false; }, 0);
  }, true);
  function meta(event, params, key = '') {
    if (!META) return;
    if (inClick) {
      if (metaClickNo !== clickNo) { metaThisClick.clear(); metaClickNo = clickNo; }
      const k = `${event}|${key}`;
      if (metaThisClick.has(k)) return;
      metaThisClick.add(k);
    }
    window.fbq('track', event, Object.assign({ currency: 'UYU' }, params));
  }
  /* Líneas del pedido → datos de Meta (los kits van como "kit-cocina", igual que en Google) */
  const metaItem = i => i.kit
    ? { id: `kit-${i.kit}`, name: kitById[i.kit].nombre, price: kitPrice(kitById[i.kit]), q: i.q }
    : { id: i.id, name: `${byId[i.id].nombre} (${i.t})`, price: priceOf(i.id, i.t), q: i.q };
  function metaContent(list) {
    const items = list.map(metaItem);
    const out = {
      content_type: 'product',
      content_ids: items.map(x => x.id),
      contents: items.map(x => isNum(x.price) ? { id: x.id, quantity: x.q, item_price: x.price } : { id: x.id, quantity: x.q }),
      num_items: items.reduce((a, x) => a + x.q, 0)
    };
    if (items.length === 1) out.content_name = items[0].name;
    const priced = items.filter(x => isNum(x.price));
    if (priced.length) out.value = priced.reduce((a, x) => a + x.price * x.q, 0);
    return out;
  }

  function loadScript(src) {
    const s = document.createElement('script');
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  }

  if (AN.google) {
    window.gtag('consent', 'default', {
      analytics_storage: consent === 'si' ? 'granted' : 'denied',
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
    });
    window.gtag('js', new Date());
    window.gtag('config', AN.google);
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(AN.google)}`);
  }

  function loadClarity() {
    if (!AN.clarity || window.clarity) return;
    window.clarity = function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(AN.clarity)}`);
    window.clarity('consent');
  }
  if (consent === 'si') loadClarity();

  const cookiesBox = $('#cookies');
  function setConsent(v) {
    const was = consent;
    consent = v;
    store.set(CONSENT_KEY, v);
    if (AN.google) window.gtag('consent', 'update', { analytics_storage: v === 'si' ? 'granted' : 'denied' });
    // La visita de entrada se mandó sin cookies: al aceptar se vuelve a avisar, ya contada
    if (v === 'si' && was !== 'si') pageViewed();
    if (v === 'si') loadClarity();
    else if (window.clarity) window.clarity('consent', false);
    // Meta: con permiso se carga el píxel y salen los eventos que esperaban
    if (META) {
      if (v === 'si') { window.loadMetaPixel(); window.fbq('consent', 'grant'); }
      else window.fbq('consent', 'revoke');
    }
    cookiesBox.hidden = true;
  }
  if ((AN.google || AN.clarity || META) && !consent) cookiesBox.hidden = false;
  cookiesBox.addEventListener('click', e => {
    const b = e.target.closest('[data-cookies]');
    if (b) setConsent(b.dataset.cookies);
  });
  $$('[data-cookies-open]').forEach(b => b.addEventListener('click', () => {
    cookiesBox.hidden = false;
    $('[data-cookies="si"]', cookiesBox).focus();
  }));

  /* Productos en el formato de comercio electrónico de Google */
  const gaItem = (id, t, q) => {
    const p = byId[id];
    const pr = priceOf(id, t);
    const item = { item_id: id, item_name: p.nombre, item_category: D.categorias[p.cat], item_variant: t, quantity: q };
    if (isNum(pr)) item.price = pr;
    return item;
  };
  const gaKit = (k, q) => {
    const pr = kitPrice(k);
    const item = { item_id: `kit-${k.id}`, item_name: k.nombre, item_category: 'Kits', quantity: q };
    if (isNum(pr)) item.price = pr;
    return item;
  };
  const gaList = list => ({ currency: 'UYU', value: total(list), items: list.map(i => i.kit ? gaKit(kitById[i.kit], i.q) : gaItem(i.id, i.t, i.q)) });

  /* Teléfono, email, WhatsApp e Instagram (el envío del pedido se mide aparte) */
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="tel:"], a[href^="mailto:"], a[href*="wa.me/"], a[href*="instagram.com/"]');
    if (!a || a.id === 'sendOrder' || a.id === 'sentAgain') return;
    const href = a.getAttribute('href');
    const host = a.closest('[id]');
    const metodo = href.startsWith('tel:') ? 'telefono' : href.startsWith('mailto:') ? 'email' : href.includes('instagram.com/') ? 'instagram' : 'whatsapp';
    const ubicacion = (host && host.id) || a.classList[0] || '';
    track('contacto', { metodo, ubicacion });
    if (metodo !== 'instagram') meta('Contact', { content_name: metodo, content_category: ubicacion });
  });

  /* ─── Diálogos ───────────────────────────────────────────────── */
  function openDialog(d) {
    if (!d.open) d.showModal();
  }
  function closeDialog(d) {
    return new Promise(resolve => {
      if (!d.open) return resolve();
      if (reduced) { d.close(); return resolve(); }
      if (d.classList.contains('is-closing')) return;
      d.classList.add('is-closing');
      let timer;
      const done = () => {
        clearTimeout(timer);
        d.removeEventListener('animationend', onEnd);
        d.classList.remove('is-closing');
        if (d.open) d.close();
        resolve();
      };
      const onEnd = e => { if (e.target === d) done(); };
      d.addEventListener('animationend', onEnd);
      timer = setTimeout(done, 450);
    });
  }
  $$('dialog').forEach(d => {
    d.addEventListener('cancel', e => { e.preventDefault(); closeDialog(d); });
    d.addEventListener('click', e => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) closeDialog(d);
    });
    d.addEventListener('click', e => {
      const el = e.target.closest('[data-close], .menu__links a');
      if (!el || !d.contains(el)) return;
      const href = el.getAttribute('href');
      if (href && href.startsWith('#')) {
        e.preventDefault();
        closeDialog(d).then(() => navigate(href));
      } else {
        closeDialog(d);
      }
    });
  });

  /* ─── Navegación ─────────────────────────────────────────────── */
  const nav = $('#nav');
  const menu = $('#menu');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 12);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  $('#menuOpen').addEventListener('click', () => openDialog(menu));
  $$('.menu__links a').forEach((a, i) => a.style.setProperty('--i', i));

  /* ─── Carrito: estado ────────────────────────────────────────── */
  const CART_KEY = 'donasol.pedido.v1';
  const CLIENT_KEY = 'donasol.cliente.v1';
  /* Cada línea del pedido es un producto { id, t, q } o un kit { kit, q } */
  const lineOk = i => i.kit ? !!kitById[i.kit] : sizeOk(i.id, i.t);
  const sameLine = (a, b) => a.kit || b.kit ? a.kit === b.kit : a.id === b.id && a.t === b.t;
  const linePrice = i => i.kit ? kitPrice(kitById[i.kit]) : priceOf(i.id, i.t);

  let cart = store.get(CART_KEY, []);
  if (!Array.isArray(cart)) cart = [];
  cart = cart.filter(i => i && lineOk(i) && i.q > 0);

  const lineIdx = line => cart.findIndex(i => sameLine(i, line));
  const lineQty = line => { const i = lineIdx(line); return i > -1 ? cart[i].q : 0; };
  const qtyOf = (id, t) => lineQty({ id, t });
  const inCart = id => cart.some(i => i.id === id);
  const units = (list = cart) => list.reduce((a, i) => a + i.q, 0);
  const total = (list = cart) => list.reduce((a, i) => { const p = linePrice(i); return isNum(p) ? a + p * i.q : a; }, 0);
  const allPriced = (list = cart) => list.length > 0 && list.every(i => isNum(linePrice(i)));
  const somePriced = (list = cart) => list.some(i => isNum(linePrice(i)));
  const kitSavings = (list = cart) => list.reduce((a, i) => {
    const k = i.kit && kitById[i.kit];
    const p = k && kitPrice(k);
    const s = k && kitSum(k);
    return isNum(p) && isNum(s) && s > p ? a + (s - p) * i.q : a;
  }, 0);
  // "1 kit + 2 productos"
  const linesText = (list = cart) => {
    const kits = list.filter(i => i.kit).length;
    const prods = list.length - kits;
    return [kits && plural(kits, 'kit', 'kits'), prods && plural(prods, 'producto', 'productos')].filter(Boolean).join(' + ');
  };

  function setLine(line, q) {
    if (!lineOk(line)) return;
    q = Math.max(0, Math.min(999, Math.floor(q) || 0));
    const before = lineQty(line);
    const i = lineIdx(line);
    if (q === 0) { if (i > -1) cart.splice(i, 1); }
    else if (i > -1) cart[i].q = q;
    else cart.push(Object.assign({}, line, { q }));
    sent = false;
    store.set(CART_KEY, cart);
    onCartChange();
    if (q !== before) track(q > before ? 'add_to_cart' : 'remove_from_cart', gaList([Object.assign({}, line, { q: Math.abs(q - before) })]));
    if (q > before) {
      const added = Object.assign({}, line, { q: q - before });
      meta('AddToCart', Object.assign(metaContent([added]), { quantity: q - before }), line.kit ? `kit-${line.kit}` : `${line.id}|${line.t}`);
    }
  }
  const setQty = (id, t, q) => setLine({ id, t }, q);
  const addOne = (id, t) => setQty(id, t, qtyOf(id, t) + 1);

  const newCode = () => {
    const d = new Date();
    const mmdd = String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    return `DS-${mmdd}-${Math.floor(100 + Math.random() * 900)}`;
  };
  let orderCode = newCode();
  let sent = false;
  let trackedOrder = null;

  /* ─── Catálogo ───────────────────────────────────────────────── */
  const grid = $('#grid');
  const chips = $('#chips');
  const search = $('#search');
  const resultCount = $('#resultCount');
  const askWa = $('#askWa');
  let active = new Set(CATS);
  let query = '';
  let shownCount = 0;
  const selSize = {};
  // De entrada, el primer tamaño que no sea botella (el bidón)
  const defSize = p => (p.tamanos.find(s => !isBottle(s)) || p.tamanos[0]).t;
  const sizeOf = p => selSize[p.id] && sizeOk(p.id, selSize[p.id]) ? selSize[p.id] : defSize(p);
  const isAll = () => active.size === CATS.length;

  const buyHTML = (q, label = 'Agregar') => q > 0
    ? `<div class="stepper">
         <button type="button" data-act="dec" aria-label="Quitar uno">${ICON(q === 1 ? 'i-trash' : 'i-minus')}</button>
         <output aria-live="polite">${q}<small>en tu pedido</small></output>
         <button type="button" data-act="inc" aria-label="Agregar uno más">${ICON('i-plus')}</button>
       </div>`
    : `<button type="button" class="btn-add" data-act="add">${ICON('i-plus')} ${label}</button>`;

  function sizesHTML(p, t) {
    if (p.tamanos.length === 1) {
      return `<div class="sizes"><span class="size size--static">${esc(p.tamanos[0].t)}</span></div>`;
    }
    return `<div class="sizes" role="group" aria-label="Presentación">` +
      p.tamanos.map(s => `<button type="button" class="size" data-act="size" data-size="${esc(s.t)}" aria-pressed="${s.t === t}">${esc(s.t)}</button>`).join('') +
      `</div>`;
  }

  const priceText = (id, t) => { const pr = priceOf(id, t); return isNum(pr) ? money(pr) : 'Consultar'; };

  const bottleHTML = (p, t, cls) => {
    if (!p.tamanos.some(isBottle)) return '';
    const b = bottleLine(p.id, t);
    return `<p class="${cls}"${b ? '' : ' hidden'}>${ICON('i-pin')}<span>${esc(b)}</span></p>`;
  };

  function cardHTML(p, i) {
    const t = sizeOf(p);
    const L = look(p, t);
    return `
      <article class="card${inCart(p.id) ? ' in-cart' : ''}" data-id="${p.id}" style="--i:${i % 12};--tint:${tintOf(p)}">
        <button class="card__media${L.cover ? ' card__media--cover' : ''}${L.fondo ? ' has-fondo' : ''}"${L.fondo ? ` style="--fondo:${L.fondo}"` : ''} type="button" data-act="quick" aria-label="Ver detalles de ${esc(p.nombre)}">
          <span class="card__cat">${esc(D.categorias[p.cat])}</span>
          <span class="card__check" aria-hidden="true">${ICON('i-check')}</span>
          <img src="${L.img}" alt="${esc(p.nombre)}" loading="lazy" decoding="async"${zoomAttr(L)}>
        </button>
        <div class="card__body">
          <h3 class="card__name" data-act="quick">${esc(p.nombre)}</h3>
          <p class="card__desc">${esc(p.desc)}</p>
          ${sizesHTML(p, t)}
          ${bottleHTML(p, t, 'card__bottle')}
          <div class="card__foot">
            ${hasPrices ? `<span class="card__price">${priceText(p.id, t)}</span>` : ''}
            <div class="buy">${buyHTML(qtyOf(p.id, t))}</div>
          </div>
        </div>
      </article>`;
  }

  function updateBuy(container, q, label) {
    const step = $('.stepper', container);
    if (q > 0 && step) {
      $('output', step).innerHTML = `${q}<small>en tu pedido</small>`;
      $('[data-act="dec"] use', step).setAttribute('href', q === 1 ? '#i-trash' : '#i-minus');
    } else {
      container.innerHTML = buyHTML(q, label);
    }
  }

  function updateCard(card) {
    const p = byId[card.dataset.id];
    if (!p) return;
    const t = sizeOf(p);
    $$('.size[data-size]', card).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === t)));
    updateBuy($('.buy', card), qtyOf(p.id, t));
    card.classList.toggle('in-cart', inCart(p.id));
    const price = $('.card__price', card);
    if (price) price.textContent = priceText(p.id, t);
    const bottle = $('.card__bottle', card);
    if (bottle) { const b = bottleLine(p.id, t); bottle.hidden = !b; $('span', bottle).textContent = b; }
    const L = look(p, t), media = $('.card__media', card), im = $('img', media);
    if (im.getAttribute('src') !== L.img) {
      im.src = L.img;
      im.style.cssText = L.zoom ? `--z:${L.zoom}` : '';
      media.classList.toggle('card__media--cover', !!L.cover);
      media.classList.toggle('has-fondo', !!L.fondo);
      media.style.cssText = L.fondo ? `--fondo:${L.fondo}` : '';
    }
  }

  const countCat = c => D.productos.filter(p => p.cat === c).length;

  function renderChips() {
    const all = isAll();
    chips.innerHTML =
      `<button class="chip" type="button" data-cat="all" aria-pressed="${all}">Todos <small>${D.productos.length}</small></button>` +
      CATS.map(c => `<button class="chip" type="button" data-cat="${c}" aria-pressed="${!all && active.has(c)}">${esc(D.categorias[c])} <small>${countCat(c)}</small></button>`).join('');
  }

  function renderGrid() {
    const words = norm(query.trim()).split(/\s+/).filter(Boolean);
    const list = D.productos.filter(p => active.has(p.cat) && words.every(w => p._s.includes(w)));
    shownCount = list.length;
    grid.innerHTML = list.map(cardHTML).join('');

    const q = query.trim();
    let txt = plural(list.length, 'producto', 'productos');
    if (q) txt += ` para “${q}”`;
    if (!isAll()) txt += ` en ${Array.from(active).map(c => D.categorias[c]).join(', ')}`;
    resultCount.textContent = txt;

    askWa.href = waUrl(q
      ? `¡Hola, Doña Sol! ¿Tienen ${q}?`
      : '¡Hola, Doña Sol! Estoy buscando un producto que no encontré en la web.');
  }

  function setFilter(cats) {
    active = new Set(cats);
    renderChips();
    renderGrid();
  }

  /* Si la lista ya se scrolleó, vuelve al primer producto, justo debajo de la barra fija.
     La barra se mide por su `top` de CSS: con pocos productos la sección la empuja hacia arriba. */
  function toListStart() {
    const bar = $('#shopBar');
    const barBottom = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight;
    const y = resultCount.getBoundingClientRect().top - barBottom - 14;
    if (y < 0) window.scrollTo({ top: window.scrollY + y, behavior: reduced ? 'auto' : 'smooth' });
  }

  chips.addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    const c = b.dataset.cat;
    if (c === 'all' || (!isAll() && active.size === 1 && active.has(c))) setFilter(CATS);
    else setFilter([c]);
    track('ver_categoria', { categoria: isAll() ? 'Todos' : D.categorias[c] });
    toListStart();
    // renderChips() reemplazó los botones: se busca el nuevo y se lo deja a la vista dentro de la barra
    const nb = $(`[data-cat="${c}"]`, chips);
    const cr = chips.getBoundingClientRect(), br = nb.getBoundingClientRect();
    const dx = br.left < cr.left ? br.left - cr.left - 8 : br.right > cr.right ? br.right - cr.right + 8 : 0;
    if (dx) chips.scrollBy({ left: dx, behavior: reduced ? 'auto' : 'smooth' });
  });

  let searchTimer, searchTrackTimer, lastSearch = '';
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      query = search.value;
      if (query.trim() && !isAll()) { active = new Set(CATS); renderChips(); }
      renderGrid();
    }, 120);
    // La búsqueda se mide cuando la persona deja de escribir, no letra por letra
    clearTimeout(searchTrackTimer);
    searchTrackTimer = setTimeout(() => {
      const term = norm(search.value.trim());
      if (term.length < 2 || term === lastSearch) return;
      lastSearch = term;
      track('search', { search_term: term });
      if (!shownCount) track('busqueda_sin_resultados', { search_term: term });
    }, 1500);
  });

  function clearSearch() { query = ''; search.value = ''; }

  $$('[data-line], [data-line-link]').forEach(a => {
    a.addEventListener('click', () => {
      const linea = a.dataset.line || a.dataset.lineLink;
      const cats = D.lineas[linea];
      if (!cats) return;
      clearSearch();
      setFilter(cats);
      track('ver_linea', { linea });
    });
  });

  grid.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const card = el.closest('.card');
    const p = byId[card.dataset.id];
    const t = sizeOf(p);
    switch (el.dataset.act) {
      case 'quick':
        openQuick(p.id);
        break;
      case 'size':
        selSize[p.id] = el.dataset.size;
        updateCard(card);
        break;
      case 'add':
        addOne(p.id, t);
        flyFrom($('.card__media img', card), look(p, t));
        toastAdded(p, t);
        focusIn($('.buy', card), 'inc');
        break;
      case 'inc':
        addOne(p.id, t);
        break;
      case 'dec':
        setQty(p.id, t, qtyOf(p.id, t) - 1);
        if (!qtyOf(p.id, t)) focusIn($('.buy', card), 'add');
        break;
    }
  });

  function focusIn(container, act) {
    const el = container && $(`[data-act="${act}"]`, container);
    if (el) el.focus({ preventScroll: true });
  }

  /* ─── Vista rápida ───────────────────────────────────────────── */
  const quick = $('#quick');
  const quickMedia = $('#quickMedia');
  const quickSizes = $('#quickSizes');
  const quickBuy = $('#quickBuy');
  let quickId = null;

  function openQuick(id) {
    const p = byId[id];
    if (!p) return;
    quickId = id;
    quick.style.setProperty('--tint', tintOf(p));
    $('#quickCat').textContent = D.categorias[p.cat];
    $('#quickName').textContent = p.nombre;
    $('#quickDesc').textContent = p.desc;
    $('#quickAsk').href = waUrl(`¡Hola, Doña Sol! Quería consultar por: ${p.nombre}.`);
    renderQuick(true);
    openDialog(quick);
    track('view_item', gaList([{ id, t: sizeOf(p), q: 1 }]));
    meta('ViewContent', metaContent([{ id, t: sizeOf(p), q: 1 }]), id);
  }

  function renderQuick(full) {
    const p = byId[quickId];
    if (!p) return;
    const t = sizeOf(p);
    if (full) {
      quickSizes.innerHTML = p.tamanos.length === 1
        ? `<span class="size size--static">${esc(t)}</span>`
        : p.tamanos.map(s => `<button type="button" class="size" data-act="size" data-size="${esc(s.t)}" aria-pressed="${s.t === t}">${esc(s.t)}</button>`).join('');
    } else {
      $$('.size[data-size]', quickSizes).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === t)));
    }
    const L = look(p, t), qi = $('img', quickMedia);
    if (full || !qi || qi.getAttribute('src') !== L.img) {
      quickMedia.className = 'quick__media' + (L.cover ? ' is-cover' : '') + (L.fondo ? ' has-fondo' : '');
      quickMedia.style.cssText = L.fondo ? `--fondo:${L.fondo}` : '';
      quickMedia.innerHTML = `<img src="${L.img}" alt="${esc(p.nombre)}"${zoomAttr(L, .95)}>`;
    }
    const pr = priceOf(p.id, t);
    $('#quickPrice').textContent = hasPrices ? (isNum(pr) ? money(pr) : 'Precio a confirmar') : '';
    const qBottle = $('#quickBottle'), qb = bottleLine(p.id, t);
    qBottle.hidden = !qb;
    $('span', qBottle).textContent = qb;

    let buy = $('.buy', quickBuy);
    if (!buy || full) {
      quickBuy.innerHTML = `<div class="buy"></div><button type="button" class="quick__go" data-act="gocart" hidden></button>`;
      buy = $('.buy', quickBuy);
    }
    updateBuy(buy, qtyOf(p.id, t), 'Agregar a mi pedido');
    const go = $('.quick__go', quickBuy);
    const n = units();
    go.hidden = !inCart(p.id);
    go.innerHTML = `Ver mi pedido (${plural(n, 'unidad', 'unidades')}) ${ICON('i-arrow')}`;
  }

  quick.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || !quickId) return;
    const p = byId[quickId];
    const t = sizeOf(p);
    switch (el.dataset.act) {
      case 'size':
        selSize[p.id] = el.dataset.size;
        renderQuick(false);
        syncCards();
        break;
      case 'add':
        addOne(p.id, t);
        focusIn(quickBuy, 'inc');
        break;
      case 'inc':
        addOne(p.id, t);
        break;
      case 'dec':
        setQty(p.id, t, qtyOf(p.id, t) - 1);
        if (!qtyOf(p.id, t)) focusIn(quickBuy, 'add');
        break;
      case 'gocart':
        closeDialog(quick).then(openCart);
        break;
    }
  });

  /* ─── Kits de a litro ────────────────────────────────────────── */
  const kitsGrid = $('#kitsGrid');
  const KIT_LABEL = 'Encargar este kit';
  const kitLabel = k => k.combo ? 'Encargar los dos' : KIT_LABEL;
  const ZONA = { rojo: 'var(--red)', naranja: 'var(--orange)', amarillo: 'var(--sun)', verde: 'var(--zona-verde)', azul: 'var(--zona-azul)' };

  const kitListHTML = items => `<ul class="kit__list">${items.map(it => Array.isArray(it)
        ? `<li class="is-zone" style="--zone:${ZONA[it[2]] || 'var(--line)'}"><span>${esc(it[0])}</span><span>${esc(it[1])}</span></li>`
        : `<li><span>${esc(it.p || it)} <small>${esc(it.t || '1 L')}</small></span></li>`).join('')}</ul>`;

  const kitContentHTML = k => k.combo
    ? `<div class="kit__combo">${comboKits(k).map(s => `
            <div class="kc-${esc(s.color || 'rojo')}">
              <p class="kit__combo-name">${esc(s.nombre)}</p>
              ${kitListHTML(s.items || [])}
            </div>`).join('')}</div>`
    : k.cantidades
      ? `<ul class="kit__counts">${k.cantidades.map(([n, nom]) => `<li><b>${n}</b><span>${esc(nom)}</span></li>`).join('')}</ul>`
      : kitListHTML(k.items || []);

  function kitDealHTML(k) {
    const sum = kitSum(k);
    return isNum(sum) && sum > k.precio ? `<p class="kit__deal">Por separado <s>${money(sum)}</s></p>` : '';
  }

  kitsGrid.innerHTML = (D.kits || []).map(k => {
    const zonas = (k.items || []).filter(Array.isArray).map(i => i[2]).filter(Boolean);
    const franja = k.combo
      ? comboKits(k).map(s => `<i class="kc-${esc(s.color || 'rojo')}"></i>`)
      : zonas.map(z => `<i style="background:${ZONA[z]}"></i>`);
    return `
      <article class="kit kc-${esc(k.color || 'rojo')}${k.combo ? ' kit--combo' : ''}" id="kit-${esc(k.id)}" data-kit="${esc(k.id)}" data-reveal>
        <header class="kit__head">
          <p class="kit__para">${esc(k.para)}</p>
          <h3 class="kit__name">${esc(k.nombre)}</h3>
          ${k.lema ? `<p class="kit__lema">${esc(k.lema)}</p>` : ''}
          <p class="kit__seal">
            <svg class="kit__rays" aria-hidden="true"><use href="#i-rays"/></svg>
            <span><small>${esc(k.sello || 'Precio')}</small><b>${money(k.precio)}</b></span>
          </p>
        </header>
        ${franja.length ? `<div class="kit__stripe" aria-hidden="true">${franja.join('')}</div>` : ''}
        ${k.img ? `<figure class="kit__photo"><img src="${esc(k.img)}" alt="Los productos del ${esc(k.nombre)}" loading="lazy" decoding="async"></figure>` : ''}
        <div class="kit__body">
          ${k.desc ? `<p class="kit__desc">${esc(k.desc)}</p>` : ''}
          ${kitContentHTML(k)}
          ${k.nota ? `<p class="kit__note"><b>${esc(k.nota.titulo)}${/[?!:.]$/.test(k.nota.titulo) ? '' : ':'}</b> ${esc(k.nota.texto)}</p>` : ''}
        </div>
        <footer class="kit__foot">
          ${kitDealHTML(k)}
          <p class="kit__how">${ICON('i-pin')} Por encargue o comprándolo en la fábrica</p>
          <div class="buy">${buyHTML(0, kitLabel(k))}</div>
        </footer>
      </article>`;
  }).join('');
  /* Link directo a un kit (por ejemplo donasol.com.uy/#kit-cocina, desde un anuncio):
     cuando se eligió la página los kits todavía no existían; se vuelve a elegir
     como primera página (sin contar otra visita) */
  if (/^#kit-/.test(location.hash) && $(`[id="${CSS.escape(location.hash.slice(1))}"]`, kitsGrid)) {
    page = null;
    showPage(location.hash);
  }

  /* Promoción de los kits: cinta, portada y tienda. "Desde" y "ahorrás
     hasta" se calculan con los precios de productos.js. */
  const kitSave = k => { const s = kitSum(k); return isNum(s) && isNum(k.precio) && s > k.precio ? s - k.precio : 0; };
  const promoKits = (D.kits || []).filter(kitSave);
  const kitPrices = (D.kits || []).map(kitPrice).filter(isNum);
  if (kitPrices.length) $$('[data-kits-desde]').forEach(el => { el.textContent = money(Math.min(...kitPrices)); });
  if (promoKits.length) $$('[data-kits-ahorro]').forEach(el => { el.textContent = money(Math.max(...promoKits.map(kitSave))); });

  const kitPromo = $('#kitPromo');
  if (kitPromo) kitPromo.innerHTML = promoKits.map(k => `
      <a class="kpromo kc-${esc(k.color || 'rojo')}" href="#kit-${esc(k.id)}" data-promo="portada-${esc(k.id)}" data-reveal>
        <span class="kpromo__save">Ahorrás ${money(kitSave(k))}</span>
        <span class="kpromo__name">${esc(k.nombre)}</span>
        <span class="kpromo__lema">${esc(k.lema || k.para)}</span>
        <span class="kpromo__price"><s>${money(kitSum(k))}</s><b>${money(k.precio)}</b></span>
        <span class="kpromo__go">Ver el kit ${ICON('i-arrow')}</span>
      </a>`).join('');

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-promo]');
    if (a) track('promo_kits', { lugar: a.dataset.promo });
  });

  /* Recarga y botón de encargo por WhatsApp */
  const R = D.recarga;
  const recargaPrice = $('#recargaPrice');
  if (recargaPrice && R && isNum(R.precio)) {
    recargaPrice.innerHTML = `<small>${esc(R.producto)}</small><b>${money(R.precio)}</b>${isNum(R.nueva) ? `<span>en vez de ${money(R.nueva)}</span>` : ''}`;
  } else if (recargaPrice) {
    recargaPrice.hidden = true;
  }
  $$('[data-wa-kits]').forEach(a => { a.href = waUrl('¡Hola, Doña Sol! Quería encargar botellas de 1 L.'); });

  // Meta: "vio el kit" la primera vez que cada kit queda a la vista
  if (META && 'IntersectionObserver' in window) {
    const seenKits = new IntersectionObserver(entries => entries.forEach(en => {
      if (!en.isIntersecting) return;
      seenKits.unobserve(en.target);
      meta('ViewContent', metaContent([{ kit: en.target.dataset.kit, q: 1 }]), en.target.dataset.kit);
    }), { threshold: .5 });
    $$('.kit', kitsGrid).forEach(el => seenKits.observe(el));
  }

  const syncKits = () => $$('.kit', kitsGrid).forEach(el => {
    const q = lineQty({ kit: el.dataset.kit });
    updateBuy($('.buy', el), q, kitLabel(kitById[el.dataset.kit]));
    el.classList.toggle('in-cart', q > 0);
  });

  kitsGrid.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const el = b.closest('.kit');
    const k = kitById[el.dataset.kit];
    const line = { kit: k.id };
    switch (b.dataset.act) {
      case 'add':
        setLine(line, 1);
        track('agregar_kit', { kit: k.nombre });
        flyFrom($('.kit__seal span', el), null, `<span class="flyer__kit kc-${esc(k.color || 'rojo')}">1 L</span>`);
        toast(`Sumaste <b>${esc(k.nombre)}</b>`);
        focusIn($('.buy', el), 'inc');
        break;
      case 'inc':
        setLine(line, lineQty(line) + 1);
        track('agregar_kit', { kit: k.nombre });
        break;
      case 'dec':
        setLine(line, lineQty(line) - 1);
        if (!lineQty(line)) focusIn($('.buy', el), 'add');
        break;
    }
  });

  /* ─── Portada: producto que gira ─────────────────────────────── */
  const heroItems = (D.portada || []).map(id => byId[id]).filter(Boolean);
  const porthole = $('#porthole');
  const heroTag = $('#heroTag');
  const heroDots = $('#heroDots');
  let hi = 0;
  let heroTimer = null;
  let heroPaused = false;
  let heroVisible = true;

  if (heroItems.length) {
    porthole.innerHTML = heroItems.map((p, i) =>
      `<img src="${p.img}" alt="${i === 0 ? esc(p.nombre) : ''}" style="--z:${p.zoom ? (p.zoom * 1.02).toFixed(2) : 1.34}"${i === 0 ? ' class="is-on"' : ' loading="lazy"'}>`
    ).join('');
    heroDots.innerHTML = heroItems.map((p, i) =>
      `<button type="button" aria-label="Ver ${esc(p.nombre)}" aria-current="${i === 0}"></button>`
    ).join('');
    heroFill(heroItems[0]);
  }

  function heroFill(p) {
    $('#heroCat').textContent = D.categorias[p.cat];
    $('#heroName').textContent = p.nombre;
    $('#heroSizes').textContent = p.tamanos.map(s => s.t).join(' · ');
  }

  function heroShow(n) {
    const imgs = $$('img', porthole);
    if (!imgs.length) return;
    const prev = imgs[hi];
    hi = (n + imgs.length) % imgs.length;
    if (imgs[hi] === prev) return;
    imgs.forEach((im, i) => {
      im.classList.toggle('is-on', i === hi);
      im.alt = i === hi ? heroItems[i].nombre : '';
    });
    prev.classList.add('is-off');
    setTimeout(() => prev.classList.remove('is-off'), 800);
    $$('button', heroDots).forEach((b, i) => b.setAttribute('aria-current', String(i === hi)));
    heroFill(heroItems[hi]);
    heroTag.classList.remove('tag__swap');
    void heroTag.offsetWidth;
    heroTag.classList.add('tag__swap');
  }

  function heroPlay() {
    clearInterval(heroTimer);
    if (reduced || heroPaused || !heroVisible || document.hidden || heroItems.length < 2) return;
    heroTimer = setInterval(() => heroShow(hi + 1), 3400);
  }

  const stage = $('#heroStage');
  stage.addEventListener('pointerenter', () => { heroPaused = true; heroPlay(); });
  stage.addEventListener('pointerleave', () => { heroPaused = false; heroPlay(); });
  stage.addEventListener('focusin', () => { heroPaused = true; heroPlay(); });
  stage.addEventListener('focusout', () => { heroPaused = false; heroPlay(); });
  document.addEventListener('visibilitychange', heroPlay);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; heroPlay(); }).observe(stage);
  }
  heroDots.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    heroShow($$('button', heroDots).indexOf(b));
    heroPlay();
  });
  /* Con el dedo: la foto lo sigue de costado y, al soltar, pasa de producto
     o vuelve a su lugar. Lo vertical queda para el navegador (touch-action
     en .hero__stage), así la página sigue bajando desde acá. */
  let drag = null;
  let settleTimer = null;

  function heroSettle() {
    clearTimeout(settleTimer);
    porthole.classList.add('is-drag');
    $$('img', porthole).forEach(im => {
      im.style.translate = '';
      im.classList.remove('is-peek');
    });
    void porthole.offsetWidth;
    porthole.classList.remove('is-drag');
  }

  function heroDrag(dx) {
    const imgs = $$('img', porthole);
    const side = dx < 0 ? 1 : -1;
    const peek = imgs[(hi + side + imgs.length) % imgs.length];
    if (drag.peek && drag.peek !== peek) drag.peek.classList.remove('is-peek');
    peek.classList.add('is-peek');
    imgs[hi].style.translate = `${dx}px 0`;
    peek.style.translate = `${dx + side * drag.gap}px 0`;
    Object.assign(drag, { peek, side });
  }

  function heroRelease(go) {
    const { peek, side, gap } = drag;
    const cur = $$('img', porthole)[hi];
    porthole.classList.remove('is-drag');
    if (go) heroShow(hi + side);
    cur.style.translate = go ? `${-side * gap}px 0` : '';
    peek.style.translate = go ? '' : `${side * gap}px 0`;
    settleTimer = setTimeout(heroSettle, 400);
  }

  stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || drag || heroItems.length < 2) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, gap: porthole.clientWidth, peek: null };
  });
  /* El pulgar hace un arco: hacia un lado el gesto arranca casi vertical y el
     navegador se lo llevaría como scroll. Decide el primer movimiento: si tiene
     algo de costado es de la foto hasta soltar; si no, sigue bajando la página. */
  stage.addEventListener('touchmove', e => {
    if (!drag || e.touches.length > 1) return;
    const t = e.touches[0];
    if (drag.own == null) drag.own = Math.abs(t.clientX - drag.x) > Math.abs(t.clientY - drag.y) * .4;
    if (drag.own && e.cancelable) e.preventDefault();
  }, { passive: false });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.peek) {
      if (Math.abs(dx) < 10) return;
      heroSettle();
      porthole.classList.add('is-drag');
    }
    heroDrag(dx);
  });
  const heroDrop = e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.peek) heroRelease(e.type === 'pointerup' && Math.abs(e.clientX - drag.x) > 40);
    drag = null;
  };
  stage.addEventListener('pointerup', heroDrop);
  stage.addEventListener('pointercancel', heroDrop);

  $('#heroAdd').addEventListener('click', () => {
    const p = heroItems[hi];
    if (!p) return;
    const t = sizeOf(p);
    addOne(p.id, t);
    flyFrom($('img.is-on', porthole), look(p, t));
    toastAdded(p, t);
  });
  heroPlay();

  /* ─── Animación "vuela al carrito" ───────────────────────────── */
  const navCart = $('.cart-btn');
  function flyFrom(imgEl, p, html) {
    if (reduced || !imgEl || !(p || html) || !navCart.animate) return;
    const from = imgEl.getBoundingClientRect();
    const to = navCart.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const size = Math.min(from.width, from.height, 120);
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    const fly = document.createElement('div');
    fly.className = 'flyer';
    fly.innerHTML = html || `<img src="${p.img}" alt="">`;
    Object.assign(fly.style, { width: size + 'px', height: size + 'px', left: fx - size / 2 + 'px', top: fy - size / 2 + 'px' });
    document.body.appendChild(fly);
    const dx = to.left + to.width / 2 - fx;
    const dy = to.top + to.height / 2 - fy;
    fly.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * .45}px, ${dy * .45 - 90}px) scale(.62)`, opacity: 1, offset: .5 },
      { transform: `translate(${dx}px, ${dy}px) scale(.16)`, opacity: .3 }
    ], { duration: 780, easing: 'cubic-bezier(.45, 0, .55, 1)' }).onfinish = () => fly.remove();
  }

  /* ─── Aviso flotante ─────────────────────────────────────────── */
  const toastEl = $('#toast');
  let toastTimer;
  function toast(html, p) {
    toastEl.innerHTML =
      (p ? `<span class="toast__img${p.cover ? ' is-cover' : ''}${p.fondo ? ' has-fondo' : ''}"${p.fondo ? ` style="--fondo:${p.fondo}"` : ''}><img src="${p.img}" alt=""></span>` : '') +
      `<span class="toast__txt">${html}</span><button type="button" data-open-cart>Ver pedido</button>`;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2800);
  }
  const toastAdded = (p, t) => toast(`Agregaste <b>${esc(p.nombre)}</b> · ${esc(t)}`, look(p, t));

  /* ─── Carrito: panel ─────────────────────────────────────────── */
  const drawer = $('#drawer');
  const cartList = $('#cartList');
  const form = $('#orderForm');
  const fNombre = $('#fNombre');
  const sendBtn = $('#sendOrder');
  const floatCart = $('.float-cart');
  const floatWa = $('.float-wa');

  function openCart() {
    toastEl.classList.remove('is-on');
    renderCart();
    openDialog(drawer);
    if (cart.length) meta('InitiateCheckout', metaContent(cart));
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-open-cart]')) openCart();
  });

  function renderCart() {
    const n = units();
    $('#drawerSub').textContent = n
      ? `${plural(n, 'unidad', 'unidades')} · ${linesText()}`
      : 'Todavía está vacío';

    $('#cartEmpty').hidden = n > 0 || sent;
    $('#cartFull').hidden = n === 0 || sent;
    $('#drawerFoot').hidden = n === 0 || sent;
    $('#cartSent').hidden = !sent;

    const stepperHTML = (q, name) => `
          <div class="stepper stepper--sm">
            <button type="button" data-act="dec" aria-label="Quitar uno de ${esc(name)}">${ICON(q === 1 ? 'i-trash' : 'i-minus')}</button>
            <output>${q}</output>
            <button type="button" data-act="inc" aria-label="Agregar uno de ${esc(name)}">${ICON('i-plus')}</button>
          </div>`;

    cartList.innerHTML = cart.map(i => {
      if (i.kit) {
        const k = kitById[i.kit];
        const pr = kitPrice(k);
        const sum = kitSum(k);
        return `
        <li data-kit="${esc(k.id)}">
          <div class="cart-list__img cart-list__img--kit kc-${esc(k.color || 'rojo')}" aria-hidden="true"><b>1 L</b></div>
          <div>
            <p class="cart-list__name">${esc(k.nombre)}</p>
            <p class="cart-list__meta">Por encargue${isNum(pr) ? ` · <b>${money(pr * i.q)}</b>${isNum(sum) && pr < sum ? ` <s>${money(sum * i.q)}</s>` : ''}` : ''}</p>
            <p class="cart-list__inc">${esc(kitText(k))}</p>
          </div>
          ${stepperHTML(i.q, k.nombre)}
        </li>`;
      }
      const p = byId[i.id];
      const L = look(p, i.t);
      const pr = priceOf(i.id, i.t);
      return `
        <li data-id="${i.id}" data-t="${esc(i.t)}" style="--tint:${tintOf(p)}">
          <div class="cart-list__img${L.cover ? ' is-cover' : ''}${L.fondo ? ' has-fondo' : ''}"${L.fondo ? ` style="--fondo:${L.fondo}"` : ''}><img src="${L.img}" alt=""${zoomAttr(L)}></div>
          <div>
            <p class="cart-list__name">${esc(p.nombre)}</p>
            <p class="cart-list__meta">${esc(i.t)}${isBottle(sizeObj(i.id, i.t)) ? ' · Por encargue' : ''}${isNum(pr) ? ` · <b>${money(pr * i.q)}</b>` : ''}</p>
          </div>
          ${stepperHTML(i.q, p.nombre)}
        </li>`;
    }).join('');

    $('#sumLabel').textContent = plural(n, 'unidad', 'unidades');
    $('#sumTotal').textContent = !somePriced()
      ? 'Precio a confirmar'
      : allPriced() ? money(total()) : `${money(total())} + a confirmar`;
    const saved = kitSavings();
    $('#sumSave').hidden = !saved;
    $('#sumSave').textContent = saved ? `Con los kits ahorrás ${money(saved)}` : '';
  }

  const lineOf = li => li.dataset.kit ? { kit: li.dataset.kit } : { id: li.dataset.id, t: li.dataset.t };

  cartList.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const line = lineOf(b.closest('li'));
    const act = b.dataset.act;
    setLine(line, lineQty(line) + (act === 'inc' ? 1 : -1));
    const again = $$('li', cartList).find(x => sameLine(lineOf(x), line));
    if (again) focusIn(again, act);
    else (cart.length ? $('[data-act]', cartList) : $('[data-close]', drawer)).focus();
  });

  $('#cartClear').addEventListener('click', () => {
    cart = [];
    store.set(CART_KEY, cart);
    onCartChange();
    $('[data-close]', drawer).focus();
  });

  /* Datos del cliente: se recuerdan para el próximo pedido */
  const saved = store.get(CLIENT_KEY, {});
  if (saved && typeof saved === 'object') {
    ['nombre', 'direccion', 'notas'].forEach(k => { if (typeof saved[k] === 'string') form.elements[k].value = saved[k]; });
    const r = $$('input[name="tipo"]', form).find(x => x.value === saved.tipo);
    if (r) r.checked = true;
  }

  function readForm() {
    const get = k => (form.elements[k].value || '').trim();
    const tipo = $('input[name="tipo"]:checked', form);
    return { nombre: get('nombre'), direccion: get('direccion'), notas: get('notas'), tipo: tipo ? tipo.value : 'Hogar' };
  }

  form.addEventListener('input', () => {
    store.set(CLIENT_KEY, readForm());
    if (fNombre.value.trim()) fNombre.closest('.field').classList.remove('is-error');
    renderPhone();
  });
  form.addEventListener('submit', e => { e.preventDefault(); sendBtn.click(); });

  function buildMessage(list, f, code) {
    const L = ['¡Hola, Doña Sol! Quiero hacer este pedido desde la web:', ''];
    L.push(`*Pedido ${code}*`);
    list.forEach(i => {
      const pr = linePrice(i);
      const cost = isNum(pr) ? ` — ${money(pr * i.q)}` : '';
      if (i.kit) {
        const k = kitById[i.kit];
        L.push(`• ${i.q} × ${k.nombre} (por encargue)${cost}`);
        L.push(`   Incluye: ${kitText(k)}`);
      } else {
        const s = sizeObj(i.id, i.t);
        const size = isBottle(s) ? `botella de ${i.t}, por encargue` : i.t;
        L.push(`• ${i.q} × ${byId[i.id].nombre} (${size})${cost}`);
      }
    });
    L.push('');
    L.push(`Total: ${plural(units(list), 'unidad', 'unidades')}`);
    if (somePriced(list)) {
      L.push(`*Total estimado: ${money(total(list))}${allPriced(list) ? '' : ' + productos a confirmar'}*`);
      const saved = kitSavings(list);
      if (saved) L.push(`Ahorro por kits: ${money(saved)}`);
    }
    L.push('', '*Mis datos*');
    L.push(`Nombre: ${f.nombre || '(tu nombre)'}`);
    L.push(`Compro para: ${f.tipo}`);
    if (f.direccion) L.push(`Dirección: ${f.direccion}`);
    if (f.notas) L.push(`Comentarios: ${f.notas}`);
    L.push('', 'Quedo a la espera de la confirmación de precio y disponibilidad. ¡Gracias!');
    return L.join('\n');
  }

  sendBtn.addEventListener('click', e => {
    if (!cart.length) { e.preventDefault(); return; }
    const f = readForm();
    if (!f.nombre) {
      e.preventDefault();
      const field = fNombre.closest('.field');
      field.classList.remove('is-error');
      void field.offsetWidth;
      field.classList.add('is-error');
      fNombre.focus();
      fNombre.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      return;
    }
    const url = waUrl(buildMessage(cart, f, orderCode));
    sendBtn.href = url;
    $('#sentAgain').href = url;
    $('#sentCode').textContent = orderCode;
    // Pedido enviado por WhatsApp = "compra" para Google (el total es estimado, sin confirmar)
    if (trackedOrder !== orderCode) {
      trackedOrder = orderCode;
      track('purchase', Object.assign({ transaction_id: orderCode, tipo_cliente: f.tipo }, gaList(cart)));
      // Meta: el pedido sale por WhatsApp = Lead (se manda antes de que se abra WhatsApp)
      meta('Lead', metaContent(cart));
    }
    setTimeout(() => { sent = true; renderCart(); }, 350);
  });

  $('#sentDone').addEventListener('click', () => {
    cart = [];
    store.set(CART_KEY, cart);
    orderCode = newCode();
    sent = false;
    onCartChange();
    closeDialog(drawer).then(() => navigate('#tienda'));
  });
  $('#sentBack').addEventListener('click', () => { sent = false; renderCart(); });

  /* ─── Vista previa en el celular ─────────────────────────────── */
  const phonePreview = $('#phonePreview');
  const SAMPLE = [['multiuso', '5 L', 2], ['lavandina', '10 L', 1], ['rejillas', '6 u.', 1]]
    .filter(([id, t]) => sizeOk(id, t)).map(([id, t, q]) => ({ id, t, q }));
  const TICKS = '<svg viewBox="0 0 16 11"><path d="M1 6l3 3 6-7M6 9l1 1 7-8"/></svg>';

  function renderPhone() {
    const list = cart.length ? cart : SAMPLE;
    const f = cart.length ? readForm() : { nombre: 'María Pérez', tipo: 'Hogar', direccion: 'Pocitos', notas: '' };
    const text = esc(buildMessage(list, f, orderCode)).replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    phonePreview.innerHTML = `${text}<span class="bubble__time">${time} ${TICKS}</span>`;
  }

  /* ─── Sincronización general ─────────────────────────────────── */
  const syncCards = () => $$('.card', grid).forEach(updateCard);

  function onCartChange() {
    const n = units();
    $$('[data-cart-count]').forEach(el => {
      if (el.textContent !== String(n)) {
        el.textContent = n;
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
      }
    });
    floatCart.hidden = n === 0;
    floatWa.hidden = n > 0;
    $('#floatTxt').textContent = n ? `Ver mi pedido · ${linesText()}` : 'Ver mi pedido';
    syncCards();
    syncKits();
    if (quick.open) renderQuick(false);
    renderCart();
    renderPhone();
  }

  /* ─── Revelado al hacer scroll ───────────────────────────────── */
  const reveals = $$('[data-reveal]');
  reveals.forEach(el => {
    const sibs = Array.from(el.parentElement.children).filter(x => x.hasAttribute('data-reveal'));
    el.style.transitionDelay = `${Math.min(sibs.indexOf(el), 5) * 70}ms`;
  });
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        io.unobserve(en.target);
        setTimeout(() => { en.target.style.transitionDelay = ''; }, 1200);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    reveals.forEach(el => io.observe(el));
  } else {
    reveals.forEach(el => el.classList.add('is-in'));
  }

  /* ─── Pausa de animaciones fuera de pantalla ─────────────────── */
  if ('IntersectionObserver' in window) {
    const pauser = new IntersectionObserver(entries => {
      entries.forEach(en => en.target.classList.toggle('is-paused', !en.isIntersecting));
    }, { rootMargin: '120px 0px' });
    $$('.ticker, main > section, main > .band, .foot').forEach(el => pauser.observe(el));
  }

  /* ─── Precios base ───────────────────────────────────────────────
     Son los del panel de Do-aSol (admin.html → Precios Base). Se
     muestran al instante los últimos conocidos y se actualizan apenas
     responde Firebase. */
  const PRICES_KEY = 'donasol.precios.v1';

  function setPrices(map) {
    if (!map || typeof map !== 'object') return;
    D.productos.forEach(p => p.tamanos.forEach(s => {
      s.precio = isBottle(s) ? s.botella : isNum(map[s.clave]) ? map[s.clave] : null;
    }));
    hasPrices = D.productos.some(p => p.tamanos.some(s => isNum(s.precio)));
  }

  function fetchPrices() {
    const fb = D.firebase;
    if (!fb || !window.fetch) return;
    const url = `https://firestore.googleapis.com/v1/projects/${fb.proyecto}/databases/(default)/documents/precios/base?key=${fb.apiKey}`;
    fetch(url)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(doc => {
        const map = {};
        Object.entries(doc.fields || {}).forEach(([k, f]) => {
          const v = Number('integerValue' in f ? f.integerValue : f.doubleValue);
          if (isFinite(v)) map[k] = v;
        });
        const had = hasPrices;
        setPrices(map);
        store.set(PRICES_KEY, map);
        if (hasPrices !== had) renderGrid(); else syncCards();
        if (quick.open) renderQuick(false);
        renderCart();
        renderPhone();
      })
      .catch(err => console.warn('Doña Sol · precios:', err.message));
  }

  /* ─── Inicio ─────────────────────────────────────────────────── */
  setPrices(store.get(PRICES_KEY, null));
  renderChips();
  renderGrid();
  onCartChange();
  fetchPrices();
})();
