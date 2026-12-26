import { test } from 'node:test';
import assert from 'node:assert/strict';
// Node runs the TypeScript directly (type stripping, Node 24).
import { contactAngle, fairIndex, jackpotRows, numbered, parseNames, pickIndex, pickTrick, raceAt, racePlan, sitOut, sliceAt, strain, wheelSpin } from '../src/lib/staging.ts';
import { wheelTurns } from '../src/lib/tune.ts';
import { reelStrip } from '../vendor/ewo/elements/reel-strip.js';

/** A seeded random source, so every run checks the same draws. */
function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const DRAMAS = ['chill', 'normal', 'max'];

test('the draw reaches every name and nothing else', () => {
  const random = seeded(3);
  const seen = new Set();
  for (let i = 0; i < 4000; i++) {
    const w = pickIndex(9, random);
    assert.ok(w >= 0 && w < 9);
    seen.add(w);
  }
  assert.equal(seen.size, 9);
  assert.equal(pickIndex(0, random), -1);
  assert.equal(pickIndex(1, () => 0.999), 0);
});

/** Seeded 32-bit words (xorshift32), so the statistics below are the same on every run. */
function words(seed = 2463534242) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  };
}

test('the draw is exactly uniform: every name gets the same number of words, the rest are drawn again', () => {
  for (let n = 1; n <= 30; n++) {
    const limit = Math.floor(2 ** 32 / n) * n;
    assert.equal(limit % n, 0, 'every index owns limit / n words');
    assert.ok(2 ** 32 - limit < n, 'fewer than n words are ever redrawn');
    // The last word kept and the first one redrawn.
    const seq = (...ws) => () => ws.shift();
    assert.equal(fairIndex(n, seq(limit - 1)), (limit - 1) % n);
    if (limit < 2 ** 32) assert.equal(fairIndex(n, seq(limit, 2 ** 32 - 1, 5)), 5 % n, 'a word at or past the limit is drawn again');
  }
  assert.equal(fairIndex(0, () => 0), -1);
  assert.equal(fairIndex(1, () => 123456), 0);
});

test('the draw spreads evenly over the names (chi-square on seeded words)', () => {
  for (const n of [2, 3, 7, 30]) {
    const word = words(n * 7919);
    const draws = 60_000 * n;
    const count = new Array(n).fill(0);
    for (let i = 0; i < draws; i++) count[fairIndex(n, word)]++;
    const e = draws / n;
    const chi = count.reduce((sum, c) => sum + (c - e) ** 2 / e, 0);
    // Far above the 99.99th percentile of chi-square with n - 1 degrees of freedom only if it's skewed.
    const bound = n - 1 + 8 * Math.sqrt(2 * (n - 1)) + 10;
    assert.ok(chi < bound, `n ${n}: chi ${chi.toFixed(1)} over ${bound.toFixed(1)}`);
  }
});

test('the wheel always comes to rest in the winner’s slice', () => {
  const random = seeded(11);
  for (const n of [2, 3, 8, 13, 30]) {
    for (const trick of ['none', 'over', 'back']) {
      for (const dir of [1, -1]) {
        for (let trial = 0; trial < 40; trial++) {
          const w = pickIndex(n, random);
          const theta = (random() - 0.5) * 40;
          const spin = wheelSpin({ theta, n, w, dir, power: 1 + random() * 2, trick, random });
          assert.equal(sliceAt(spin.end, n), w, `n ${n}, ${trick}, dir ${dir}`);
          // It turns the way it was flicked, at least three times round.
          assert.ok(dir * (spin.end - theta) >= 3 * Math.PI * 2, 'too few turns');
        }
      }
    }
  }
});

test('a near miss stops against a nail, then goes over it or rolls back, and both stops look alike', () => {
  const random = seeded(5);
  for (const n of [2, 5, 8, 20]) {
    const seg = (Math.PI * 2) / n;
    // How far the nail ahead is from the pointer when the wheel first stops.
    const ahead = (spin, dir) => {
      const into = (((dir * spin.pre) % seg) + seg) % seg;
      return Math.min(into, seg - into);
    };
    for (const dir of [1, -1]) {
      const w = pickIndex(n, random);
      const over = wheelSpin({ theta: 0, n, w, dir, trick: 'over', random });
      const back = wheelSpin({ theta: 0, n, w, dir, trick: 'back', random });
      assert.equal(sliceAt(over.pre, n), over.decoy, 'over: it stops on the neighbour first');
      assert.equal(sliceAt(back.pre, n), w, 'back: it stops on the winner');
      assert.notEqual(over.decoy, w);
      assert.notEqual(back.decoy, w);
      assert.ok(Math.abs(ahead(over, dir) - ahead(back, dir)) < 1e-9, 'the same distance from the nail');
      assert.ok(Math.abs(ahead(over, dir) - 0.45 * contactAngle(n)) < 1e-9);
      assert.ok(dir * (over.end - over.pre) > 0 && dir * (over.end - over.pre) < seg, 'over goes on');
      assert.ok(dir * (back.end - back.pre) < 0 && dir * (back.end - back.pre) > -seg, 'back goes back');
    }
  }
  const calm = wheelSpin({ theta: 0, n: 8, w: 3, random });
  assert.equal(calm.pre, calm.end);
  assert.equal(calm.decoy, -1);
});

