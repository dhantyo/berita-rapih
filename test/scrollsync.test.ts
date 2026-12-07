import { describe, expect, it } from 'vitest';
import { placesAt, restore } from '../src/render/scrollsync.ts';

// happy-dom does no layout, so each block gets its place on screen from data-top (and data-h).
function view(html: string, scroll = 0) {
  const div = document.createElement('div');
  div.innerHTML = html;
  document.body.append(div);
  const state = { scroll };
  for (const el of div.querySelectorAll<HTMLElement>('[data-top]')) {
    el.getBoundingClientRect = () => {
      const top = Number(el.dataset.top) - state.scroll;
      const h = Number(el.dataset.h ?? 100);
      const left = Number(el.dataset.left ?? 0);
      return { top, bottom: top + h, height: h, left, right: left + 300, width: 300, x: left, y: top, toJSON: () => ({}) } as DOMRect;
    };
  }
  for (const el of div.querySelectorAll<HTMLElement>(':not([data-top])')) {
    el.getBoundingClientRect = () => ({ top: 0, bottom: 0, height: 0, left: 0, right: 0, width: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  }
  return { div, state, scrollBy: (dy: number) => (state.scroll += dy) };
}

const SENTENCES = [
  'Presiden menerima para mantan pejabat di kediamannya pada Minggu sore.',
  'Pertemuan berlangsung tertutup selama hampir tiga jam tanpa wartawan.',
  'Juru bicara istana menyebut pembicaraan berjalan hangat dan terbuka.',
  'Sejumlah pengamat menilai langkah tersebut sebagai sinyal politik.',
  'Partai oposisi meminta pemerintah menjelaskan isi pertemuan itu.',
  'Polisi memperketat penjagaan di sekitar lokasi sejak pagi hari.',
  'Warga sekitar mengaku tidak tahu ada tamu penting yang datang.',
];
const para = (n: number) => SENTENCES[n - 1]!;

describe('scroll sync', () => {
  it('puts the paragraph from the top of the clean view at the same height on the original page', () => {
    const clean = view([1, 2, 3, 4].map((n) => `<p data-top="${n * 100}">${para(n)}</p>`).join(''), 280);
    const places = placesAt(clean.div, 0, false);
    // Paragraph 2 (200 to 300) still shows its last 20px: it starts 80px above the top of the screen.
    expect(places[0]?.offset).toBe(-80);
    const page = view(
      `<p data-top="0" data-h="400">Menu dan iklan</p>` +
        [1, 2, 3, 4].map((n) => `<p data-top="${400 + n * 150}">Jakarta - ${para(n)} Baca juga: tautan lain</p>`).join(''),
    );
    expect(restore(page.div, places, 0, page.scrollBy)).toBeTruthy();
    // Paragraph 2 is at 700 on the page: scrolled to 780 so it starts 80px above the top again.
    expect(page.state.scroll).toBe(780);
    clean.div.remove();
    page.div.remove();
  });

  it('skips blocks the other view lacks, and slide-out menus off the side of the screen', () => {
    const page = view(
      `<li data-top="0" data-left="400">Menu yang tersembunyi di samping layar, tidak terlihat sama sekali</li>` +
        `<p data-top="0">Iklan: belanja sekarang dan dapatkan potongan harga yang besar sekali</p>` +
        `<p data-top="120">${para(7)}</p>`,
    );
    const places = placesAt(page.div, 0, true);
    const clean = view(`<p data-top="500">${para(6)}</p><p data-top="700">${para(7)}</p>`);
    restore(clean.div, places, 0, clean.scrollBy);
    // Paragraph 7 was 120px down; in the clean view it's at 700, so the view scrolls to 580.
    expect(clean.state.scroll).toBe(580);
    clean.div.remove();
    page.div.remove();
  });

  it('leaves the view alone when nothing matches', () => {
    const a = view(`<p data-top="0">${para(1)}</p>`);
    const b = view(`<p data-top="0">Sesuatu yang sama sekali berbeda dan tidak ada hubungannya.</p>`);
    expect(restore(b.div, placesAt(a.div, 0, false), 0, b.scrollBy)).toBeUndefined();
    expect(b.state.scroll).toBe(0);
    a.div.remove();
    b.div.remove();
  });
});
