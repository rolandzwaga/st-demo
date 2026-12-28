import { PNG } from 'pngjs';
import type { Frame } from './frame.ts';

const rgbaBytes = 4;
const opaque = 255;

export const decodePng = (data: Buffer): Frame => {
  const { width, height, data: rgba } = PNG.sync.read(data);
  return { width, height, rgb: Buffer.from(rgba.filter((_, index) => index % rgbaBytes !== 3)) };
};

export const encodePng = ({ width, height, rgb }: Frame): Buffer => {
  const rgba = Array.from({ length: width * height }, (_, index) => [
    ...rgb.subarray(index * 3, index * 3 + 3),
    opaque,
  ]).flat();
  return PNG.sync.write(Object.assign(new PNG({ width, height }), { data: Buffer.from(rgba) }));
};
