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
    const lang = document.documentElement.lang;
    const now = new Date();
    const date = entry ? new Date(entry.date + 'T12:00:00+05:30') : null;
    const formatter = new Intl.DateTimeFormat((lang === 'pa' ? 'hi-IN' : locale[lang] || locale.en), { timeZone, day: 'numeric', month: 'long', year: 'numeric', calendar: 'gregory', numberingSystem: 'latn' });
    const months = 'ਜਨਵਰੀ ਫਰਵਰੀ ਮਾਰਚ ਅਪ੍ਰੈਲ ਮਈ ਜੂਨ ਜੁਲਾਈ ਅਗਸਤ ਸਤੰਬਰ ਅਕਤੂਬਰ ਨਵੰਬਰ ਦਸੰਬਰ'.split(' ');
    const format = d => {
      if (lang !== 'pa') return formatter.format(d);
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d).map(x => [x.type, x.value]));
      return `${p.day} ${months[Number(p.month)-1]} ${p.year}`;
    };
    const today = date && format(date) === format(now);
    const [, , ang] = words[lang] || words.pa;
    const dateLabel = { pa: 'ਅੱਜ ਦੀ ਤਾਰੀਖ', hi: 'आज की तारीख', en: 'Today’s date' }[lang] || 'Today’s date';
    const pending = { pa: 'ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ ਉਡੀਕ ਵਿੱਚ', hi: 'आज के हुकमनामे की प्रतीक्षा', en: 'Awaiting today’s Hukamnama' }[lang] || 'Awaiting today’s Hukamnama';
    const label = `${dateLabel} · ${format(now)}`;
    if (dateTag) {
      dateTag.dateTime = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
      if (dateTag.textContent !== label) dateTag.textContent = label;
      dateTag.hidden = false;
    }
    const statusLabel = today ? label : `${label} · ${pending}`;
    if (status && status.textContent !== statusLabel) status.textContent = statusLabel;
    if (reading) reading.hidden = !today || !entry?.lines?.length;
    if (credit) credit.hidden = !today || !entry?.lines?.length;
    if (heading) {
      heading.textContent = today ? entry.heading : '';
      heading.hidden = !today || !entry?.heading || Boolean(reading && entry.lines?.length);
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
      render();
    } catch {
      // Keep the last verified date and the source links when offline.
    }
  }

  refresh();
  setInterval(render, 1000);
  setInterval(() => { if (!document.hidden) refresh(); }, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['lang'] });
})();
