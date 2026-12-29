/**
 * A voice, worked out from nothing: "Get out of my fridge!" A buzz like that of the vocal cords
 * goes through resonances where a mouth has them, and noise makes the consonants. This is how the
 * talking programs of the eighties did it. Pure.
 *
 * Where the resonances of the vowels are is common knowledge of phonetics: G. E. Peterson and
 * H. L. Barney, "Control methods used in a study of the vowels", 1952, for men. The rest was
 * tried out until a speech recogniser understood it.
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
  // g: closed, then a burst where the tongue lets go
  [0, { formants: [250, 2000, 2350], buzz: 0.12, breath: 0, hiss: 0, hissAt: 2200, hissWidth: 500 }],
  [35, {}],
  [2, { hiss: 0.9 }],
  [14, { hiss: 0.5, buzz: 0.5 }],
  [8, { hiss: 0, buzz: 0.9, formants: [420, 1950, 2450] }],
  // e
  [28, { formants: [550, 1820, 2500], buzz: 1 }],
  [55, { formants: [550, 1780, 2520], buzz: 0.95 }],
  // t, which goes over into the next word
  [22, { formants: [400, 1800, 2600], buzz: 0.4 }],
  [6, closed],
  [32, { hissAt: 4200, hissWidth: 1800 }],
  [2, { hiss: 1.1 }],
  [18, { hiss: 0.5, breath: 0.4, formants: [600, 1500, 2550] }],
  [10, { hiss: 0, breath: 0.1, buzz: 0.8 }],
  // ou
  [25, { formants: [760, 1300, 2500], buzz: 1, breath: 0 }],
  [70, { formants: [740, 1200, 2450] }],
  [75, { formants: [450, 880, 2300], buzz: 0.95 }],
  // t, short: the tongue only taps
  [18, { formants: [350, 1500, 2550], buzz: 0.35 }],
  [6, { buzz: 0.12, hissAt: 4000 }],
  [22, {}],
  [2, { hiss: 0.6 }],
  [10, { hiss: 0.1, buzz: 0.6 }],
  // o
  [14, { hiss: 0, formants: [600, 1250, 2450], buzz: 0.85 }],
  [45, { formants: [620, 1180, 2400] }],
  // v
  [22, { formants: [300, 1050, 2200], buzz: 0.32, hiss: 0.12, hissAt: 3500, hissWidth: 4000 }],
  [35, { buzz: 0.35 }],
  // m
  [15, { formants: [260, 1120, 2200], buzz: 0.47, hiss: 0 }],
  [80, {}],
  // y
  [18, { formants: [650, 1150, 2450], buzz: 1 }],
  [70, { formants: [760, 1250, 2500] }],
  [85, { formants: [380, 2050, 2650], buzz: 0.95 }],
  // f
  [25, { formants: [330, 1500, 2300], buzz: 0.1, hiss: 0.24, hissAt: 4500, hissWidth: 6000 }],
  [15, { buzz: 0, hiss: 0.34 }],
  [76, { formants: [320, 1150, 1560] }],
  // r
  [18, { hiss: 0, buzz: 0.75 }],
  [62, { formants: [340, 1150, 1530], buzz: 0.9 }],
  // i
  [45, { formants: [420, 1850, 2450], buzz: 1 }],
  [76, { formants: [420, 1900, 2550] }],
  // dge: closed with a hum, then a long hiss
  [28, { formants: [280, 1900, 2650], buzz: 0.3 }],
  [6, { buzz: 0.14 }],
  [38, { hissAt: 2600, hissWidth: 1000 }],
  [3, { hiss: 1.1 }],
  [42, { hiss: 0.85, buzz: 0.12 }],
  [70, { hiss: 0, buzz: 0 }],
];

/** The pitch, Hz: milliseconds and height. He is quite angry about it. */
const melody: readonly (readonly [number, number])[] = [
  [0, 120], [90, 150], [260, 190], [380, 165], [560, 125], [700, 135], [860, 120], [1000, 175], [1120, 140], [1300, 95],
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
  let [turns, before, lastHiss] = [0, 0, 0];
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
    return throat + hiss * sharp * 0.35;
  });
  const loudest = sound.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  return sound.map((sample) => sample / loudest);
};
