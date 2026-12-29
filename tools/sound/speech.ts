/**
 * A voice, worked out from nothing: "Spirits of Doom." A buzz like that of the vocal cords
 * goes through resonances where a mouth has them, and noise makes the consonants. This is how the
 * talking programs of the eighties did it. Pure.
 *
 * Where the resonances of the vowels are is common knowledge of phonetics: G. E. Peterson and
 * H. L. Barney, "Control methods used in a study of the vowels", 1952, for men. The rest was
 * tried out with a speech recogniser as the listener.
 */

/** What the mouth does at a moment. In between, everything moves in a straight line. */
type Mouth = {
  /** Milliseconds from the start. */
  readonly at: number;
  /** The first three resonances, Hz. */
  readonly formants: readonly [number, number, number];
  /** How loud the buzz is, 0 to 1, and the noise that goes the same way: breath. */
  readonly buzz: number;
  readonly breath: number;
  /** Noise made at the teeth or the palate: how loud, around which frequency, and how wide. */
  readonly hiss: number;
  readonly hissAt: number;
  readonly hissWidth: number;
};

type Change = Partial<Omit<Mouth, 'at'>>;
/** Milliseconds since the one before, and what is different then. */
type Step = readonly [number, Change];

const closed: Change = { buzz: 0, breath: 0, hiss: 0 };

const phrase: readonly Step[] = [
  // s
  [0, { formants: [350, 1500, 2500], buzz: 0, breath: 0, hiss: 0.1, hissAt: 5600, hissWidth: 2200 }],
  [25, { hiss: 0.78 }],
  [112, { hiss: 0.78 }],
  // p: closed, then the lips let go
  [12, { hiss: 0, formants: [300, 900, 2200] }],
  [40, { hissAt: 1100, hissWidth: 1200 }],
  [2, { hiss: 0.81 }],
  [10, { hiss: 0.1, buzz: 0.6 }],
  // i
  [16, { hiss: 0, formants: [448, 1979, 2500], buzz: 1 }],
  [55, { formants: [448, 2029, 2550] }],
  // r
  [45, { formants: [350, 1250, 1753], buzz: 0.85 }],
  [30, {}],
  // i
  [40, { formants: [448, 1929, 2450], buzz: 0.95 }],
  [40, { formants: [448, 1979, 2550] }],
  // ts: closed, then a hiss
  [18, { formants: [330, 1800, 2650], buzz: 0.2 }],
  [5, closed],
  [35, { hissAt: 5400, hissWidth: 2200 }],
  [3, { hiss: 0.574 }],
  [49, { hiss: 0.41 }],
  // o
  [15, { hiss: 0, formants: [579, 1293, 2450], buzz: 0.8 }],
  [55, { formants: [619, 1193, 2400], buzz: 0.9 }],
  // v
  [22, { formants: [300, 1050, 2200], buzz: 0.4, hiss: 0.1, hissAt: 3500, hissWidth: 4000 }],
  [31, { buzz: 0.35 }],
  // d: closed with a hum, then a burst
  [12, { formants: [240, 1650, 2600], buzz: 0.17, hiss: 0 }],
  [44, { hissAt: 4012, hissWidth: 1500 }],
  [2, { hiss: 0.71 }],
  [10, { hiss: 0.1, buzz: 0.8 }],
  // oo, long
  [15, { hiss: 0, formants: [298, 1569, 2450], buzz: 1 }],
  [75, { formants: [298, 1038, 2250] }],
  [198, { formants: [288, 988, 2200] }],
  // m
  [30, { formants: [250, 900, 2150], buzz: 0.57 }],
  [90, { buzz: 0.456 }],
  [50, { buzz: 0 }],
];

/** The pitch, Hz: milliseconds and height. It goes down into the vault. */
const melody: readonly (readonly [number, number])[] = [
  [0, 105], [190, 118], [330, 108], [600, 96], [800, 92], [900, 98], [1150, 78], [1350, 62],
];

