'use strict';

const catalog = document.getElementById('dharmCatalog');
const input = document.getElementById('dharmSearch');
const filters = [...document.querySelectorAll('[data-filter]')];
const cards = [...catalog.querySelectorAll('[data-category]')];
let category = 'all';

function normalize(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[\s-]+/g, ' ').trim();
}

function updateCatalog() {
  const words = normalize(input.value).split(' ');
  let count = 0;
  for (const card of cards) {
    const terms = normalize(card.textContent + ' ' + card.dataset.search);
    card.hidden = (category !== 'all' && card.dataset.category !== category)
      || !words.every(word => terms.includes(word));
    count += Number(!card.hidden);
  }
  document.getElementById('dharmEmpty').hidden = count > 0;
}

function localizeControls(language = window.PrimezLanguage?.get()) {
  const labels = {
    pa: ['ਪਾਠ ਲੱਭੋ', 'ਪਾਠ ਦੀ ਕਿਸਮ'],
    hi: ['पाठ खोजें', 'पाठ का प्रकार'],
    en: ['Find a reading', 'Reading type'],
  };
  const [search, group] = labels[language] ?? labels.pa;
  input.placeholder = search;
  input.setAttribute('aria-label', search);
  document.querySelector('.dharm-filters').setAttribute('aria-label', group);
}

input.addEventListener('input', updateCatalog);
for (const button of filters) {
  button.addEventListener('click', () => {
    category = button.dataset.filter;
    for (const filter of filters) {
      filter.setAttribute('aria-pressed', String(filter === button));
    }
    updateCatalog();
  });
}
document.addEventListener('primez-language-change', event => localizeControls(event.detail));
localizeControls();
document.getElementById('dharmControls').hidden = false;

fetch('/stories.json', { cache: 'no-store' })
  .then(response => {
    if (!response.ok) throw new Error('Could not load faith news');
    return response.json();
  })
  .then(stories => {
    const news = document.getElementById('faithPage');
    for (const story of stories.filter(item => item.category === 'Faith')) {
      const card = document.createElement('a');
      card.className = 'faith-card';
      card.href = '/home-v2?story=' + encodeURIComponent(story.id);
      const image = document.createElement('img');
      image.src = '/assets/images/' + encodeURIComponent(story.image) + '.webp';
      image.alt = '';
      image.loading = 'lazy';
      image.width = 800;
      image.height = 450;
      const details = document.createElement('div');
      const location = document.createElement('span');
      location.className = 'dharm-tag';
      location.textContent = story.district;
      const title = document.createElement('h3');
      title.textContent = story.title;
      details.append(location, title);
      card.append(image, details);
      news.append(card);
    }
    news.closest('section').hidden = !news.children.length;
  })
  .catch(() => { document.getElementById('faithPage').closest('section').hidden = true; });
