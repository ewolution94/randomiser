// The draw and its staging, with no DOM: who wins, and how each mode plays its way there. The winner
// is drawn first and uniformly; the wheel, the jackpot and the race only stage a result that is
// already fixed. Pure functions with the random source passed in, so tests/staging.test.mjs can
// check that every staging lands on the winner. Self-contained on purpose: Node runs this file
// directly in the tests (type stripping), so it imports nothing.

export type Drama = 'chill' | 'normal' | 'max';
export type Random = () => number;

const TAU = Math.PI * 2;

/** An index into `n` from `random()` in [0, 1), for the staging's own choices (the show, not the draw). */
export function pickIndex(n: number, random: Random): number {
  if (n <= 0) return -1;
  return Math.min(n - 1, Math.floor(random() * n));
}

/**
 * The draw itself: an index into `n`, exactly uniform, from 32-bit random words (the browser's crypto
 * in the app). Scaling or `% n` on a word favours the low indices by up to n in 2^32; instead, a word
 * at or above the largest multiple of n is drawn again (Würfle's solo dice do the same), so every
 * index has exactly the same number of words. For 30 names that redraw happens 7 times in a billion.
 */
export function fairIndex(n: number, word: () => number): number {
  if (n <= 0) return -1;
  const limit = Math.floor(0x100000000 / n) * n;
  let w = word() >>> 0;
  while (w >= limit) w = word() >>> 0;
  return w % n;
}

// ---------------------------------------------------------------- the wheel

/**
 * The slice under the pointer when the wheel stands at `theta`. Slice i spans the wheel angles
 * [i, i + 1) × 2π/n clockwise from the top; turning the wheel by +theta moves it clockwise, so the
 * pointer (fixed at the top) reads the wheel at -theta.
 */
export function sliceAt(theta: number, n: number): number {
  const seg = TAU / n;
  const p = (((-theta) % TAU) + TAU) % TAU;
  return Math.min(n - 1, Math.floor(p / seg));
}

/**
 * How a near miss ends. On Max the machine stops against the nail between two names and strains:
 * 'over' goes on to the next name, 'back' settles on the one it's on, and both look the same until
 * it moves. Even odds, so a machine that strains gives nothing away; now and then ('none') it just
 * stops. (Until 2026-12-26 it always went over, so the name it stopped on could never win.)
 */
export type Trick = 'none' | 'over' | 'back';

export function pickTrick(drama: Drama, n: number, random: Random, reduced = false): Trick {
  if (drama !== 'max' || reduced || n < 2) return 'none';
  const x = random();
  return x < 0.4 ? 'over' : x < 0.8 ? 'back' : 'none';
}

/** How long a machine strains, in ms: never the same, and told apart from nothing by its length. */
export const strain = (random: Random) => 800 + random() * 1100;

export type WheelSpin = {
  /** Where the wheel comes to rest, and (with a near miss) where it first stops, against a nail. */
  end: number;
  pre: number;
  trick: Trick;
  /** The main run's length in ms (the near miss's hold and creep come on top). */
  duration: number;
  /** With a near miss, the slice on the other side of the nail: the one it nearly was. */
  decoy: number;
};

/** How wide a peg and the flapper's tip are together, as an angle; a near miss stops just short of it. */
export const contactAngle = (n: number) => Math.min(0.075, (TAU / n) * 0.3);

/**
 * A spin from `theta` that rests in slice `w`, for `seconds` (Settings, tune.ts) and at least
 * `turns` times round. dir: 1 clockwise, -1 the other way; power: 1 for a tap, up to 3 for a hard
 * flick (more turns). With a near miss (pickTrick) it first stops against a nail, at the same
 * distance either way, then creeps over it into `w` or rolls back into `w`.
 */
