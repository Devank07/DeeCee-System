/* Page scroll on navigation.
   - A new page opens at the top (before, it kept the old page's scroll and could open half-way or at the bottom).
   - Coming back from a client tab / detail to its list puts you back where you were in the list.
   - Opening or closing a pop-up window (a link that opens a form) does not move the page behind it.
   - A scroll lock left behind by a closed window is cleared. */
const saved = new Map();
let prev = location.hash;

const pathOf = (h) => (h || '').replace(/^#\/?/, '').replace(/\/+$/, '');
const modalOpen = () => !!document.querySelector('.modal');

function settle(fn) {
  // wait two frames so React has drawn the new page
  requestAnimationFrame(() => requestAnimationFrame(fn));
}

function restore(y) {
  // lists fill in after their data arrives — keep trying for a moment until the page is tall enough
  const until = Date.now() + 1500;
  const step = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max >= y - 4 || Date.now() > until) { scrollTo(0, Math.min(y, Math.max(0, max))); return; }
    scrollTo(0, max);
    setTimeout(step, 80);
  };
  step();
}

export function startScrollManager() {
  try { history.scrollRestoration = 'manual'; } catch { /* ignore */ }
  addEventListener('hashchange', () => {
    const from = pathOf(prev);
    const to = pathOf(location.hash);
    saved.set(from, scrollY);
    prev = location.hash;
    const wasModal = modalOpen();
    settle(() => {
      if (!modalOpen()) document.body.classList.remove('noscroll');
      const fromPage = from.split('/')[0];
      const toPage = to.split('/')[0];
      // a form / detail window opened or closed over the same page: leave the page where it is
      if (fromPage === toPage && (modalOpen() || wasModal)) return;
      // back from a detail (orders/123 → orders): return to the old place in the list
      if (from.startsWith(to + '/') && saved.has(to)) { restore(saved.get(to)); return; }
      scrollTo(0, 0);
    });
  });
}
