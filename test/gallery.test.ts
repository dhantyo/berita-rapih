import { describe, expect, it } from 'vitest';
import { dropRepeatedPhotos, joinCaptions } from '../src/clean/captions.ts';
import { galleryPhotos, largestSource } from '../src/render/gallery.ts';

const container = (html: string) => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
};

describe('joinCaptions (Detik sets photo captions as <h3>)', () => {
  it('turns a photo and its credit line into a figure with a caption', () => {
    const root = container(
      '<div><div><p><img src="https://img.example/a.jpg"></p></div><h3> Gaya Shania saat memancing. (Foto: dok Instagram shaniagracia31) </h3></div><p>Teks.</p>',
    );
    expect(joinCaptions(root)).toBe(1);
    expect(root.querySelector('h3')).toBeNull();
    expect(root.querySelector('figure img')).not.toBeNull();
    expect(root.querySelector('figure figcaption')?.textContent).toBe('Gaya Shania saat memancing. (Foto: dok Instagram shaniagracia31)');
  });

  it('accepts "Foto: …" at the start', () => {
    const root = container('<p><img src="a.jpg"></p><p>Foto: ANTARA/Hafidz Mubarak</p>');
    expect(joinCaptions(root)).toBe(1);
  });

  it('accepts a closing "Foto: …" sentence and drops a repeated cover photo (Detik phone photo stories)', () => {
    const item = (n: number, cap: string) =>
      `<div class="detailFoto__item" id="detail-foto-${n}"><div class="detailFoto__img"><img src="https://img.example/${cap[0]}.jpg?w=700"></div>` +
      `<h3 class="detailFoto__title m-0 text-center"><p>${cap}</p></h3></div>`;
    const a = 'Polisi menyampaikan pengungkapan kasus di Jakbar, Sabtu (9/5/2026). Foto: Andhika Prasetia/detikFoto';
    const b = 'Kapal pesiar MV Hondius bersandar.<br>Foto: REUTERS/Borja Suarez';
    const c = 'Trump mendorong pembelian pesawat komersial.Foto: REUTERS/Kylie Cooper';
    const root = container(`<div class="detailFoto__list">${item(1, a)}${item(2, a)}${item(3, b)}${item(4, c)}</div>`);
    expect(joinCaptions(root)).toBe(4);
    dropRepeatedPhotos(root);
    expect(root.querySelector('h3')).toBeNull();
    expect([...root.querySelectorAll('figcaption')].map((c) => c.textContent)).toEqual([
      a,
      'Kapal pesiar MV Hondius bersandar. Foto: REUTERS/Borja Suarez',
      'Trump mendorong pembelian pesawat komersial. Foto: REUTERS/Kylie Cooper',
    ]);
  });

  it('leaves a real subheading or paragraph after a photo alone', () => {
    const root = container('<p><img src="a.jpg"></p><h3>Putusan MK dan MA</h3><p><img src="b.jpg"></p><p>Ia mengatakan foto itu diambil kemarin.</p>' +
        '<p><img src="c.jpg"></p><p>Ia menjelaskan isinya. Foto: yang beredar itu palsu, kata polisi. Penyelidikan masih berjalan.</p>');
    expect(joinCaptions(root)).toBe(0);
    expect(root.querySelector('h3')?.textContent).toBe('Putusan MK dan MA');
  });

  it('skips photos already in a figure', () => {
    const root = container('<figure><img src="a.jpg"></figure><p>(Foto: x)</p>');
    expect(joinCaptions(root)).toBe(0);
  });
});

describe('photo viewer', () => {
  it('collects the hero and article photos, not social-post thumbnails', () => {
    const root = container(
      '<figure class="hero"><img src="h.jpg"></figure><div class="content"><p><img src="a.jpg"></p>' +
        '<figure data-embed="youtube"><a data-embed-link="youtube"><img src="t.jpg"></a></figure></div>',
    );
    expect(galleryPhotos(root).map((i) => i.getAttribute('src'))).toEqual(['h.jpg', 'a.jpg']);
  });

  it('opens the widest srcset candidate', () => {
    const img = container('<img src="https://x.example/s.jpg" srcset="https://x.example/s.jpg 400w, https://x.example/l.jpg 1200w, https://x.example/m.jpg 800w">')
      .firstElementChild as HTMLImageElement;
    expect(largestSource(img)).toBe('https://x.example/l.jpg');
  });
});