export function wheelSpin(o: { theta: number; n: number; w: number; dir?: number; power?: number; seconds?: number; turns?: number; trick?: Trick; random: Random; reduced?: boolean }): WheelSpin {
  const { theta, n, w, random } = o;
  const dir = o.dir && o.dir < 0 ? -1 : 1;
  const power = Math.max(1, Math.min(3, o.power ?? 1));
  const seg = TAU / n;
  const trick = o.trick ?? 'none';
  const gap = 0.45 * contactAngle(n);
  // How far into the slice it rests, counted from the edge it came in by: anywhere but the edges,
  // just inside after creeping over, or rolled back from the nail at the far edge.
  const into = trick === 'over' ? 0.12 : trick === 'back' ? 0.88 - gap / seg : 0.18 + random() * 0.64;
  const base = -(w + (dir > 0 ? 1 - into : into)) * seg;
  const turns = Math.max(1, o.turns ?? 5) + random() + (power - 1);
  const k = dir > 0 ? Math.ceil((theta + turns * TAU - base) / TAU) : Math.floor((theta - turns * TAU - base) / TAU);
  const end = base + k * TAU;
  const pre = trick === 'over' ? end - dir * (0.12 * seg + gap) : trick === 'back' ? end + dir * 0.12 * seg : end;
  const duration = (o.seconds ?? 5) * 1000 * (o.reduced ? 0.4 : 1);
  const before = (w + (dir > 0 ? 1 : n - 1)) % n;
  const after = (w + (dir > 0 ? n - 1 : 1)) % n;
  return { end, pre, trick, duration, decoy: trick === 'over' ? before : trick === 'back' ? after : -1 };
}

// ---------------------------------------------------------------- the duck race

/** A duck's places at even steps through the race, 0 to its finishing point (1 is the line). */
export type Curve = { at: number[]; fin: number };

/**
 * What ducks do to each other on Max. `a` starts it, `b` is in the next lane (-1 for the two that
 * need nobody): barge (a shoves b, b loses its stride), tow (a, just behind, bites b's tail and gets
 * pulled along), scare (a quacks, the ducks beside it bolt), bread (both stop and squabble, a gets it
 * and rushes off), whirl (a spins in an eddy and is spat out forwards), nap (a dozes off, then wakes
 * with a start).
 */
export type AnticKind = 'barge' | 'tow' | 'scare' | 'bread' | 'whirl' | 'nap';
export type Antic = { kind: AnticKind; a: number; b: number; /** When, from 0 to 1 of the race. */ from: number; to: number };
export type RacePlan = { curves: Curve[]; runnerUp: number; antics: Antic[] };

export type Overtaking = 'few' | 'some' | 'many';

/**
 * What a duck's pace is made of: `form` lasts the whole race, `mood` changes about nine
 * times (`drift` is how much of it stays; below 0 a good spell tends to follow a bad one). Nine
 * whatever the length: changing with every stroke, a 30 s race averaged out and the pack never split. Much form: an
 * early lead mostly holds. Much mood: it swaps. Clear lead changes a race (eight ducks, 8 s): about
 * 1.8, 2.6 and 3.3.
 */
const OVERTAKING: Record<Overtaking, { form: number; mood: number; drift: number }> = {
  few: { form: 0.16, mood: 0.18, drift: 0.2 },
  some: { form: 0.05, mood: 0.38, drift: 0.05 },
  many: { form: 0, mood: 0.65, drift: -0.3 },
};

/** How often the drama wants a finish by a beak, by a length, by a mile. */
const FINISH: Record<Drama, [number, number, number]> = { chill: [0.1, 0.4, 0.5], normal: [0.25, 0.5, 0.25], max: [0.55, 0.3, 0.15] };
const MARGIN: [number, number][] = [[0.002, 0.025], [0.025, 0.08], [0.08, 0.2]];

/** An antic's length in seconds, and the pace of the two ducks in it: [until this second, factor]. */
const ANTICS: Record<AnticKind, { len: number; a: [number, number][]; b: [number, number][] }> = {
  barge: { len: 1.3, a: [[0.5, 1.4]], b: [[1.1, 0.15]] },
  tow: { len: 1.5, a: [[1.5, 1.45]], b: [[1.5, 0.5]] },
  scare: { len: 1.2, a: [[0.6, 0.5]], b: [[0.2, 1], [1.1, 2.1]] },
  bread: { len: 2, a: [[1.2, 0.12], [2, 1.9]], b: [[1.4, 0.12]] },
  whirl: { len: 1.9, a: [[1.2, 0.1], [1.9, 2.3]], b: [] },
  nap: { len: 1.9, a: [[1.3, 0.04], [1.9, 2.1]], b: [] },
};
const pace = (steps: [number, number][], s: number) => steps.find(([until]) => s < until)?.[1] ?? 1;

/** A roughly normal number, mean 0, spread 1, never past 3. */
const bell = (random: Random) => (random() + random() + random() + random() + random() + random() - 3) * Math.SQRT2;

type Run = { at: number[][]; antics: Antic[] };

/**
 * One honest race: every duck by the same rules, nobody meant to win. The lanes count as a ring here
 * (the last one lies beside the first), so no lane is special; racePlan turns the ring.
 */
