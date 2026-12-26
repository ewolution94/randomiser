// German and English: Dashboard's default, else the browser's, until a language is picked in
// Settings (src/lib/defaults.ts). The choice is kept under `ewo:lang` (the family's key; Default
// removes it); public/boot.js applies it before first paint. From Skibbo's i18n.svelte.ts.

import { readConfig } from '../../vendor/ewo/elements/config-client.js';
import { languageFor } from './defaults';

export type Lang = 'de' | 'en';
export type LangChoice = Lang | 'system';

const KEY = 'ewo:lang';

function storedChoice(): LangChoice {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === 'de' || stored === 'en') return stored;
  } catch {
    // storage blocked: follow the browser
  }
  return 'system';
}

export function systemLang(): Lang {
  return (navigator.language ?? '').toLowerCase().startsWith('de') ? 'de' : 'en';
}

/** The language a choice shows: this device's own, else Dashboard's default, else the browser's. */
export const langFor = (choice: LangChoice): Lang => languageFor(choice, readConfig().lang, systemLang());

const choice = storedChoice();
export const i18n = $state({ choice, lang: langFor(choice) });

/** Applies a choice; Settings wraps it in Folio's themeShift when the language on screen changes. */
export function setLanguage(next: LangChoice) {
  i18n.choice = next;
  try {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // not kept, still applied
  }
  i18n.lang = langFor(next);
  document.documentElement.lang = i18n.lang;
}

addEventListener('languagechange', () => {
  if (i18n.choice === 'system') {
    i18n.lang = langFor('system');
    document.documentElement.lang = i18n.lang;
  }
});

