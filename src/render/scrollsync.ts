// Keep the reader's place when switching between the clean view and the original page (the Asli button
// and back). The two are laid out differently, so the place is matched by content: the paragraph, heading
// or photo at the top of the screen in one is found in the other and scrolled to the same height.
// Text is matched on snippets from inside the block, since cleaning can trim parts of it (datelines,
// inline "Baca juga" links). Blocks the other side doesn't have (page 2 and on, after merging; ads and link
// lists on the original) are skipped: the nearest block that both have is used instead.

const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, figcaption, figure, pre, td';
const SEARCH = 40; // blocks tried before giving up

/** A place in one view: a block's fingerprint, and how far below the top of the screen it starts. */
export interface Place {
  text?: string[];
  img?: string;
  offset: number;
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Three short stretches of the block's text, from a fifth, half and four fifths of the way in. Cleaning
 * can drop a bit of a paragraph (a dateline, an inline "Baca juga" link), but rarely all three.
 */
function snippets(el: Element): string[] | undefined {
  const t = norm(el.textContent ?? '');
  if (t.length < 24) return undefined;
  const len = Math.min(30, t.length);
  return [0.2, 0.5, 0.8].map((f) => {
    const start = Math.min(Math.floor(t.length * f), t.length - len);
    return t.slice(start, start + len);
  });
}

/** An image by its file name, which survives resizing parameters and CDN hosts. */
function imageKey(el: Element): string | undefined {
  const img = el.matches('img') ? el : el.querySelector('img');
  const src = img?.getAttribute('src') || img?.getAttribute('data-src') || '';
  const name = (src.split(/[?#]/)[0] ?? '').split('/').pop() ?? '';
  return name.length >= 6 ? name.toLowerCase() : undefined;
}

function fingerprint(el: Element, offset: number): Place | undefined {
  if (el.matches('figure')) {
    const img = imageKey(el);
    return img ? { img, offset } : undefined;
  }
  const text = snippets(el);
  return text ? { text, offset } : undefined;
}

/** Inside something fixed or sticky within `scope` (headers, floating ads), which doesn't scroll with the text. */
function pinned(el: Element, scope: ParentNode): boolean {
  const win = el.ownerDocument.defaultView;
  for (let e: Element | null = el; e && e !== scope && win; e = e.parentElement) {
    const pos = win.getComputedStyle(e).position;
    if (pos === 'fixed' || pos === 'sticky') return true;
  }
  return false;
}

/** Laid out and within the screen's width: slide-out menus wait off to the side, at full height. */
const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  const width = el.ownerDocument.defaultView?.innerWidth ?? Infinity;
  return (r.height > 0 || r.width > 0) && r.right > 0 && r.left < width;
};

/** Visible blocks inside `scope`, in document order, skipping those inside `skip` (our own overlay). */
function blocks(scope: ParentNode, skip?: Element): Element[] {
  return [...scope.querySelectorAll(BLOCKS)].filter((el) => (!skip || !skip.contains(el)) && visible(el));
}

/**
 * Where the reader is, best guess first: the blocks on screen from the top down (the top one may be an
 * ad or a link list the other view doesn't have), then the blocks around the top one in page order,
 * nearest first. `forward` tries the following ones before the earlier ones (on the original page the
 * article usually continues below; in the clean view, a merged page 2 has no earlier match there).
 */
export function placesAt(scope: ParentNode, top: number, forward: boolean, skip?: Element): Place[] {
  const list = blocks(scope, skip);
  const bottom = top + (scope instanceof Element ? scope.ownerDocument : (scope as Document)).defaultView!.innerHeight;
  // By position, not page order: page order would start with a fixed header or a sticky ad box, which
  // is always on screen.
  const onScreen = list
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ el, r }) => r.bottom > top + 1 && r.top < bottom && !pinned(el, scope))
    .sort((a, b) => a.r.top - b.r.top)
    .map(({ el }) => el);
  const i = onScreen[0] ? list.indexOf(onScreen[0]) : -1;
  if (i < 0) return [];
  const after = list.slice(i + 1, i + 1 + SEARCH);
  const before = list.slice(Math.max(0, i - SEARCH), i).reverse();
  const order = [...new Set([...onScreen, ...(forward ? after : before), ...(forward ? before : after)])];
  return order.flatMap((el) => fingerprint(el, el.getBoundingClientRect().top - top) ?? []);
}

/** The block in `scope` matching `place`: the smallest one, so a wrapper never wins over its paragraph. */
function find(scope: ParentNode, place: Place, skip?: Element): Element | undefined {
  let best: Element | undefined;
  let bestLen = Infinity;
  for (const el of blocks(scope, skip)) {
    if (pinned(el, scope)) continue;
    if (place.img) {
      if (imageKey(el) !== place.img) continue;
    } else {
      const t = norm(el.textContent ?? '');
      if (!place.text?.some((s) => t.includes(s))) continue;
    }
    const len = (el.textContent ?? '').length;
    if (len < bestLen) {
      best = el;
      bestLen = len;
    }
  }
  return best;
}

/**
 * Scroll the other view so the first place it has sits where it sat before. `top` is the top of its
 * visible area; `scrollBy` moves it. Returns the block it lined up and where (for `settle`), or undefined.
 */
export function restore(
  scope: ParentNode,
  places: Place[],
  top: number,
  scrollBy: (dy: number) => void,
  skip?: Element,
): { el: Element; offset: number } | undefined {
  for (const place of places) {
    const el = find(scope, place, skip);
    if (!el) continue;
    // A fallback block far from the reader's spot is placed at most a screen away, so a missing stretch
    // (merged pages) can't throw the page past the article.
    const screen = el.ownerDocument.defaultView?.innerHeight ?? 800;
    const offset = Math.max(-screen, Math.min(screen, place.offset));
    scrollBy(el.getBoundingClientRect().top - top - offset);
    return { el, offset };
  }
  return undefined;
}

/**
 * News pages keep shifting for a moment after a jump (ads and photos loading above the spot). Line the
 * block up again a few times over the next second and a half, unless the reader has scrolled since.
 */
export function settle(win: Window, target: { el: Element; offset: number }, top: number): void {
  let expected = win.scrollY;
  for (const ms of [150, 500, 1500]) {
    win.setTimeout(() => {
      if (Math.abs(win.scrollY - expected) > 2 || !target.el.isConnected) return; // the reader moved
      const dy = target.el.getBoundingClientRect().top - top - target.offset;
      if (Math.abs(dy) > 4) win.scrollBy(0, dy);
      expected = win.scrollY;
    }, ms);
  }
}
