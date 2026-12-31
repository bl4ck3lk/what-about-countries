import { GOODS } from '../atlas/data';
import { HERITAGE, goodColour } from '../atlas/scales';
import { real } from '../atlas/theme';

/** Small pictures for the map, drawn at twice the screen size: once for the light page and once for the dark one. */
const RATIO = 2;
type Picture = { width: number; height: number; data: Uint8ClampedArray };

function draw(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void): Picture {
  const canvas = document.createElement('canvas');
  canvas.width = width * RATIO; canvas.height = height * RATIO;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.scale(RATIO, RATIO);
  paint(c);
  return { width: canvas.width, height: canvas.height, data: c.getImageData(0, 0, canvas.width, canvas.height).data };
}
const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };

// The dot of a town is white with dark ink on both pages.
const INK = '#1b2733';
/** The colour of a mark, and the ring that parts it from the map */
const fill = (c: CanvasRenderingContext2D, colour: string, ring = 1.3) => {
  c.fillStyle = real(colour); c.fill(); c.strokeStyle = real('var(--map-gap)'); c.lineWidth = ring; c.stroke();
};

function town(size: number, kind: 'town' | 'seat' | 'capital') {
  return draw(size, size, c => {
    const m = size / 2;
    c.lineWidth = 1.2; c.strokeStyle = INK; c.fillStyle = '#fff';
    disc(c, m, m, m - 1.1); c.fill(); c.stroke();
    if (kind === 'town') return;
    c.fillStyle = INK;
    if (kind === 'seat') { disc(c, m, m, m * 0.42); c.fill(); return; }
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = (m - 2) * (i % 2 ? 0.42 : 1), a = Math.PI * (i / 5 - 0.5);
      c.lineTo(m + r * Math.cos(a), m + r * Math.sin(a));
    }
    c.fill();
  });
}

function pill(text: string, colour: string) {
  const probe = document.createElement('canvas').getContext('2d')!;
  const font = '600 10.5px "Atlas Sans Semibold", sans-serif';
  probe.font = font;
  const width = Math.max(18, Math.ceil(probe.measureText(text).width) + 9);
  return draw(width + 2, 18, c => {
    c.beginPath(); c.roundRect(1, 1, width, 16, 3.5);
    fill(c, colour, 1.25);
    c.fillStyle = '#fff'; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, 1 + width / 2, 9.6);
  });
}

function plane() {
  return draw(18, 18, c => {
    disc(c, 9, 9, 7.6); fill(c, 'var(--plane)');
    c.translate(9, 9); c.rotate(Math.PI / 4); c.fillStyle = '#fff'; c.beginPath();
    for (const [x, y] of [[0, -5.6], [0.9, -4], [0.9, -1.4], [5, 1.3], [5, 2.5], [0.9, 1.3], [0.8, 3.6], [2.2, 4.7], [2.2, 5.5], [0, 4.9], [-2.2, 5.5], [-2.2, 4.7], [-0.8, 3.6], [-0.9, 1.3], [-5, 2.5], [-5, 1.3], [-0.9, -1.4], [-0.9, -4]]) c.lineTo(x, y);
    c.fill();
  });
}
function anchor() {
  return draw(18, 18, c => {
    disc(c, 9, 9, 7.6); fill(c, 'var(--anchor)');
    c.strokeStyle = '#fff'; c.lineWidth = 1.35; c.lineCap = 'round';
    disc(c, 9, 5.3, 1.3); c.stroke();
    c.beginPath(); c.moveTo(9, 6.8); c.lineTo(9, 13.2); c.moveTo(6.9, 8.3); c.lineTo(11.1, 8.3); c.stroke();
    c.beginPath(); c.arc(9, 9.1, 4.1, Math.PI * 0.12, Math.PI * 0.88); c.stroke();
  });
}
function peak() {
  return draw(12, 11, c => {
    c.beginPath(); c.moveTo(6, 1.4); c.lineTo(11, 9.8); c.lineTo(1, 9.8); c.closePath();
    c.lineJoin = 'round'; fill(c, 'var(--map-peak)', 1); c.fill();
  });
}
/** World Heritage: a temple for culture, a tree for nature, a square inside the disc for both */
function heritage(kind: number) {
  return draw(18, 18, c => {
    disc(c, 9, 9, 7.6); fill(c, HERITAGE[kind][1]);
    c.fillStyle = '#fff'; c.beginPath();
    if (kind === 0) {
      c.moveTo(9, 3.9); c.lineTo(13.4, 6.7); c.lineTo(4.6, 6.7); c.fill();
      for (const x of [5.4, 8.3, 11.2]) c.fillRect(x, 7.5, 1.4, 3.9);
      c.fillRect(4.6, 12.1, 8.8, 1.3);
    } else if (kind === 1) {
      for (const [top, half, foot] of [[3.4, 2.7, 7.6], [5.8, 3.8, 11.2]]) { c.moveTo(9, top); c.lineTo(9 + half, foot); c.lineTo(9 - half, foot); }
      c.fill(); c.fillRect(8.3, 11, 1.4, 2.9);
    } else {
      c.moveTo(9, 4.4); c.lineTo(13.6, 9); c.lineTo(9, 13.6); c.lineTo(4.4, 9); c.fill();
    }
  });
}
function hatch() {
  return draw(8, 8, c => {
    c.strokeStyle = real('var(--map-hatch)'); c.lineWidth = 1;
    for (const o of [-8, 0, 8]) { c.beginPath(); c.moveTo(o, 8); c.lineTo(o + 8, 0); c.stroke(); }
  });
}

export function pictures(): Map<string, Picture> {
  const all = new Map<string, Picture>([
    ['town', town(8, 'town')], ['town-large', town(10, 'town')], ['seat', town(11, 'seat')], ['capital', town(15, 'capital')],
    ['plane', plane()], ['anchor', anchor()], ['peak', peak()], ['heritage-0', heritage(0)], ['heritage-1', heritage(1)], ['heritage-2', heritage(2)], ['hatch', hatch()],
  ]);
  for (const [key, [symbol, , group]] of Object.entries(GOODS)) all.set(`good-${key}`, pill(symbol, goodColour(group)));
  return all;
}
export const PICTURE_RATIO = RATIO;
