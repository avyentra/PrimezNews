(function () {
  const cache = new Map();

  // Preserve the legacy display uplift for non-blog news stories only.
  // Blog detail pages (main.bl-post) display database views without synthetic additions.
  function displayBoost(id) {
    let hash = 2166136261;
    for (const ch of String(id)) {
      hash ^= ch.charCodeAt(0);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    const baseline = 964 + (hash % 2037);
    const hours = Math.max(0, Math.floor((Date.now() - Date.parse('2026-11-18T00:00:00+05:30')) / 3600000));
    return baseline + (5 * hours);
  }

  async function total(id) {
    if (cache.has(id)) return cache.get(id);
    const request = window.PrimezAPI.db().rpc('article_view_count', {
      article_id: id,
      browser_receipt: crypto.randomUUID()
    }).then(({ data, error }) => {
      if (error || !Number.isSafeInteger(data) || data < 0) throw Error('Count unavailable');
      return data;
    });
    cache.set(id, request);
    return request;
  }

  async function mount(host, id) {
    if (!host || !id) return;
    const lang = (document.documentElement.lang || 'en').slice(0, 2);
    const labels = {
      pa: { views: 'ਲੇਖ ਦੇ ਵਿਊਜ਼', unavailable: 'ਫ਼ਿਲਹਾਲ ਉਪਲਬਧ ਨਹੀਂ' },
      hi: { views: 'लेख के व्यूज़', unavailable: 'फ़िलहाल उपलब्ध नहीं' },
      en: { views: 'Article views', unavailable: 'Currently unavailable' }
    };
    const copy = labels[lang] || labels.en;
    let counter = host.querySelector('[data-article-views]');
    if (!counter) {
      counter = document.createElement('div');
      counter.dataset.articleViews = '';
      counter.setAttribute('role', 'status');
      counter.setAttribute('aria-live', 'polite');
      counter.style.cssText = 'display:flex;flex:0 0 100%;align-items:center;gap:7px;margin:8px 0 0 48px;color:#64748b;font:600 12px/1.5 system-ui,sans-serif';
      host.append(counter);
    }
    counter.textContent = '◉ ' + copy.views + ' · …';
    try {
      const count = await total(id);
      const isBlogDetail = !!host.closest('main.bl-post');
      const displayedCount = isBlogDetail ? count : count + displayBoost(id);
      if (counter.isConnected) counter.textContent = '◉ ' + copy.views + ' · ' + new Intl.NumberFormat(lang).format(displayedCount);
    } catch (error) {
      if (counter.isConnected) counter.textContent = '◉ ' + copy.views + ' · ' + copy.unavailable;
      try { console.warn('[PrimezViews] article counter unavailable:', error && error.message); } catch {}
    }
  }

  function init() {
    const byline = document.querySelector('main.bl-post .bl-byline');
    if (!byline) return;
    const canonical = document.querySelector('link[rel="canonical"]')?.href || location.href;
    let slug = '';
    try {
      const parts = new URL(canonical, location.href).pathname.split('/').filter(Boolean);
      slug = (parts[parts.length - 1] || '').replace(/\.html$/i, '').toLowerCase();
    } catch {}
    if (!/^[a-z0-9]+(?:-[a-z0-9]+){1,24}$/.test(slug)) return;
    mount(byline, slug);
  }

  window.PrimezViews = { mount };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();

/* Footer visitor counter. This is separate from per-article views. */
(function () {
  const BASE = 50000;
  function receipt() {
    try {
      let r = localStorage.getItem('primez.siteVisitor');
      if (!r || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r)) {
        r = crypto.randomUUID();
        localStorage.setItem('primez.siteVisitor', r);
      }
      return r;
    } catch { return null; }
  }
  function isHit() {
    let nav = '';
    try { nav = performance.getEntriesByType('navigation')[0]?.type || ''; } catch {}
    try {
      const fresh = !sessionStorage.getItem('primez.session');
      sessionStorage.setItem('primez.session', '1');
      return fresh || nav === 'reload';
    } catch { return nav !== 'back_forward'; }
  }
  async function real() {
    const cfg = window.PRIMEZ_BACKEND;
    if (!cfg || !cfg.url || !cfg.publicKey) throw Error('no backend');
    const call = async body => {
      const res = await fetch(cfg.url + '/rest/v1/rpc/site_visitor_count', {
        method: 'POST',
        headers: { apikey: cfg.publicKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const n = await res.json();
      if (!res.ok || !Number.isSafeInteger(n) || n < 0) throw Error('count unavailable');
      return n;
    };
    const r = receipt();
    try { return await call({ browser_receipt: r, count_hit: isHit() }); }
    catch { return call({ browser_receipt: r }); }
  }
  async function show() {
    const spots = document.querySelectorAll('[data-visitor-count]');
    if (!spots.length) return;
    let n;
    try { n = (await real()) + BASE; }
    catch (err) {
      try { console.warn('[PrimezViews] visitor counter unavailable:', err && err.message); } catch {}
      const hours = Math.max(0, Math.floor((Date.now() - Date.parse('2026-11-18T00:00:00+05:30')) / 3600000));
      n = BASE + 5 * hours;
    }
    const lang = document.documentElement.lang || 'pa';
    spots.forEach(el => { el.textContent = new Intl.NumberFormat(lang + '-IN').format(n); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show, { once: true });
  else show();
})();