function runRace(n: number, random: Random, overtaking: Overtaking, seconds: number, antics: boolean): Run {
  const o = OVERTAKING[overtaking];
  const steps = Math.max(80, Math.min(600, Math.round(seconds * 20)));
  const dt = seconds / steps;
  const ducks = Array.from({ length: n }, () => {
    const K = Math.max(5, Math.round(seconds * 0.9)) + pickIndex(4, random);
    return { K, form: o.form * bell(random), mood: o.mood * bell(random), spells: 8 + 2 * random(), spell: 0, x: 0 };
  });
  const at = ducks.map(() => [0]);
  const done: (Antic & { t0: number })[] = [];
  const busy = (i: number, s: number) => done.some((q) => s < q.to * seconds && (q.a === i || q.b === i || (q.kind === 'scare' && (q.a + n - 1) % n === i)));
  let next = antics ? 0.8 + random() * 1.6 : Infinity;
  for (let j = 1; j <= steps; j++) {
    const s = (j - 1) * dt;
    if (s >= next) {
      next = s + 1.7 + random() * 2;
      const q = pickAntic(n, ducks.map((d) => d.x), random, (i) => busy(i, s), seconds);
      // Every antic has room to play out before the line.
      if (q && s + ANTICS[q.kind].len < seconds * 0.97) done.push({ ...q, t0: s, from: s / seconds, to: (s + ANTICS[q.kind].len) / seconds });
    }
    ducks.forEach((d, i) => {
      const p = ((j - 0.5) / steps) * d.K;
      const spell = Math.floor(((j - 0.5) / steps) * d.spells);
      if (spell > d.spell) {
        d.spell = spell;
        d.mood = d.mood * o.drift + o.mood * Math.sqrt(1 - o.drift * o.drift) * bell(random);
      }
      let v = Math.max(0.12, 1 + d.form + d.mood) * (1 - 0.7 * Math.cos(TAU * p));
      for (const q of done) {
        const since = s - q.t0;
        if (since > ANTICS[q.kind].len) continue;
        if (q.a === i) v *= pace(ANTICS[q.kind].a, since);
        else if (q.b === i || (q.kind === 'scare' && (q.a + n - 1) % n === i)) v *= pace(ANTICS[q.kind].b, since);
      }
      d.x += v / steps;
      at[i].push(d.x);
    });
  }
  return { at, antics: done.map(({ kind, a, b, from, to }) => ({ kind, a, b, from, to })) };
}

/** Who does what now: two ducks in neighbouring lanes and close together, or one on its own. */
function pickAntic(n: number, x: number[], random: Random, busy: (i: number) => boolean, seconds: number): Omit<Antic, 'from' | 'to'> | null {
  const near = 0.7 / seconds; // about two thirds of a second's swim apart
  const pairs: [number, number][] = [];
  // Two lanes: one pair, not two; `b` is the duck in the lane below, or above when they swap roles.
  for (let i = 0; i < (n === 2 ? 1 : n); i++) {
    const j = (i + 1) % n;
    if (Math.abs(x[i] - x[j]) < near && !busy(i) && !busy(j)) pairs.push(random() < 0.5 ? [i, j] : [j, i]);
  }
  if (pairs.length && random() < 0.75) {
    let [a, b] = pairs[pickIndex(pairs.length, random)];
    const kind = (['barge', 'tow', 'scare', 'bread'] as const)[pickIndex(4, random)];
    // The one behind bites the tail; a scare reaches both sides, `b` is always the lane below.
    if (kind === 'tow' && x[a] > x[b]) [a, b] = [b, a];
    if (kind === 'scare') {
      b = (a + 1) % n;
      if (busy(b) || busy((a + n - 1) % n)) return null;
    }
    return { kind, a, b };
  }
  const a = pickIndex(n, random);
  return busy(a) ? null : { kind: random() < 0.5 ? 'whirl' : 'nap', a, b: -1 };
}

/**
 * The race that `w` wins. It isn't bent towards the winner: whole races are run by honest rules until
 * one ends the way the drama wants (by a beak, a length or a mile, whoever wins it), then the lanes
 * are turned so that its winner is `w`. So the show tells a spectator exactly what a real race would,
 * and no more: a big lead mostly holds and sometimes doesn't (on Max about 6 times in 10). (Until 2026-12-26 the winner surged late
 * and one rival faded, every time; a clear leader at 60 % won 1 race in 100.) On Max the ducks get in
 * each other's way (`antics`), inside the same honest race.
 */
