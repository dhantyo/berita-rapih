import type { ResolvedRule, RuleSet } from '../types.ts';
import { normalizeSummaries } from './summary.ts';
import { convertEmbeds } from './embeds.ts';
import { joinDatelines } from './dateline.ts';
import { dropRepeatedPhotos, joinCaptions, spaceCaptionCredits } from './captions.ts';
import { splitBreaks } from './breaks.ts';

const BLOCKS = 'p, div, li, h2, h3, h4, h5, table, blockquote, section, aside, span, strong';
// data-lazy: Slick carousels (Detik's desktop photo stories).
const LAZY_SRC_ATTRS = ['data-src', 'data-original', 'data-lazy-src', 'data-lazy', 'data-srcset'];

/** Plumbing, not distractions: removed silently and never counted in the sweep line. */
const UNCOUNTED = new Set(['script', 'style', 'noscript', 'form', 'button']);

/**
 * Remove junk from an extracted body, in place:
 * 1. common + site + adblock selectors
 * 2. blocks whose text matches "Baca juga:" style patterns
 * 3. promote lazy-loaded images, absolutize URLs, drop empty leftovers
 * Sanitizing for safety is a separate step (sanitize.ts).
 *
 * Returns how many distractions were swept (for the reader-facing sweep line).
 */
export function clean(container: HTMLElement, rule: ResolvedRule, rules: RuleSet, adblock: string[], baseUrl: URL): number {
  // First: social posts quoted in the story become static cards (before iframe/blockquote cleanup would drop them).
  convertEmbeds(container);
  convertAmpImages(container);
  let swept = removeCustomElements(container);
  swept += removeSelectors(container, rules.common.remove.filter((s) => UNCOUNTED.has(s)), false);
  swept += removeSelectors(container, [...rules.common.remove.filter((s) => !UNCOUNTED.has(s)), ...rule.remove, ...adblock]);
  splitBreaks(container); // before the drop patterns, so they see each line on its own
  swept += dropMatchingBlocks(container, dropPatterns(rule, rules));
  normalizeSummaries(container, rules.common.summaryHeadings ?? []);
  joinDatelines(container);
  joinCaptions(container);
  spaceCaptionCredits(container);
  fixMedia(container, baseUrl);
  dropRepeatedPhotos(container);
  removeEmpty(container);
  return swept;
}

/**
 * AMP pages (amp.dw.com) draw the story's own photos with <amp-img>, which the custom-element sweep below would
 * drop. Turn each one into a plain <img> first. A run of sibling amp-imgs with the same alt text is one photo in
 * several sizes, smallest first: keep the last. Its width/height are only an aspect ratio, so they aren't copied. Photos inside other AMP widgets (a carousel) still go with them.
 */
function convertAmpImages(root: HTMLElement): void {
  const doc = root.ownerDocument;
  for (const amp of [...root.querySelectorAll('amp-img:not([fallback])')]) {
    if (!attached(amp, root) || !amp.getAttribute('src')) continue;
    let inWidget = false;
    for (let p = amp.parentElement; p && p !== root; p = p.parentElement) if (p.tagName.includes('-')) inWidget = true;
    if (inWidget) continue;
    const next = amp.nextElementSibling;
    if (next?.tagName === 'AMP-IMG' && !next.hasAttribute('fallback') && next.getAttribute('alt') === amp.getAttribute('alt')) {
      amp.remove();
      continue;
    }
    const img = doc.createElement('img');
    for (const attr of ['src', 'srcset', 'alt']) {
      const v = amp.getAttribute(attr);
      if (v) img.setAttribute(attr, v);
    }
    amp.replaceWith(img);
  }
}

/**
 * Custom elements (<social-actions>, <amp-ad>, …) are always widgets, never article text.
 * Sanitizing would unwrap them and leak their text ("…", share counts), so drop them whole first.
 */
function removeCustomElements(root: HTMLElement): number {
  let n = 0;
  for (const el of [...root.querySelectorAll('*')]) {
    if (el.tagName.includes('-') && attached(el, root)) {
      el.remove();
      n++;
    }
  }
  return n;
}

