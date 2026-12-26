// Movement that says where you are going (M80), as Android's own screens do: short, and only transform
// and opacity, which the phone's graphics chip does without laying the page out again.
// Sheets sliding in when opened are plain CSS (.opened in styles.css).
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The screen now shown comes in from the right (1: onwards) or the left (-1: back). */
export function slideIn(direction: 1 | -1): void {
  requestAnimationFrame(() => {
    // The sheet on top, else the tab's own content (not its bars, which stay).
    const el = [...document.querySelectorAll('#app > :not([hidden]) > .sheet')].pop() ?? document.querySelector('#app main');
    if (still()) return;
    el?.animate?.([{ transform: `translateX(${direction * 28}px)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  });
}

/** Calls `go` with 1 (next) or -1 (previous) when the page is swiped sideways. */
export function onSwipe(go: (direction: 1 | -1) => void): () => void {
  let from: { x: number; y: number; t: number } | null = null;
  const start = (e: TouchEvent) => {
    const { clientX: x, clientY: y } = e.touches[0];
    const el = e.target as Element;
    // The screen's edges are Android's back gesture; two fingers zoom; a field's text is dragged.
    const free = e.touches.length === 1 && x > 28 && x < innerWidth - 28 && el.closest('main') && !el.closest('input, select, textarea, .sheet');
    from = free ? { x, y, t: e.timeStamp } : null;
  };
  const end = (e: TouchEvent) => {
    if (!from || e.touches.length) return void (from = null);
    const dx = e.changedTouches[0].clientX - from.x;
    const dy = e.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) > 64 && Math.abs(dx) > 2.5 * Math.abs(dy) && e.timeStamp - from.t < 600) go(dx < 0 ? 1 : -1);
    from = null;
  };
  document.addEventListener('touchstart', start, { passive: true });
  document.addEventListener('touchend', end, { passive: true });
  return () => {
    document.removeEventListener('touchstart', start);
    document.removeEventListener('touchend', end);
  };
}