const STRINGS = {
  de: {
    mode: 'Modus',
    wheel: 'Glücksrad',
    slots: 'Jackpot',
    race: 'Entenrennen',
    drama: 'Drama',
    chill: 'Gemütlich',
    normal: 'Normal',
    max: 'Maximal',
    go_wheel: 'Dreh!',
    go_slots: 'Zieh!',
    go_race: 'Quak!',
    aria_wheel: 'Glücksrad drehen',
    aria_slots: 'Hebel ziehen',
    aria_race: 'Rennen starten',
    ticket: 'Los Nº {n}',
    addFirst: 'Namen eintragen',
    inDraw: '{n} im Topf',
    keysSpin: 'dreht',
    keysMode: 'wählen den Modus',
    needTwo: 'Mindestens zwei Namen eintragen.',
    drawer: 'Im Topf',
    tally: '{a} von {b}',
    addLabel: 'Namen hinzufügen',
    addPlaceholder: 'Namen, mit Komma getrennt',
    add: 'Hinzufügen',
    tapOut: 'Antippen: heute nicht dabei.',
    outToday: 'heute nicht',
    putBack: 'Wieder dabei',
    leaveOut: 'Heute nicht dabei',
    remove: '{name} entfernen',
    emptyNames: 'Noch keine Namen. Trag die Runde ein, dann geht’s los.',
    full: '30 Namen, mehr passen nicht aufs Rad.',
    twice: 'Den Namen gab es schon: jetzt auch {name}.',
    twiceMany: '{n} Namen gab es schon: Sie sind mit Nummer dabei.',
    allIn: 'Diese Namen sind alle schon drin.',
    once: 'Jeder einmal',
    onceHint: 'Wer gezogen wurde, setzt aus, bis alle dran waren.',
    last: 'Letzte Ziehungen',
    none: 'Noch nichts gezogen.',
    close: 'Schließen',
    allBack: 'Alle waren dran. Alle wieder im Topf!',
    winner: 'Gewonnen',
    prize: 'Haupt\u00adgewinn',
    again: 'Neues Los',
    next: 'Nächste Runde',
    done: 'Fertig',
    lastOne: 'Als Letztes übrig.',
    q_wheel_1: 'Das Rad hat gesprochen.',
    q_wheel_2: 'Kein Umtausch.',
    q_wheel_3: 'Rundherum, und dann du.',
    q_wheel_near: '{name} war ganz knapp dran.',
    q_slots: 'Jackpot. Herzlichen Glückwunsch, irgendwie.',
    q_slots_near: '{name} ist entwischt.',
    q_race_beak: '{name} war einen Schnabel dahinter.',
    q_race_post: 'Zuerst im Ziel.',
    q_race_mile: 'Die schnellste Ente im Teich.',
    pull: 'Zieh den Hebel',
    spinning: 'Dreht …',
    jackpot: 'Jackpot!',
    near: '{name} …?',
    r_start: 'Enten an den Start',
    r_marks: 'Auf die Plätze …',
    r_quack: 'Quak!',
    r_off: 'Und los!',
    r_lead_1: '{a} geht in Führung!',
    r_lead_2: '{a} überholt {b}!',
    r_lead_3: '{a} paddelt an {b} vorbei!',
    r_lead_4: '{a} liegt vorn!',
    r_mid_1: '{z} macht Pause für einen Snack.',
    r_mid_2: '{z} steckt im Strudel.',
    r_mid_3: '{z} winkt ins Publikum.',
    r_mid_4: '{z} hat die Richtung vergessen.',
    r_barge: '{a} rempelt {b} an!',
    r_tow: '{a} hängt sich an den Bürzel von {b}!',
    r_scare: '{a} quakt los, alle erschrecken!',
    r_bread: 'Brot! {a} und {b} zanken sich!',
    r_whirl: '{a} dreht sich im Strudel!',
    r_nap: '{a} ist eingeschlafen!',
    b_barge_a: 'Platz da!',
    b_barge_b: 'Uff!',
    b_tow_a: 'Hab dich!',
    b_tow_b: 'Hey!',
    b_scare_a: 'QUAK!!',
    b_scare_b: '!!!',
    b_bread_a: 'Meins!',
    b_bread_b: 'Nein, meins!',
    b_whirl_a: 'Huiii!',
    b_nap_a: 'Zzz …',
    r_late_1: '{a} oder {b}!',
    r_late_2: 'Kopf an Kopf: {a} und {b}!',
    r_late_3: '{b} holt auf {a} auf!',
    r_win_beak: '{name} gewinnt um Schnabelbreite!',
    r_win: '{name} gewinnt!',
    r_win_mile: '{name} gewinnt mit Riesenvorsprung!',
    settings: 'Einstellungen',
    general: 'Allgemein',
    language: 'Sprache',
    langSystem: 'Standard',
    sounds: 'Klänge',
    soundsHint: 'Ticks, Tusch und Hupe',
    horn: 'Hupe',
    soundOff: 'Die Klänge sind aus (Einstellungen).',
    wheelLabel: 'Glücksrad mit {n} Namen',
    drawn: 'Gezogen: {name}',
    machines: 'Maschinen',
    machinesHint: 'Drama entscheidet über die Tricks. Hier stellst du ein, wie lange und wie wild es läuft.',
    length: 'Dauer',
    lengthHint_wheel: 'Wie lange es sich dreht. Bei Maximal kommen oft 2 bis 3 s Zittern dazu.',
    lengthHint_slots: 'Wie lange die Walze läuft. Bei Maximal kommen oft 1 bis 2 s Zittern dazu.',
    lengthHint_race: 'Vom Start bis ins Ziel. Bei Normal und Maximal kommt der Countdown dazu, bei Maximal kommen sich die Enten in die Quere.',
    pace: 'Tempo',
    gentle: 'Gemächlich',
    brisk: 'Flott',
    wild: 'Wild',
    paceHint_wheel: 'Etwa {n} Umdrehungen.',
    paceHint_slots: 'Etwa {n} Namen rollen vorbei.',
    turn: 'Richtung',
    cw: 'Rechtsrum',
    ccw: 'Linksrum',
    either: 'Zufall',
    turnHint: 'Von Hand angeschubst dreht es, wohin du schubst.',
    overtaking: 'Überholen',
    few: 'Selten',
    some: 'Manchmal',
    many: 'Ständig',
    overtakingHint_few: 'Wer früh führt, bleibt meistens vorn.',
    overtakingHint_some: 'Ein paar Führungswechsel unterwegs.',
    overtakingHint_many: 'Die Führung kann bis ins Ziel wechseln.',
    reset: 'Zurücksetzen',
    seconds: '{n} s',
    tuneLabel: '{machine}: {s}. In den Einstellungen ändern',
  },
  en: {
    mode: 'Mode',
    wheel: 'Wheel',
    slots: 'Jackpot',
    race: 'Duck race',
    drama: 'Drama',
    chill: 'Chill',
    normal: 'Normal',
    max: 'Max',
    go_wheel: 'Spin!',
    go_slots: 'Pull!',
    go_race: 'Quack!',
    aria_wheel: 'Spin the wheel',
    aria_slots: 'Pull the lever',
    aria_race: 'Start the race',
    ticket: 'Ticket Nº {n}',
    addFirst: 'Add names',
    inDraw: '{n} in the draw',
    keysSpin: 'spins',
    keysMode: 'pick the mode',
    needTwo: 'Add at least two names to draw from.',
    drawer: 'In the draw',
    tally: '{a} of {b}',
    addLabel: 'Add names',
    addPlaceholder: 'Names, comma-separated',
    add: 'Add',
    tapOut: 'Tap a name to leave it out today.',
    outToday: 'out today',
    putBack: 'Put back in',
    leaveOut: 'Leave out today',
    remove: 'Remove {name}',
    emptyNames: 'No names yet. Add the meeting, then off you go.',
    full: 'That’s 30 names, the most the wheel holds.',
    twice: 'That name was in already: now {name} is too.',
    twiceMany: '{n} names were in already: they’re added with a number.',
    allIn: 'These names are all in already.',
    once: 'Everyone once',
    onceHint: 'Winners sit out until all have had a turn.',
    last: 'Last draws',
    none: 'Nothing drawn yet.',
    close: 'Close',
    allBack: 'Everyone has had a turn. All back in!',
    winner: 'Winner',
    prize: 'First prize',
    again: 'New ticket',
    next: 'Next one',
    done: 'Done',
    lastOne: 'Last one standing.',
    q_wheel_1: 'The wheel has spoken.',
    q_wheel_2: 'No take-backs.',
    q_wheel_3: 'Round and round, and it stopped on you.',
    q_wheel_near: '{name} was this close.',
    q_slots: 'Jackpot. Congratulations, sort of.',
    q_slots_near: '{name} got away.',
    q_race_beak: '{name} was a beak behind.',
    q_race_post: 'First past the post.',
    q_race_mile: 'Fastest duck in the pond.',
    pull: 'Pull the lever',
    spinning: 'Spinning…',
    jackpot: 'Jackpot!',
    near: '{name}…?',
    r_start: 'Ducks to the start',
    r_marks: 'On your marks…',
    r_quack: 'Quack!',
    r_off: 'And they’re off!',
    r_lead_1: '{a} takes the lead!',
    r_lead_2: '{a} overtakes {b}!',
    r_lead_3: '{a} paddles past {b}!',
    r_lead_4: '{a} is out in front!',
    r_mid_1: '{z} stopped for a snack.',
    r_mid_2: '{z} is caught in an eddy.',
    r_mid_3: '{z} waves at the crowd.',
    r_mid_4: '{z} forgot which way to swim.',
    r_barge: '{a} barges into {b}!',
    r_tow: '{a} grabs {b} by the tail!',
    r_scare: '{a} quacks and everyone jumps!',
    r_bread: 'Bread! {a} and {b} are squabbling!',
    r_whirl: '{a} is spinning in a whirlpool!',
    r_nap: '{a} has nodded off!',
    b_barge_a: 'Move it!',
    b_barge_b: 'Oof!',
    b_tow_a: 'Gotcha!',
    b_tow_b: 'Hey!',
    b_scare_a: 'QUACK!!',
    b_scare_b: '!!!',
    b_bread_a: 'Mine!',
    b_bread_b: 'No, mine!',
    b_whirl_a: 'Wheee!',
    b_nap_a: 'Zzz…',
    r_late_1: 'It’s {a} or {b}!',
    r_late_2: 'Neck and neck: {a} and {b}!',
    r_late_3: '{b} is closing in on {a}!',
    r_win_beak: '{name} wins by a beak!',
    r_win: '{name} wins!',
    r_win_mile: '{name} wins by a mile!',
    settings: 'Settings',
    general: 'General',
    language: 'Language',
    langSystem: 'Default',
    sounds: 'Sounds',
    soundsHint: 'The ticks, the Tusch, the horn',
    horn: 'Clown horn',
    soundOff: 'Sounds are off (Settings).',
    wheelLabel: 'Wheel with {n} names',
    drawn: 'Drawn: {name}',
    machines: 'Machines',
    machinesHint: 'Drama decides the tricks. These decide how long and how wild each machine runs.',
    length: 'Length',
    lengthHint_wheel: 'How long it spins. On Max a near miss often adds 2 to 3 s.',
    lengthHint_slots: 'How long the reel runs. On Max a near miss often adds 1 to 2 s.',
    lengthHint_race: 'From the start to the line. Normal and Max add the countdown; on Max the ducks get in each other’s way.',
    pace: 'Speed',
    gentle: 'Gentle',
    brisk: 'Brisk',
    wild: 'Wild',
    paceHint_wheel: 'About {n} turns.',
    paceHint_slots: 'About {n} names roll past.',
    turn: 'Direction',
    cw: 'Clockwise',
    ccw: 'Anticlockwise',
    either: 'Either',
    turnHint: 'Flicked by hand, it goes the way you flick it.',
    overtaking: 'Overtaking',
    few: 'Rarely',
    some: 'Sometimes',
    many: 'Constantly',
    overtakingHint_few: 'An early lead mostly holds.',
    overtakingHint_some: 'A few lead changes on the way.',
    overtakingHint_many: 'The lead can swap right up to the line.',
    reset: 'Reset',
    seconds: '{n} s',
    tuneLabel: '{machine}: {s}. Change it in Settings',
  },
} satisfies Record<Lang, Record<string, string>>;

export type Key = keyof typeof STRINGS.en;

/** A length in seconds as the language writes it: "2.5 s", "2,5 s". */
export function secs(n: number): string {
  return t('seconds', { n: n.toLocaleString(i18n.lang === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: 1 }) });
}

/** A string in the current language, with {name} placeholders filled in. */
export function t(key: Key, vars: Record<string, string | number> = {}): string {
  return STRINGS[i18n.lang][key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
}