export function racePlan(n: number, w: number, drama: Drama, random: Random, overtaking: Overtaking = 'some', seconds = 8, reduced = false): RacePlan {
  const antics = drama === 'max' && !reduced && n > 1;
  const x = random();
  const [beak, length] = FINISH[drama];
  const [lo, hi] = MARGIN[x < beak ? 0 : x < beak + length ? 1 : 2];
  let best: RacePlan | null = null;
  let off = Infinity;
  for (let tries = 0; tries < 240 && off > 0; tries++) {
    const run = runRace(n, random, overtaking, seconds, antics);
    const order = run.at.map((a, i) => [a[a.length - 1], i]).sort((a, b) => b[0] - a[0]);
    const top = order[0][0];
    const turn = (w - order[0][1] + n) % n;
    const lane = (i: number) => (i < 0 ? -1 : (i + turn) % n);
    const moved = run.antics.map((q) => ({ ...q, a: lane(q.a), b: lane(q.b) }));
    // Turned, two ducks that met must still lie side by side, not in the first and the last lane.
    if (n > 2 && moved.some((q) => q.b >= 0 && Math.abs(q.a - q.b) > 1)) continue;
    if (n > 2 && moved.some((q) => q.kind === 'scare' && q.a === 0)) continue;
    const margin = n > 1 ? 1 - order[1][0] / top : lo;
    const miss = margin < lo ? lo - margin : margin > hi ? margin - hi : 0;
    if (miss >= off) continue;
    off = miss;
    const curves: Curve[] = new Array(n);
    run.at.forEach((a, i) => (curves[lane(i)] = { at: a.map((v) => v / top), fin: a[a.length - 1] / top }));
    curves[w].fin = 1;
    best = { curves, runnerUp: n > 1 ? lane(order[1][1]) : -1, antics: moved };
  }
  // Practically never: every one of the 240 races had its antics across the edge. Run one without.
  return best ?? racePlan(n, w, 'normal', random, overtaking, seconds);
}

/** A duck's place at t in [0, 1]; never backwards. */
export function raceAt(c: Curve, t: number): number {
  if (t >= 1) return c.fin;
  const x = Math.max(0, t) * (c.at.length - 1);
  const k = Math.floor(x);
  return c.at[k] + (c.at[k + 1] - c.at[k]) * (x - k);
}

// ---------------------------------------------------------------- the jackpot

/**
 * The rows the shared reel (Folio's <ewo-slot-reel rows="3">) runs through: the row above the one on
 * show, the strip from the one on show to the winner (`strip`, from Folio's reelStrip), and the row
 * under the winner, any other name (a fixed neighbour there would tell a near miss that stays from one
 * that clicks over). It spins from row 1 to row length - 2.
 */
export function jackpotRows(n: number, strip: number[], random: Random): number[] {
  const first = strip[0];
  const last = strip[strip.length - 1];
  return [(first + n - 1) % n, ...strip, n > 1 ? (last + 1 + pickIndex(n - 1, random)) % n : last];
}

// ---------------------------------------------------------------- everyone once

export type Name = { n: string; c: number; out: boolean };

/**
 * "Everyone once": the winner sits out; once everyone has, all come back in. Returns the new list
 * and whether it started over.
 */
export function sitOut(names: Name[], winner: { n: string; c: number }): { names: Name[]; fresh: boolean } {
  const next = names.map((x) => (x.n === winner.n && x.c === winner.c ? { ...x, out: true } : { ...x }));
  if (next.length && next.every((x) => x.out)) return { names: next.map((x) => ({ ...x, out: false })), fresh: true };
  return { names: next, fresh: false };
}

/** A name as it's kept: trimmed, 24 characters at most, an emoji never cut in half. */
export const shortName = (s: string) => [...s.trim()].slice(0, 24).join('').trim();

/** A name that's in already gets the next free number: "Anna", then "Anna 2" (24 characters with it). */
export function numbered(name: string, taken: string[]): string {
  const has = new Set(taken.map((x) => x.toLowerCase()));
  let next = name;
  for (let k = 2; has.has(next.toLowerCase()); k++) next = `${[...name].slice(0, 23 - String(k).length).join('').trim()} ${k}`;
  return next;
}

/** Names typed or pasted: split on commas, semicolons and line breaks, trimmed, 24 characters at most. */
export function parseNames(text: string): string[] {
  return text
    .split(/[,;\n]+/)
    .map((s) => shortName(s))
    .filter(Boolean);
}
