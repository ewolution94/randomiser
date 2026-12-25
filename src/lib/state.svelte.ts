// What Randomiser keeps, all of it on this device (the user, 2026-10-21: "one device"): the names,
// who sits out, the mode, the drama, how each machine runs (tune.ts), Everyone once, the ticket
// number and the last draws. Kept under `randomiser:state`; a broken or missing entry starts empty.

import { shortName, type Drama, type Name } from './staging';
import { cleanTune, type Tune } from './tune';

export type Mode = 'wheel' | 'slots' | 'race';
export type Draw = { n: string; c: number; mode: Mode; t: number };
export type Person = { n: string; c: number; bg: string; ink: string };

export const MODES: Mode[] = ['wheel', 'slots', 'race'];
export const DRAMAS: Drama[] = ['chill', 'normal', 'max'];
/** The wheel holds 30 names at most; past that the slices get too thin to read. */
export const MAX_NAMES = 30;

/**
 * The fair's paints, ground and ink: tent red, cream, navy, mustard, mint, pink, orange, sky. Each
 * ink keeps 4.5:1 on its ground; a name keeps its colour (`c`) when others come and go.
 */
export const PAINTS: [string, string][] = [
  ['#d7263d', '#fff6e0'],
  ['#fbefd5', '#1d2a5c'],
  ['#1d2a5c', '#fff6e0'],
  ['#f2b134', '#1d2a5c'],
  ['#3fb8a6', '#10213f'],
  ['#f28cb1', '#1d2a5c'],
  ['#f07a2b', '#1d2a5c'],
  ['#8fd0f5', '#1d2a5c'],
];

type Saved = { names: Name[]; mode: Mode; drama: Drama; tune: Tune; once: boolean; ticket: number; history: Draw[] };

const KEY = 'randomiser:state';

/** The names that make sense, each once (the lists are keyed by name). */
function cleanNames(raw: unknown[]): Name[] {
  const seen = new Set<string>();
  const names: Name[] = [];
  for (const x of raw as (Partial<Name> | null)[]) {
    const n = typeof x?.n === 'string' ? shortName(x.n) : '';
    if (!n || seen.has(n.toLowerCase()) || names.length >= MAX_NAMES) continue;
    seen.add(n.toLowerCase());
    names.push({ n, c: Number.isInteger(x!.c) ? x!.c! : 0, out: Boolean(x!.out) });
  }
  return names;
}

/** The last draws that make sense, each time once (the list is keyed by it). */
function cleanHistory(raw: unknown): Draw[] {
  const seen = new Set<number>();
  return (Array.isArray(raw) ? (raw as (Partial<Draw> | null)[]) : [])
    .filter((d): d is Draw => {
      if (typeof d?.n !== 'string' || !MODES.includes(d.mode as Mode) || !Number.isFinite(new Date(d.t as number).getTime()) || typeof d.t !== 'number' || seen.has(d.t)) return false;
      seen.add(d.t);
      return true;
    })
    .slice(0, 12)
    .map((d) => ({ n: d.n, c: Number.isInteger(d.c) ? d.c : 0, mode: d.mode, t: d.t }));
}

function load(): Saved {
  const empty: Saved = { names: [], mode: 'wheel', drama: 'normal', tune: cleanTune(null), once: false, ticket: 1, history: [] };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!raw || !Array.isArray(raw.names)) return empty;
    return {
      names: cleanNames(raw.names),
      mode: (['wheel', 'slots', 'race'] as Mode[]).includes(raw.mode) ? raw.mode : 'wheel',
      drama: (['chill', 'normal', 'max'] as Drama[]).includes(raw.drama) ? raw.drama : 'normal',
      tune: cleanTune(raw.tune),
      once: Boolean(raw.once),
      ticket: Number.isInteger(raw.ticket) && raw.ticket > 0 ? raw.ticket : 1,
      history: cleanHistory(raw.history),
    };
  } catch {
    return empty;
  }
}

export const app = $state<Saved>(load());

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(app)));
  } catch {
    // not kept, still shown
  }
}

/** Another tab saved: this one goes on with the same names and draws, but never changes machines in a draw. */
export function follow(e: StorageEvent, drawing: boolean) {
  if (e.key !== KEY || !e.newValue) return;
  const { mode, ...rest } = load();
  Object.assign(app, rest);
  if (!drawing) app.mode = mode;
}

export const paint = (c: number) => PAINTS[((c % PAINTS.length) + PAINTS.length) % PAINTS.length];

/** The names in the draw today, with their paints. */
export function pool(): Person[] {
  return app.names.filter((x) => !x.out).map((x) => ({ n: x.n, c: x.c, bg: paint(x.c)[0], ink: paint(x.c)[1] }));
}

/** The next name's paint: the one after the last name's, so neighbours differ. */
export function nextPaint() {
  const last = app.names.at(-1);
  return last ? (last.c + 1) % PAINTS.length : 0;
}

/** A stable key for a list of people: a machine rebuilds only when it changes. */
export const poolKey = (p: Person[]) => p.map((x) => `${x.n}\u0000${x.c}`).join('\u0001');
