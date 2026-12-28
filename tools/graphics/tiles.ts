/** Fonts, tiles and textures, cut from converted pictures (docs/graphics.md). Pure. */

import { toPlanar } from './planar.ts';
import type { Indexed } from './planar.ts';

/** Cuts a picture into tiles, from left to right and from top to bottom. */
export const cutTiles = (sheet: Indexed, width: number, height: number): readonly Indexed[] => {
  if (sheet.width % width !== 0 || sheet.height % height !== 0) {
    throw new Error(
      `${sheet.width} x ${sheet.height} cannot be cut into tiles of ${width} x ${height}`,
    );
  }
  const across = sheet.width / width;
  return Array.from({ length: across * (sheet.height / height) }, (_, tile) => {
    const left = (tile % across) * width;
    const top = Math.floor(tile / across) * height;
    return {
      width,
      height,
      pixels: Array.from({ length: height }, (_, line) => {
        const start = (top + line) * sheet.width + left;
        return sheet.pixels.slice(start, start + width);
      }).flat(),
    };
  });
};

/** One bit per pixel, set where the colour is not 0; the width is a multiple of 8. */
export const toOnePlane = ({ width, pixels }: Indexed): Buffer => {
  if (width % 8 !== 0) throw new Error(`width ${width} is not a multiple of 8`);
  return Buffer.from(
    Array.from({ length: pixels.length / 8 }, (_, index) =>
      pixels
        .slice(index * 8, index * 8 + 8)
        .reduce((byte, colour) => (byte << 1) | (colour === 0 ? 0 : 1), 0),
    ),
  );
};

/** One byte per pixel, for effects that look colours up. */
export const toTexture = ({ width, height, pixels }: Indexed): Buffer => {
  const isPower = (value: number): boolean => value > 0 && (value & (value - 1)) === 0;
  if (!isPower(width) || !isPower(height)) {
    throw new Error(`a texture of ${width} x ${height}: both have to be powers of 2`);
  }
  return Buffer.from(pixels);
};

const firstCharacter = 32;
const characters = 96;

export type FontSpec = {
  readonly sheet: Indexed;
  /** The characters on the sheet, in the order of its tiles. */
  readonly order: string;
  readonly width: number;
  readonly height: number;
  /** 1 gives a mask to be coloured by the program, 4 the sheet's own colours. */
  readonly planes: 1 | 4;
};

/**
 * 96 bytes: for each ASCII code from 32 on the number of its tile. Characters that
 * are not on the sheet get the space's. Then the tiles.
 */
export const encodeFont = ({ sheet, order, width, height, planes }: FontSpec): Buffer => {
  const tiles = cutTiles(sheet, width, height);
  if (order.length > tiles.length) {
    throw new Error(`${order.length} characters, but only ${tiles.length} tiles`);
  }
  const wrong = [...order].find((character) => {
    const code = character.charCodeAt(0);
    return code < firstCharacter || code >= firstCharacter + characters;
  });
  if (wrong !== undefined) throw new Error(`"${wrong}" is not an ASCII character`);
  if (new Set(order).size !== order.length) throw new Error('a character is there twice');
  const space = order.indexOf(' ');
  if (space < 0) throw new Error('the font has no space');

  const table = Array.from({ length: characters }, (_, index) => {
    const tile = order.indexOf(String.fromCharCode(firstCharacter + index));
    return tile < 0 ? space : tile;
  });
  return Buffer.concat([
    Buffer.from(table),
    ...tiles.slice(0, order.length).map(planes === 1 ? toOnePlane : toPlanar),
  ]);
};