const between = (a: number, b: number, part: number): number => a + (b - a) * part;

const start: Mouth = {
  at: 0, formants: [500, 1500, 2500], buzz: 0, breath: 0, hiss: 0, hissAt: 3000, hissWidth: 1000,
};
const mouths: readonly Mouth[] = phrase.reduce<readonly Mouth[]>((all, [wait, change]) => {
  const before = all.at(-1) ?? start;
  return [...all, { ...before, ...change, at: before.at + wait }];
}, []);

const phraseMilliseconds = mouths.at(-1)?.at ?? 0;

const mouthAt = (time: number): Mouth => {
  const next = mouths.findIndex(({ at }) => at > time);
  const [a, b] = [mouths[next - 1] ?? mouths.at(-1) ?? start, mouths[next] ?? mouths.at(-1) ?? start];
  const part = b.at === a.at ? 0 : (time - a.at) / (b.at - a.at);
  const mixed = (of: (mouth: Mouth) => number): number => between(of(a), of(b), part);
  return {
    at: time,
    formants: [mixed(({ formants }) => formants[0]), mixed(({ formants }) => formants[1]), mixed(({ formants }) => formants[2])],
    buzz: mixed(({ buzz }) => buzz),
    breath: mixed(({ breath }) => breath),
    hiss: mixed(({ hiss }) => hiss),
    hissAt: mixed(({ hissAt }) => hissAt),
    hissWidth: mixed(({ hissWidth }) => hissWidth),
  };
};

const pitchAt = (time: number): number => {
  const next = melody.findIndex(([at]) => at > time);
  const [[from, low], [to, high]] = [melody[next - 1] ?? melody.at(-1) ?? [0, 100], melody[next] ?? melody.at(-1) ?? [1, 100]];
  return to === from ? low : between(low, high, (time - from) / (to - from));
};

/** A resonance, as D. H. Klatt's synthesizer of 1980 has it: 1 for the deepest tones. */
const resonance = (rate: number) => {
  let [last, older] = [0, 0];
  return (input: number, frequency: number, width: number): number => {
    const c = -Math.exp((-2 * Math.PI * width) / rate);
    const b = 2 * Math.exp((-Math.PI * width) / rate) * Math.cos((2 * Math.PI * Math.min(frequency, rate * 0.48)) / rate);
    const output = (1 - b - c) * input + b * last + c * older;
    [older, last] = [last, output];
    return output;
  };
};

/** The voice at this many samples a second, as long as asked for, -1 to 1. */
export const speech = (rate: number, length: number, noise: Float64Array): Float64Array => {
  const [first, second, third, fourth, teeth] = [
    resonance(rate), resonance(rate), resonance(rate), resonance(rate), resonance(rate),
  ];
  let [turns, before, lastHiss, lastThroat] = [0, 0, 0, 0];
  const sound = Float64Array.from({ length }, (_, index) => {
    const time = (index * phraseMilliseconds) / length;
    const { formants, buzz, breath, hiss, hissAt, hissWidth } = mouthAt(time);
    turns = (turns + pitchAt(time) / rate) % 1;
    // The cords open slowly and shut at once: that is the moment one hears.
    const open = turns < 0.6 ? turns / 0.6 : 0;
    const flow = open ** 2 * (1 - open) * 6.75;
    const now = noise[index] ?? 0;
    // What the lips let out is how fast the flow changes.
    const source = buzz * (flow - before) * 2.2 + breath * now * 0.25;
    before = flow;
    const throat = fourth(
      third(second(first(source, formants[0], 80), formants[1], 100), formants[2], 150), 3500, 250);
    const hissed = teeth(now, hissAt, hissWidth);
    const sharp = hissed - lastHiss;
    lastHiss = hissed;
    // A little brighter, as somebody who raises his voice.
    const bright = throat + 3 * (throat - lastThroat);
    lastThroat = throat;
    return bright + hiss * sharp * 0.018;
  });
  const loudest = sound.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  return sound.map((sample) => sample / loudest);
};
