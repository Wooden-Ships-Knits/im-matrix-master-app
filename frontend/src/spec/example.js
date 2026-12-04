/**
 * The worked example: the AUTUMN LEAF CREW CHUNKY S/M paper spec (F27, K 59
 * YPE 2 W 646, SY ONLY), copied off a phone photo of the sheet on 4 Dec 2026.
 *
 * It shows a new user what a finished sheet looks like: the letters A–X on
 * the front, Z… on the back, the notes, the revisions scribbled at the
 * bottom. The numbers were read off a photo, so they are an example, not
 * the style's spec.
 */
import { RULES } from './grading.js';

export const STICKERS = {
  intarsia: { name: 'Intarsia area', text: 'INTARSIA', w: 110, h: 64 },
  embro: { name: 'Embro', text: 'EMBRO', w: 70, h: 44 },
  pocket: { name: 'Pocket', text: 'SAKU', w: 64, h: 56 },
  label: { name: 'Label', text: 'LABEL', w: 46, h: 20 },
  ok: { name: '✓ Benar', text: '✓ BENAR', w: 84, h: 26 },
  no: { name: '✗ Salah', text: '✗ SALAH', w: 84, h: 26 },
};

export function exampleDoc(blank, uid) {
  const s = blank();
  s.example = true;
  s.header = {
    cat: 'K', season: '59', content: 'YPE', gauge: '2', style: 'W', no: '646',
    channel: 'SY ONLY', name: 'AUTUMN LEAF CREW CHUNKY',
  };
  s.garment = { body: 'pullover', neck: 'crew', sleeve: 'ls', cut: 'setin', hem: 'slit', cuff: 'rib' };
  const P = (letter, type, value, a, b, lab, o = {}) => ({
    id: uid(), kind: 'pom', tab: 'spec', letter, type, value: String(value), caption: o.cap || '',
    tm: o.tm ?? RULES[type].tol[0], tp: o.tp ?? RULES[type].tol[1], ov: {},
    a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, c: o.c ? { x: o.c[0], y: o.c[1] } : null,
    lab: { dx: lab[0], dy: lab[1], end: !!o.end },
  });
  const N = (letter, x, y, w, text, anc) => ({
    id: uid(), kind: 'note', tab: 'spec', letter, x, y, w, text, anchor: anc ? { x: anc[0], y: anc[1] } : null,
  });
  const T = (type, x, y, w, h, text) => ({
    id: uid(), kind: 'sticker', tab: 'spec', type, x, y, w, h, text: text ?? STICKERS[type].text,
  });
  s.items = [
    N('A', 24, 78, 240, 'STEAM TIDAK BOLEH LEPEK. BADAN DEPAN LEBIH PENDEK DARI BADAN BELAKANG'),
    N('B', 24, 130, 240, 'BENANG SAMBUNGAN TIDAK BOLEH DI TENGAH, HARUS DI SISI LINK'),
    N('B1', 24, 178, 240, 'PLAKET LEHER TIDAK BOLEH BERGELOMBANG'),
    N('C', 300, 78, 230, 'KEDUA TANGAN HARUS SAMA KETIKA DISATUKAN'),
    N('E', 300, 130, 230, 'INTARSIA PADA BADAN DEPAN SAJA', [380, 378]),
    T('intarsia', 330, 378, 100, 62, 'INTARSIA'),
    P('F', 'tinggi', 55, [232, 243], [232, 560], [8, 0], { cap: 'TINGGI' }),
    P('G', 'lebar', 60, [214, 552], [446, 552], [-30, 26]),
    P('H', 'lebar', 58, [213, 470], [447, 470], [-30, -12]),
    P('I', 'lebar', 58, [212, 362], [448, 362], [-30, -12]),
    P('L', 'leher', 16, [292, 224], [368, 224], [-20, -30]),
    P('M', 'bahubahu', '41½', [218, 246], [442, 246], [-125, -31]),
    P('O', 'tangan', 59, [218, 246], [50.3, 533.2], [-114, -60]),
    P('S', 'manset', '7½', [62.3, 512.4], [50.3, 533.2], [-42, 52]),
    P('T', 'armlengkung', '23½', [442, 246], [448, 350], [81.5, -49], { cap: 'IKUT LENGKUNGAN', c: [430, 300] }),
    P('U', 'armlurus', 22, [424, 243], [424, 350], [96, -6.5], { cap: 'LURUS' }),
    P('V', 'cb', 79, [368, 230], [609.7, 533.2], [56, -17]),
    P('W', 'relaxarm', 49, [448, 352], [566.4, 558.2], [53, 135], { cap: 'RELAX IKUT GARIS' }),
    P('X', 'relaxbody', 33, [436, 352], [436, 534], [-70, 57], { cap: 'RELAX' }),
    N('Y', 470, 650, 200, 'LINK PADA BADAN AGAK KE DEPAN', [447, 505]),
    P('Z', 'belahan', 4, [206, 540], [206, 560], [-86, 50], { cap: 'BELAHAN DEPAN' }),
    P('Z1', 'belahan', 5, [826, 538], [826, 560], [-86, 51], { cap: 'BELAHAN BELAKANG' }),
    P('Z2', 'tinggi', 58, [852, 243], [852, 560], [8, 0], { cap: 'TINGGI', tm: 0.5, tp: 1 }),
    P('Z4', 'plaket', '3¼', [950, 234], [950, 240], [18, -46.5], { cap: 'T. PLAKET' }),
    N('Z5', 700, 78, 240, 'SAMBUNGAN PLAKET LEHER DI TENGAH BELAKANG, DI DALAM', [950, 238]),
    N('Z6', 1000, 78, 250, 'PERTEMUAN PLAKET LEHER ADA MATANYA, SISA 1 MATA DI BAWAH LINK LEHER'),
    N('Z7', 700, 650, 260, 'LINK ANTARA BADAN DEPAN DAN BELAKANG HARUS LURUS'),
    N('Z8', 700, 704, 260, 'CEK SEMUA UJUNG LINK, TIDAK BOLEH RUNCING'),
    T('ok', 1000, 692, 84, 26), T('no', 1094, 692, 84, 26),
    N('', 24, 660, 330, 'U/WARNA: LIHAT COLOR SEQUENCE!!'),
    N('', 24, 692, 330, 'U/UKURAN INTARSIA DAN EMBRO: LIHAT GAMBAR!'),
    N('', 24, 724, 330, 'PASTIKAN CHECK INTARSIA DENGAN MAL!'),
  ];
  s.revisions = [
    { date: '2026-05-27', note: 'Tinggi & lebar badan diubah (lihat coretan di spec kertas)', changes: [] },
    { date: '2025-12-16', note: '+ belahan, + tinggi plaket', changes: [] },
    { date: '2024-11-14', note: 'Spec dibuat (ASLI)', changes: [] },
  ];
  return s;
}