test('a machine that strains gives nothing away: over and back are even, and only on Max', () => {
  const random = seeded(61);
  const count = { none: 0, over: 0, back: 0 };
  for (let i = 0; i < 20_000; i++) count[pickTrick('max', 8, random)]++;
  assert.ok(Math.abs(count.over / (count.over + count.back) - 0.5) < 0.02, JSON.stringify(count));
  assert.ok(count.none > 3000 && count.none < 5000, JSON.stringify(count));
  for (const drama of ['chill', 'normal']) assert.equal(pickTrick(drama, 8, random), 'none');
  assert.equal(pickTrick('max', 8, random, true), 'none', 'none under reduced motion');
  assert.equal(pickTrick('max', 1, random), 'none');
  for (let i = 0; i < 100; i++) assert.ok(strain(random) >= 800 && strain(random) <= 1900);
});

test('the race’s winner always crosses first, and paddles only forwards', () => {
  const random = seeded(23);
  for (const n of [2, 4, 8, 16]) {
    for (const drama of DRAMAS) {
      for (let trial = 0; trial < 20; trial++) {
        const w = pickIndex(n, random);
        const { curves, runnerUp } = racePlan(n, w, drama, random);
        assert.equal(raceAt(curves[w], 1), 1);
        assert.notEqual(runnerUp, w);
        for (let i = 0; i < n; i++) {
          if (i !== w) assert.ok(raceAt(curves[i], 1) < 1, 'someone else reached the line');
          let before = 0;
          for (let t = 0; t <= 1; t += 0.01) {
            const p = raceAt(curves[i], t);
            assert.ok(p >= before - 1e-9, 'paddled backwards');
            before = p;
          }
        }
      }
    }
  }
});

test('the wheel spins for its length, and makes more turns the wilder it is set', () => {
  const random = seeded(17);
  for (const seconds of [2, 5, 12, 20]) {
    const calm = wheelSpin({ theta: 0, n: 8, w: 4, seconds, turns: wheelTurns(seconds, 'gentle'), random });
    const wild = wheelSpin({ theta: 0, n: 8, w: 4, seconds, turns: wheelTurns(seconds, 'wild'), random });
    assert.equal(calm.duration, seconds * 1000);
    assert.equal(sliceAt(calm.end, 8), 4);
    assert.equal(sliceAt(wild.end, 8), 4);
    assert.ok(wild.end > calm.end, `${seconds} s: wild turns further`);
    assert.ok(calm.end >= 2 * Math.PI * 2, 'at least twice round');
  }
  assert.equal(wheelSpin({ theta: 0, n: 8, w: 1, seconds: 10, random, reduced: true }).duration, 4000, 'reduced motion runs it quicker');
});

test('the race keeps its promises at every overtaking and length', () => {
  const random = seeded(29);
  for (const overtaking of ['few', 'some', 'many']) {
    for (const seconds of [4, 8, 30]) {
      for (let trial = 0; trial < 12; trial++) {
        const n = 2 + pickIndex(12, random);
        const w = pickIndex(n, random);
        const { curves } = racePlan(n, w, DRAMAS[trial % 3], random, overtaking, seconds);
        assert.equal(raceAt(curves[w], 1), 1);
        for (let i = 0; i < n; i++) {
          if (i !== w) assert.ok(raceAt(curves[i], 1) < 1, 'someone else reached the line');
          let before = 0;
          for (let t = 0; t <= 1; t += 0.01) {
            const p = raceAt(curves[i], t);
            assert.ok(p >= before - 1e-9, 'paddled backwards');
            before = p;
          }
        }
      }
    }
  }
});

/** Who leads at t, by how much, among a plan's ducks. */
function lead(curves, t) {
  const at = curves.map((c, i) => [raceAt(c, t), i]).sort((a, b) => b[0] - a[0]);
  return { who: at[0][1], by: at[0][0] - at[1][0] };
}

test('more overtaking means more lead changes', () => {
  const changes = (overtaking) => {
    const random = seeded(53);
    let total = 0;
    for (let race = 0; race < 300; race++) {
      const { curves } = racePlan(8, race % 8, 'normal', random, overtaking, 8);
      let leader = -1;
      // A clear lead, not the back and forth of two ducks' strokes.
      for (let t = 0.05; t <= 1; t += 0.02) {
        const l = lead(curves, t);
        if (l.by < 0.012 || l.who === leader) continue;
        if (leader >= 0) total++;
        leader = l.who;
      }
    }
    return total / 300;
  };
  const few = changes('few');
  const some = changes('some');
  const many = changes('many');
  assert.ok(few < some && some < many, `few ${few}, some ${some}, many ${many}`);
});

