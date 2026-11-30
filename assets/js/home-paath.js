(() => {
  const track = document.getElementById('homePaathCards');
  if (!track) return;

  const carousel = track.parentElement;
  const arrows = [...carousel.querySelectorAll('[data-paath-step]')];
  const toggle = carousel.querySelector('.home-paath-toggle');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const labels = {
    pa: ['ਪਿਛਲਾ ਪਾਠ', 'ਅਗਲਾ ਪਾਠ', 'ਸਲਾਈਡਾਂ ਰੋਕੋ', 'ਸਲਾਈਡਾਂ ਚਲਾਓ'],
    hi: ['पिछला पाठ', 'अगला पाठ', 'स्लाइड रोकें', 'स्लाइड चलाएँ'],
    en: ['Previous reading', 'Next reading', 'Pause slides', 'Play slides'],
  };
  let playing = !motion.matches;
  let visible = false;
  let timer;

  function hasOverflow() {
    return track.scrollWidth - track.clientWidth > 1;
  }

  function updateControls() {
    const [previous, next, pause, play] = labels[document.documentElement.lang] ?? labels.pa;
    arrows[0].setAttribute('aria-label', previous);
    arrows[1].setAttribute('aria-label', next);
    toggle.setAttribute('aria-label', playing ? pause : play);
    const icon = playing ? 'Ⅱ' : '▶';
    if (toggle.textContent !== icon) toggle.textContent = icon;
    for (const control of [...arrows, toggle]) control.hidden = !hasOverflow();
  }

  function move(direction) {
    const end = track.scrollWidth - track.clientWidth;
    const offset = track.scrollLeft;
    const [first, second] = track.children;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const wrapsForward = direction > 0 && offset >= end - 1;
    const wrapsBack = direction < 0 && offset <= 1;
    const left = wrapsForward ? 0 : wrapsBack ? end : offset + direction * step;
    track.scrollTo({ left, behavior: motion.matches || wrapsForward || wrapsBack ? 'instant' : 'smooth' });
  }

  function schedule() {
    clearTimeout(timer);
    if (!playing || !visible || document.hidden || !hasOverflow()
      || carousel.matches(':hover, :focus-within')) return;
    timer = setTimeout(() => {
      move(1);
      schedule();
    }, 5000);
  }

  for (const arrow of arrows) {
    arrow.addEventListener('click', () => {
      move(Number(arrow.dataset.paathStep));
      schedule();
    });
  }
  toggle.addEventListener('click', () => {
    playing = !playing;
    updateControls();
    schedule();
  });
  for (const event of ['pointerenter', 'pointerleave', 'focusin', 'pointerup']) {
    carousel.addEventListener(event, schedule);
  }
  carousel.addEventListener('focusout', () => queueMicrotask(schedule));
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', () => {
    playing = !motion.matches;
    updateControls();
    schedule();
  });
  new ResizeObserver(() => {
    updateControls();
    schedule();
  }).observe(track);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }, { threshold: .25 }).observe(carousel);
  new MutationObserver(updateControls).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  updateControls();
})();
