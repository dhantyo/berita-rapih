import { describe, expect, it } from 'vitest';
import { startsWithImage } from '../src/render/overlay.ts';

const div = (html: string) => {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d;
};

describe('hero image', () => {
  it('is skipped when the body opens with a photo', () => {
    expect(startsWithImage(div('<figure><img src="a.jpg"><figcaption>cap</figcaption></figure><p>text</p>'))).toBe(true);
  });

  it('is shown when the only image is deep in the article (Tribun Banjarmasin case)', () => {
    const long = '<p>' + 'kata '.repeat(100) + '</p>';
    expect(startsWithImage(div(long + '<img src="old-2017.jpg">'))).toBe(false);
  });

  it('is shown when the body has no images', () => {
    expect(startsWithImage(div('<p>just text</p>'))).toBe(false);
  });
});

describe('headline echo', async () => {
  const { dropTitleEcho } = await import('../src/index.ts');
  const title = 'Iran Kuras Kekuatan Militer AS di Selat Hormuz: 69 Drone Hilang';

  it('drops a first paragraph that repeats the headline (Tribun)', () => {
    const d = div(`<figure><img src="a.jpg"><figcaption>foto</figcaption></figure><p><em>${title}</em></p><p>TRIBUNNEWS.COM - Isi.</p>`);
    expect(dropTitleEcho(d, title)).toBe(1);
    expect(d.textContent).not.toContain('Selat Hormuz');
  });

  it('keeps the headline words when they come later, or open a longer paragraph', () => {
    const later = div(`<p>Pembuka.</p><p>${title}</p>`);
    expect(dropTitleEcho(later, title)).toBe(0);
    const longer = div(`<p>${title}, kata juru bicara.</p>`);
    expect(dropTitleEcho(longer, title)).toBe(0);
  });
});