test('the race gives nothing away: whoever leads might win, and might not, all the way', () => {
  // The meeting's complaint (2026-12-26): a clear leader at 60 % won 1 race in 100 on Max.
  const random = seeded(71);
  for (const drama of DRAMAS) {
    for (const overtaking of ['few', 'some', 'many']) {
      const races = 500;
      let half = 0;
      let late = 0;
      let clear = 0;
      let held = 0;
      for (let race = 0; race < races; race++) {
        const w = race % 8;
        const { curves } = racePlan(8, w, drama, random, overtaking, 8);
        if (lead(curves, 0.5).who === w) half++;
        if (lead(curves, 0.9).who === w) late++;
        const l = lead(curves, 0.6);
        if (l.by > 0.08) {
          clear++;
          if (l.who === w) held++;
        }
      }
      const what = `${drama}, ${overtaking}: half ${half}, late ${late} of ${races}, clear leads held ${held} of ${clear}`;
      assert.ok(half / races > 0.3 && half / races < 0.9, what);
      assert.ok(late / races > half / races && late / races < 0.98, what);
      assert.ok(held / clear > 0.4, what);
      if (drama === 'max' && overtaking !== 'few') assert.ok(held / clear < 0.8, what);
    }
  }
});

test('a finish by a beak gets likelier with the drama, and no drama always ends the same way', () => {
  const beaks = (drama) => {
    const random = seeded(31);
    let k = 0;
    for (let i = 0; i < 300; i++) {
      const { curves, runnerUp } = racePlan(8, i % 8, drama, random);
      if (1 - curves[runnerUp].fin <= 0.025) k++;
    }
    return k / 300;
  };
  const [chill, normal, max] = DRAMAS.map(beaks);
  assert.ok(chill < normal && normal < max, `${chill} ${normal} ${max}`);
  assert.ok(chill > 0 && max < 0.75, `${chill} ${normal} ${max}`);
});

test('the antics: only on Max, between ducks side by side, over before the line', () => {
  const random = seeded(83);
  const seen = new Set();
  for (const n of [2, 3, 8, 30]) {
    for (const seconds of [4, 8, 30]) {
      for (let race = 0; race < 40; race++) {
        const { antics } = racePlan(n, race % n, 'max', random, 'some', seconds);
        for (const q of antics) {
          seen.add(q.kind);
          assert.ok(q.from > 0 && q.from < q.to && q.to < 1);
          assert.ok(q.a >= 0 && q.a < n);
          if (q.kind === 'whirl' || q.kind === 'nap') assert.equal(q.b, -1);
          else assert.equal(Math.abs(q.a - q.b), 1, `${q.kind} between lanes ${q.a} and ${q.b} of ${n}`);
        }
      }
    }
  }
  assert.deepEqual([...seen].sort(), ['barge', 'bread', 'nap', 'scare', 'tow', 'whirl']);
  assert.equal(racePlan(8, 0, 'normal', random).antics.length, 0);
  assert.equal(racePlan(8, 0, 'max', random, 'some', 8, true).antics.length, 0, 'none under reduced motion');
});

test('the jackpot’s rows start under the row on show and end on the winner', () => {
  const random = seeded(41);
  for (const n of [2, 3, 8]) {
    for (let trial = 0; trial < 30; trial++) {
      const current = pickIndex(n, random);
      const w = pickIndex(n, random);
      const strip = reelStrip(n, w, 18, current, random);
      const rows = jackpotRows(n, strip, random);
      assert.equal(rows[1], current, 'the spin starts on the row on show');
      assert.equal(rows[rows.length - 2], w, 'it lands on the winner');
      assert.equal(rows[0], (current + n - 1) % n);
      assert.ok(rows.at(-1) !== w && rows.at(-1) >= 0 && rows.at(-1) < n, 'under it, any other name');
    }
  }
});

test('everyone once: winners sit out until all have had a turn, then all come back', () => {
  let names = ['Anna', 'Ben', 'Chris'].map((n, c) => ({ n, c, out: false }));
  let r = sitOut(names, { n: 'Ben', c: 1 });
  assert.deepEqual(r.names.map((x) => x.out), [false, true, false]);
  assert.equal(r.fresh, false);
  r = sitOut(r.names, { n: 'Anna', c: 0 });
  r = sitOut(r.names, { n: 'Chris', c: 2 });
  assert.equal(r.fresh, true);
  assert.ok(r.names.every((x) => !x.out));
  // The input isn't changed.
  assert.ok(names.every((x) => !x.out));
});

test('names split on commas, semicolons and lines, trimmed and kept short', () => {
  assert.deepEqual(parseNames(' Anna, Ben;Chris\nDilara ,, '), ['Anna', 'Ben', 'Chris', 'Dilara']);
  assert.equal(parseNames('A very long name that goes on and on')[0].length, 24);
});

test('a name that is in already gets the next free number', () => {
  assert.equal(numbered('Anna', ['Ben']), 'Anna');
  assert.equal(numbered('anna', ['Anna', 'ANNA 2']), 'anna 3');
  assert.equal(numbered('Abcdefghijklmnopqrstuvwx', ['Abcdefghijklmnopqrstuvwx']), 'Abcdefghijklmnopqrstuv 2');
});
