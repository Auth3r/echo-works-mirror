const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const activeAnimations = new Set();
const seen = new WeakSet();
let observer;

function reveal(element, delay = 0) {
  if (seen.has(element) || reducedMotion.matches) return;
  seen.add(element);
  const animation = element.animate([
    {opacity: 0, transform: 'translateY(16px)'},
    {opacity: 1, transform: 'none'}
  ], {duration: 480, delay, easing: 'cubic-bezier(.2,.65,.3,1)', fill: 'backwards'});
  activeAnimations.add(animation);
  const finish = () => activeAnimations.delete(animation);
  animation.addEventListener('finish', finish, {once:true});
  animation.addEventListener('cancel', finish, {once:true});
}

if (!reducedMotion.matches && typeof Element.prototype.animate === 'function') {
  // A direct anchor visit must show its target immediately, without a second entrance.
  if (!location.hash) {
    document.querySelectorAll('.home-introduction > *, .hero-content > *, .project-hero-content > *, .catalog-heading > *').forEach((element,index) => reveal(element, Math.min(index * 55, 220)));
  }
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      let delay = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        // Sections already above a deep link are never hidden or replayed.
        if (!location.hash && entry.boundingClientRect.top >= 0) reveal(entry.target, Math.min(delay++ * 65, 130));
      }
    }, {threshold:0.08});
    document.querySelectorAll('.home-project, .section-heading, .resource-entry, .home-support, .catalog-entry, .channel, .project-section-heading, .download-package, .questions, .closing-note').forEach(element => observer.observe(element));
  }
}

reducedMotion.addEventListener('change', event => {
  if (!event.matches) return;
  observer?.disconnect();
  for (const animation of activeAnimations) animation.cancel();
});

document.querySelectorAll('.lang-switch').forEach(link => {
  link.addEventListener('click', () => {
    const base = link.getAttribute('href').split('#')[0];
    if (location.hash) link.setAttribute('href', base + location.hash);
  });
});
