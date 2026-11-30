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
  const reading = document.querySelector('[data-hukam-reading]');
  const credit = document.querySelector('[data-hukam-credit]');
  let renderedEntry;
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
      heading.hidden = !entry.heading || Boolean(reading && entry.lines?.length);
    }
  }

  function renderReading() {
    if (!reading || renderedEntry === entry || !Array.isArray(entry?.lines)) return;
    const meanings = Array.isArray(entry.meanings) && entry.meanings.length === entry.lines.length
      ? entry.meanings : null;
    const punjabi = Array.isArray(entry.punjabi_meanings) && entry.punjabi_meanings.length === entry.lines.length
      ? entry.punjabi_meanings : null;
    const rows = entry.lines.map((line, index) => {
      const row = document.createElement('div');
      const gurmukhi = document.createElement('p');
      gurmukhi.lang = 'pa';
      gurmukhi.textContent = line;
      row.append(gurmukhi);
      if (punjabi) {
        const meaning = document.createElement('p');
        meaning.lang = 'pa';
        meaning.className = 'hukam-punjabi-meaning';
        meaning.textContent = punjabi[index];
        row.append(meaning);
      }
      if (meanings) {
        const english = document.createElement('p');
        english.lang = 'en';
        english.textContent = meanings[index];
        row.append(english);
      }
      return row;
    });
    reading.replaceChildren(...rows);
    reading.hidden = false;
    credit.lang = 'en';
    const source = document.createElement('a');
    source.href = 'https://banidb.com/';
    source.textContent = 'BaniDB';
    credit.replaceChildren('Gurmukhi text: ', source, meanings
      ? (punjabi ? '. Punjabi and English meanings: PrimezNews.' : '. English meaning: PrimezNews.')
      : '. For the English translation, open the full Hukamnama link below.');
    credit.hidden = false;
    renderedEntry = entry;
  }

  async function refresh() {
    render();
    try {
      const response = await fetch('/data/hukamnama.json', { cache: 'no-cache' });
      if (!response.ok) return;
      const data = await response.json();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isInteger(data.ang)
          || data.ang < 1 || data.ang > 1430 || typeof data.heading !== 'string') return;
      if (!entry || (data.date >= entry.date && JSON.stringify(data) !== JSON.stringify(entry))) entry = data;
      render();
      renderReading();
    } catch {
      // Keep the last verified date and the source links when offline.
    }
  }

  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['lang'] });
})();
