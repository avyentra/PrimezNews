(() => {
  const track = document.getElementById('homePaathCards');
  if (!track) return;

  const arrows = [...track.parentElement.querySelectorAll('[data-paath-step]')];
  function update() {
    const end = track.scrollWidth - track.clientWidth;
    const labels = {
      pa: ['ਪਿਛਲਾ ਪਾਠ', 'ਅਗਲਾ ਪਾਠ'],
      hi: ['पिछला पाठ', 'अगला पाठ'],
      en: ['Previous reading', 'Next reading'],
    };
    const [previous, next] = arrows;
    const [previousLabel, nextLabel] = labels[document.documentElement.lang] ?? labels.pa;
    previous.setAttribute('aria-label', previousLabel);
    next.setAttribute('aria-label', nextLabel);
    previous.hidden = next.hidden = end <= 1;
    previous.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= end - 1;
  }

  for (const arrow of arrows) {
    arrow.addEventListener('click', () => {
      const [first, second] = track.children;
      const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
      track.scrollBy({
        left: step * Number(arrow.dataset.paathStep),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    });
  }
  track.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(track);
  new MutationObserver(update).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  update();
})();
