import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  bobs, crashFrames, crashOrders, crashPicture, crashPictures, crashSprites, crashTones, crashTune, drawnIn, frozenAt,
} from '../../tools/graphics/crash.ts';
import { frameOfBar } from '../../tools/sound/dubstep.ts';

/** Until the part is over: how far the tune still goes, and 100 pictures more than that. */
const pictures = Array.from({ length: crashPictures.leap + crashTune.leaves - crashTune.again + 100 }, (_, index) => index);

test('nothing goes over the edge of the screen, as nothing is clipped', () => {
  const outside = pictures.filter((picture) => drawnIn(picture).some(({ sprite, x, y }) =>
    x < 0 || y < 0 || x + sprite.size > 320 || y + sprite.size > 200));
  assert.deepEqual(outside, []);
});

test('there are 24 of them until they go, and in space only sizes that there is a program for', () => {
  pictures.filter((picture) => picture < crashPictures.goes).forEach((picture) => assert.equal(drawnIn(picture).length, bobs));
  const left = [0, 1, 2, 45, 46, 100].map((later) => drawnIn(crashPictures.goes + later).length);
  assert.deepEqual(left, [23, 23, 22, 1, 0, 0]);
  const sizes = new Set(pictures.flatMap((picture) => drawnIn(picture).map(({ sprite }) => sprite.size)));
  assert.deepEqual([...sizes].toSorted((one, other) => one - other), Array.from({ length: 10 }, (_, index) => 16 + 2 * index));
});

test('the far ones are drawn first', () => {
  // The bigger, the nearer. Two that do not touch may be in any order.
  const wrong = pictures.slice(crashPictures.leap + bobs + 32).flatMap((picture) => {
    const all = drawnIn(picture);
    return all.flatMap((one, index) => all.slice(index + 1).filter((other) =>
      one.sprite.size > other.sprite.size + 4 &&
      Math.hypot(one.x - other.x + (one.sprite.size - other.sprite.size) / 2, one.y - other.y + (one.sprite.size - other.sprite.size) / 2) <
        (one.sprite.size + other.sprite.size) / 2));
  });
  assert.deepEqual(wrong, []);
});

test('each order has every pentagram once', () => {
  const all = [...crashOrders()];
  assert.equal(all.length, 8 * bobs);
  Array.from({ length: 8 }, (_, index) => all.slice(index * bobs, (index + 1) * bobs)).forEach((order) =>
    assert.deepEqual(order.toSorted((one, other) => one - other), Array.from({ length: bobs }, (_, bob) => bob)));
});

test('the programs that draw them fit in the memory they are given', async () => {
  const source = await readFile(new URL('../../src/effects/crash.s', import.meta.url), 'utf8');
  const room = Number(/^CRASH_CODE_BYTES equ +(\d+)/m.exec(source)?.[1]);
  const words = crashSprites();
  const turning = 12 * 16 * 4;
  // For 16 pixels: nothing, one instruction of 8 bytes, or two of them.
  const bytesFor = (covered: number, set: number): number =>
    covered === 0 ? 0 : covered === 0xffff || set === 0 || set === covered * 0x10001 ? 8 : 16;
  const { bytes } = Array.from({ length: 10 }, (_, index) => 16 + 2 * index).reduce(
    (sum, size) => {
      const groups = Math.ceil(size / 16);
      const plane = (line: number, which: number): bigint => Array.from({ length: groups }, (_, group) => group)
        .reduce((all, group) => (all << 16n) | BigInt(words.readUInt16BE(sum.at + (line * groups + group) * 6 + which * 2)), 0n);
      const own = Array.from({ length: size * 16 }, (_, index) => [index >> 4, index & 15] as const).reduce(
        (all, [line, shift]) => {
          const [covered, low, high] = [0, 1, 2].map((which) => plane(line, which) << BigInt(64 - 16 * groups - shift)) as [bigint, bigint, bigint];
          return all + [48n, 32n, 16n, 0n].reduce((some, place) => {
            const [mask, one, two] = [covered, low, high].map((value) => Number((value >> place) & 0xffffn)) as [number, number, number];
            return some + bytesFor(mask, one * 0x10000 + two);
          }, 0);
        }, 0);
      return { at: sum.at + size * groups * 6, bytes: sum.bytes + own + 16 * 2 };
    },
    { at: turning, bytes: 34 * 4 * (1 + 2 + 3 + 4) + 4 * 2 + 12 * (16 * 8 + 2) },
  );
  assert.ok(bytes <= room, `${bytes} bytes, room for ${room}`);
  assert.ok(room - bytes < 8192, `${room - bytes} bytes are never used`);
});

test('the bombs come in one after the other, into the picture that has frozen', () => {
  const white = (time: number): number => frozenAt(time, 225).pixels.filter((colour) => colour === 15).length;
  const own = white(20) / 3;
  assert.ok(own > 80);
  assert.deepEqual([19, 99, 100, 101, 102, 140].map((time) => white(time) / own), [0, 3, 4, 4, 5, 24]);
});

test('bombs are white, and what comes out of them is red', () => {
  assert.deepEqual(crashPicture(0).palette.slice(0, 4), [0, 0x777, 0x620, 0x732]);
  // All of colour 1 has gone when it changes.
  assert.ok(crashPicture(crashPictures.star - 1).pixels.every((colour) => colour !== 1));
});

test('the tones go down, and up again', () => {
  const tones = crashTones();
  const periods = Array.from({ length: bobs }, (_, index) => tones.readUInt16BE(index * 2));
  assert.deepEqual(periods, periods.toSorted((one, other) => one - other));
  assert.ok(periods.every((period) => period > 0 && period < 4096));
});

test('the tune goes on at the beginning of a bar, and comes back at one', () => {
  assert.deepEqual([crashTune.again, crashTune.leaves, crashTune.returns].map(Math.round), [4, 11, 47].map((bar) => Math.round(frameOfBar(bar))));
  assert.equal(crashFrames, 859);
});
