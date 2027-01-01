// Photo captions written as ordinary blocks: an image, then a short line naming the photo's source
// ("… (Foto: dok Instagram x)", "Foto: Antara/…"). Detik sets these as <h3>, so they read as headings.
// Each pair becomes <figure><img><figcaption>, which the reader styles as a caption and the photo
// viewer shows under the photo.
//
//   <p><img></p><h3>Gaya Shania … (Foto: dok Instagram)</h3>
//   → <figure><p><img></p><figcaption>Gaya Shania … (Foto: dok Instagram)</figcaption></figure>
//
// The credit may also close the caption as its own short sentence, without brackets (Detik's phone photo
// stories: "… Prabowo Subianto. Foto: Andhika Prasetia/detikFoto").

import { collapse } from '../dom.ts';

const CREDIT =
  /^\s*(foto|dok(\.|umentasi)?|ilustrasi)\s*:|\(\s*(foto|dok(\.|umentasi)?|ilustrasi)\b[^)]*\)\s*$|[.!?"”]\s*(foto|dok(\.|umentasi)?|ilustrasi)\s*:\s*[^.:!?]{1,80}$/i;
// A closing credit run into the last sentence ("…pesawat komersial.Foto: REUTERS") gets its space back.
const RUN_IN_CREDIT = /([.!?"”])(?=(foto|dok(\.|umentasi)?|ilustrasi)\s*:\s*[^.:!?]{1,80}$)/i;
const MAX_CAPTION = 400;

const blank = (el: Element) => !(el.textContent ?? '').trim();

/** Returns how many captions were joined to their photos. */
export function joinCaptions(root: HTMLElement): number {
  const doc = root.ownerDocument;
  let n = 0;
  for (const img of [...root.querySelectorAll('img')]) {
    if (img.closest('figure')) continue;
    // The photo's own block: climb while the wrapper holds nothing but the photo.
    let block: Element = img;
    while (block.parentElement && block.parentElement !== root && blank(block.parentElement) && block.parentElement.querySelectorAll('img').length === 1) {
      block = block.parentElement;
    }
    const next = block.nextElementSibling;
    if (!next || next.querySelector('img, iframe, video') || /^(UL|OL|TABLE|BLOCKQUOTE|FIGURE)$/.test(next.tagName)) continue;
    const text = collapse(textWithBreaks(next)).replace(RUN_IN_CREDIT, '$1 ');
    if (!text || text.length > MAX_CAPTION || !CREDIT.test(text)) continue;

    const figure = doc.createElement('figure');
    const caption = doc.createElement('figcaption');
    caption.textContent = text;
    block.replaceWith(figure);
    figure.append(block, caption);
    next.remove();
    n++;
  }
  return n;
}

/** Text with each <br> read as a space ("…Atlantik.<br>Foto: REUTERS" must not run together). */
function textWithBreaks(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  for (const br of copy.querySelectorAll('br')) br.replaceWith(' ');
  return copy.textContent ?? '';
}

/**
 * A photo list that repeats its first photo (Detik's phone photo stories: the cover, then photo 1, same
 * picture and caption) would show it twice in a row: keep the first copy only.
 */
export function dropRepeatedPhotos(root: HTMLElement): void {
  let prev: { src: string; caption: string } | undefined;
  for (const figure of [...root.querySelectorAll('figure')]) {
    const img = figure.querySelector('img');
    const caption = collapse(figure.querySelector('figcaption')?.textContent);
    const src = img?.getAttribute('src') ?? '';
    if (!img || !src || figure.querySelectorAll('img').length !== 1 || !caption) {
      prev = undefined;
      continue;
    }
    if (prev && prev.src === src && prev.caption === caption) {
      figure.remove();
      continue;
    }
    prev = { src, caption };
  }
}

/**
 * A credit tucked into the caption right after its last word ("…dan basah<small>Foto: AFP</small>", DW) would
 * read as one word once styled alike: put a space between them.
 */
export function spaceCaptionCredits(root: HTMLElement): void {
  for (const el of root.querySelectorAll('figcaption small, figcaption [class*="credit"], figcaption [class*="copyright"]')) {
    const prev = el.previousSibling;
    if (prev?.nodeType === 3 && /\S$/.test(prev.nodeValue ?? '') && /^\S/.test(el.textContent ?? '')) prev.nodeValue += ' ';
  }
}
