/**
 * Small helpers the pictures are drawn with: flat shapes on a 64×64 square,
 * without outlines. Everything is plain SVG text, so it needs no files and is
 * sharp at any size.
 */
export const INK = '#1b2233';
export const WHITE = '#ffffff';

export const circle = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${more && ` ${more}`}/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, more = '') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${more && ` ${more}`}/>`;
export const box = (x: number, y: number, w: number, h: number, r: number, fill: string, more = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${more && ` ${more}`}/>`;
export const path = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}"${more && ` ${more}`}/>`;
/** A line with round ends. */
export const line = (d: string, color: string, width = 3, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more && ` ${more}`}/>`;
/** Shapes moved (and scaled, and turned around the square's middle). */
export const at = (x: number, y: number, scale: number, shapes: string, turn = 0) =>
  `<g transform="translate(${x} ${y}) scale(${scale})${turn ? ` rotate(${turn} 32 32)` : ''}">${shapes}</g>`;
/** The same shapes again, mirrored left to right. */
export const both = (shapes: string) => `${shapes}<g transform="matrix(-1 0 0 1 64 0)">${shapes}</g>`;

/** Two eyes with a glint. */
export const eyes = (left: number, right: number, y: number, r: number, white: string = WHITE, pupil: string = INK) =>
  [left, right].map((x) => circle(x, y, r, white) + circle(x, y + r * 0.1, r * 0.55, pupil) + circle(x - r * 0.2, y - r * 0.2, r * 0.18, WHITE)).join('');

/** A finished picture. It is decoration: names and texts are always next to it. */
export const svg = (shapes: string) => `<svg class="art" viewBox="0 0 64 64" aria-hidden="true">${shapes}</svg>`;