/** Still attached under root? Walking up is cheap; Node.contains() walks the whole subtree in some DOMs. */
function attached(el: Node, root: Node): boolean {
  for (let n: Node | null = el; n; n = n.parentNode) if (n === root) return true;
  return false;
}

function removeSelectors(root: HTMLElement, selectors: string[], count = true): number {
  let n = 0;
  for (const sel of selectors) {
    try {
      root.querySelectorAll(sel).forEach((el) => {
        // Nested matches go with their parent; count each removed subtree once.
        if (!attached(el, root)) return;
        el.remove();
        n++;
      });
    } catch {
      // Unsupported selector (e.g. engine without :has) or a bad rule; skip it.
    }
  }
  return count ? n : 0;
}

/** The site's own drop patterns, else the shared ones (rules/common.json). */
export function dropPatterns(rule: ResolvedRule, rules: RuleSet): string[] {
  return rule.dropParagraphs.length ? rule.dropParagraphs : rules.common.dropParagraphs;
}

/** True if a line of text is one the rules drop ("Baca juga", "Download aplikasi …"). */
export function isDroppedText(text: string, patterns: string[]): boolean {
  return patterns.some((p) => new RegExp(p, 'i').test(text));
}

function dropMatchingBlocks(root: HTMLElement, patterns: string[]): number {
  const regexes = patterns.map((p) => new RegExp(p, 'i'));
  let n = 0;
  for (const el of [...root.querySelectorAll(BLOCKS)]) {
    // The container is detached from the page, so isConnected is always false; check containment instead.
    if (!attached(el, root)) continue;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!regexes.some((r) => r.test(text))) continue;
    // A photo whose only text is a label like "1 / 4" (a gallery counter): keep the photo, a deeper
    // match removes the label itself. Link lists with thumbnails always carry far more text than this.
    if (text.length <= 20 && el.querySelector('img, picture, video')) continue;
    // Short blocks go. Long blocks only if they're mostly links (a "Baca Juga" list),
    // never a real paragraph that merely starts with similar words.
    if (text.length <= 400 || linkDensity(el, text.length) > 0.5) {
      el.remove();
      n++;
    }
  }
  return n;
}

function linkDensity(el: Element, textLength: number): number {
  const linkText = [...el.querySelectorAll('a')].reduce((n, a) => n + (a.textContent ?? '').trim().length, 0);
  return textLength ? linkText / textLength : 0;
}

/**
 * Make a copy of page photos show outside the page: AMP photos become plain images, lazy-load addresses become the
 * real ones, links absolute. The editor runs it on a part the reader adds back (render/pagepicker.ts).
 */
export function prepareMedia(root: HTMLElement, baseUrl: URL): void {
  convertAmpImages(root);
  fixMedia(root, baseUrl);
}

function fixMedia(root: HTMLElement, baseUrl: URL): void {
  for (const img of root.querySelectorAll('img')) {
    for (const attr of LAZY_SRC_ATTRS) {
      const v = img.getAttribute(attr);
      if (!v) continue;
      if (attr === 'data-srcset') img.setAttribute('srcset', v);
      else img.setAttribute('src', v);
    }
    img.removeAttribute('loading');
    img.setAttribute('loading', 'lazy');
  }
  for (const el of root.querySelectorAll('[src], [href]')) {
    for (const attr of ['src', 'href']) {
      const v = el.getAttribute(attr);
      if (!v || v.startsWith('data:') || v.startsWith('#')) continue;
      try {
        el.setAttribute(attr, new URL(v, baseUrl).href);
      } catch {
        el.removeAttribute(attr);
      }
    }
  }
}

function removeEmpty(root: HTMLElement): void {
  for (const el of [...root.querySelectorAll('p, div, span, strong, em, b, i, section')].reverse()) {
    if (!el.textContent?.trim() && !el.querySelector('img, picture, video, figure, table')) el.remove();
  }
}
