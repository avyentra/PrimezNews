(() => {
  const dateTag = document.querySelector('[data-hukam-date]');
  const status = document.querySelector('[data-hukam-status]');
  const heading = document.querySelector('[data-hukam-heading]');
  const timeZone = 'Asia/Kolkata';
  const locale = { pa: 'pa-IN', hi: 'hi-IN', en: 'en-IN' };
  const words = {
    pa: ['ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ', 'ਆਖ਼ਰੀ ਤਸਦੀਕ', 'ਅੰਗ'],
    hi: ['आज का हुकमनामा', 'पिछली पुष्टि', 'अंग'],
    en: ['Today’s Hukamnama', 'Last verified', 'Ang'],
  };
  let entry;

  function render() {
    if (!entry) return;
    const lang = document.documentElement.lang;
    const date = new Date(entry.date + 'T12:00:00+05:30');
    const formatter = new Intl.DateTimeFormat(locale[lang] || locale.pa, { timeZone, dateStyle: 'long' });
    const today = formatter.format(date) === formatter.format(new Date());
    const [current, last, ang] = words[lang] || words.pa;
    const label = `${today ? current : last} · ${formatter.format(date)} · ${ang} ${entry.ang}`;
    if (dateTag) {
      dateTag.dateTime = entry.date;
      if (dateTag.textContent !== label) dateTag.textContent = label;
      dateTag.hidden = false;
    }
    if (status && status.textContent !== label) status.textContent = label;
    if (heading) {
      heading.textContent = entry.heading;
      heading.hidden = !entry.heading;
    }
  }

  async function refresh() {
    render();
    try {
      const response = await fetch('/data/hukamnama.json', { cache: 'no-cache' });
      if (!response.ok) return;
      const data = await response.json();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isInteger(data.ang)
          || data.ang < 1 || data.ang > 1430 || typeof data.heading !== 'string') return;
      if (!entry || data.date >= entry.date) entry = data;
      render();
    } catch {
      // Keep the last verified date and the source links when offline.
    }
  }

  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['lang'] });
})();
