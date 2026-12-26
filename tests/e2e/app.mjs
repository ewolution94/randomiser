// What Folio's browser-test runner needs to know about Randomiser (folio/e2e/README.md). From development/:
//   node folio/e2e/run.mjs randomiser            [--grep words] [--browser webkit]
// Local only, never in CI. The draw's own rules have their unit tests (tests/*.test.mjs) and `npm run test:sim`.
import assert from 'node:assert/strict';

const KEY = 'randomiser:state';
const PEOPLE = ['Anna', 'Ben', 'Cem', 'Dora', 'Emil', 'Friederike'];
/** The paints in their order (state.svelte.ts): Anna has the first. */
const PAINTS = [[215, 38, 61], [251, 239, 213], [29, 42, 92], [242, 177, 52], [63, 184, 166], [242, 140, 177]];

const names = (list = PEOPLE, out = []) => list.map((n, c) => ({ n, c, out: out.includes(n) }));
/** A saved state with the machines at their shortest. */
const state = (o = {}) => ({
  names: names(),
  mode: 'wheel',
  drama: 'chill',
  tune: { wheel: { seconds: 2, pace: 'gentle', turn: 'cw' }, slots: { seconds: 1, pace: 'wild' }, race: { seconds: 4, overtaking: 'some' } },
  once: false,
  ticket: 5,
  history: [{ n: 'Ben', c: 1, mode: 'race', t: 1766000000000 }, { n: 'Dora', c: 3, mode: 'wheel', t: 1765000000000 }],
  ...o,
});
const kept = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

async function open(t, o = {}, options = {}) {
  const page = await t.page({ ...t.DESK, ...options, storage: { [KEY]: JSON.stringify(state(o)) } });
  await page.goto(t.base);
  await page.locator('.foot .go').waitFor();
  return page;
}
const result = (page) => page.locator('.reveal');
/** Waits for the result (a new one, when the last name is given) and says whose it is. */
async function winner(page) {
  await result(page).waitFor({ timeout: 15000 });
  return page.locator('#winner-name').innerText();
}
/** The name whose slice stands under the wheel's pointer, by its paint between the hub and the names. */
const underPointer = (page) =>
  page.locator('.wheel canvas').evaluate((cv, paints) => {
    const s = cv.width;
    const [r, g, b] = cv.getContext('2d').getImageData(Math.round(s / 2), Math.round(s * 0.52 - s * 0.395 * 0.23), 1, 1).data;
    // The winner's slice glows: up to a quarter of white over its paint.
    const far = paints.map((p) => Math.min(...[0, 0.08, 0.12, 0.16, 0.2, 0.24].map((w) => Math.hypot(...[r, g, b].map((v, i) => v - (p[i] * (1 - w) + 255 * w))))));
    return far.indexOf(Math.min(...far));
  }, PAINTS);
const drawer = (page) => page.locator('.drawer.open');

export default {
  align: ['.bar', '.stage'],
  pages: [{ name: 'home', path: '/', ready: '.foot .go' }],
  themes: ['light'],
  seed: { [KEY]: JSON.stringify(state()) },
  storage: [{ key: KEY, value: state(), precious: true }],
  sheets: [{ name: 'settings', opener: (page) => page.locator('ewo-settings-button button') }],
  sameWords: ['Randomiser', 'Jackpot', 'Drama', 'Normal', ...PEOPLE],

  tests: {
    'the wheel stops on the name it announces, also with Everyone once and Next right after': async (t) => {
      const page = await open(t, { once: true, names: names(PEOPLE.slice(0, 5)) });
      await page.keyboard.press('Space');
      const seen = [];
      for (let i = 0; i < 4; i++) {
        const name = await winner(page);
        assert.ok(!seen.includes(name), `${name} came twice`);
        seen.push(name);
        assert.equal(PEOPLE[await underPointer(page)], name, `draw ${i + 1}: the wheel shows someone else`);
        await page.waitForTimeout(700);
        await page.locator('.reveal .again').click();
        if (i < 3) await result(page).waitFor({ state: 'detached' });
      }
      // The last one needs no draw, but has a turn like everyone.
      await t.until(async () => (await winner(page)) !== seen.at(-1), 'the last one');
      seen.push(await winner(page));
      assert.deepEqual([...seen].sort(), PEOPLE.slice(0, 5));
      const now = await kept(page);
      assert.deepEqual(now.history.slice(0, 5).map((d) => d.n), seen.reverse());
      assert.equal(now.ticket, 10);
    },
    'the jackpot keeps showing the winner, also with Everyone once and Next right after': async (t) => {
      const page = await open(t, { once: true, mode: 'slots' });
      await page.locator('.lever').click();
      for (let i = 0; i < 3; i++) {
        const name = await winner(page);
        await page.waitForTimeout(700);
        assert.equal(await page.locator('ewo-slot-reel .cell.hit span').innerText({ timeout: 1000 }), name);
        await page.locator('.reveal .again').click();
        await result(page).waitFor({ state: 'detached' });
      }
    },
    'the race is won by the duck it announces, three times with Everyone once': async (t) => {
      const page = await open(t, { once: true, mode: 'race' });
      await page.keyboard.press('Space');
      for (let i = 0; i < 2; i++) {
        const name = await winner(page);
        assert.equal((await page.locator('.lane.won .name').innerText()).trim(), name);
        await page.waitForTimeout(700);
        await page.locator('.reveal .again').click();
        await result(page).waitFor({ state: 'detached' });
      }
    },
    'names added during a draw don’t move the wheel’s slices': async (t) => {
      const page = await open(t, { names: names(PEOPLE.slice(0, 4)) });
      await page.keyboard.press('Space');
      await page.locator('.bar .who').click();
      await page.locator('#add-names').fill('Zoe, Yara');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(2800);
      const { history, names: list } = await kept(page);
      assert.equal(list.length, 6);
      assert.equal(PEOPLE[await underPointer(page)], history[0].n, 'the wheel shows someone else');
    },
    'the result waits for the drawer, and typing there draws nothing': async (t) => {
      const page = await open(t);
      await page.keyboard.press('Space');
      await page.locator('.bar .who').click();
      await page.locator('#add-names').click();
      for (let i = 0; i < 12; i++) {
        await page.keyboard.type('a ');
        await page.waitForTimeout(300);
      }
      assert.equal(await page.locator('#add-names').inputValue(), 'a '.repeat(12));
      assert.equal((await kept(page)).ticket, 6, 'the spaces drew again');
      await page.keyboard.press('Escape');
      assert.equal(await winner(page), (await kept(page)).history[0].n);
    },
    'Space on the result is a new ticket, Escape is Done': async (t) => {
      const page = await open(t);
      await page.keyboard.press('Space');
      await winner(page);
      await page.waitForTimeout(800);
      await page.keyboard.press('Space');
      await t.until(async () => (await kept(page)).ticket === 7, 'the next draw');
      await winner(page);
      await page.keyboard.press('Escape');
      await result(page).waitFor({ state: 'detached' });
      await page.waitForTimeout(500);
      assert.equal((await kept(page)).ticket, 7);
    },
    'a held Space or Enter draws once': async (t) => {
      for (const key of ['Space', 'Enter']) {
        const page = await open(t);
        if (key === 'Enter') await page.locator('.foot .go').focus();
        for (let i = 0; i < 60; i++) {
          await page.keyboard.down(key);
          await page.waitForTimeout(60);
        }
        await page.keyboard.up(key);
        assert.equal((await kept(page)).ticket, 6, `${key} drew again`);
        await page.context().close();
      }
    },
    'Space draws right after a click on a sign': async (t) => {
      const page = await open(t);
      await page.locator('.side.left .sign').nth(1).click();
      await page.keyboard.press('Space');
      await winner(page);
      assert.equal((await kept(page)).history[0].mode, 'slots');
    },
    'a double tap on Done, in the middle of the wheel, draws nothing': async (t) => {
      const page = await open(t, {}, t.PHONE);
      await page.locator('.foot .go').click();
      await winner(page);
      await page.waitForTimeout(1300);
      const box = await page.locator('.reveal .done').boundingBox();
      const at = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.click(...at);
      await page.waitForTimeout(120);
      await page.mouse.click(...at);
      // The same in the wheel's own middle, wherever the card's button stands.
      const wheel = await page.locator('.wheel canvas').boundingBox();
      await page.mouse.click(wheel.x + wheel.width / 2, wheel.y + wheel.height * 0.7);
      await page.waitForTimeout(600);
      assert.equal((await kept(page)).ticket, 6);
      // A moment later the wheel is there to be tapped.
      await page.mouse.click(wheel.x + wheel.width / 2, wheel.y + wheel.height * 0.7);
      await t.until(async () => (await kept(page)).ticket === 7, 'the draw by a tap on the wheel');
    },
    'a double tap on × takes out one name': async (t) => {
      const page = await open(t);
      await page.locator('.bar .who').click();
      await drawer(page).waitFor();
      await page.waitForTimeout(600);
      const box = await page.locator('.names .del').nth(1).boundingBox();
      for (let i = 0; i < 2; i++) {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(120);
      }
      assert.deepEqual((await kept(page)).names.map((x) => x.n), PEOPLE.filter((n) => n !== 'Ben'));
    },
    'a double tap on the drawer’s × opens nothing behind it': async (t) => {
      const page = await open(t, {}, t.PHONE);
      await page.locator('.bar .who').click();
      await drawer(page).waitFor();
      await page.waitForTimeout(600);
      const box = await page.locator('.drawer .x').boundingBox();
      for (let i = 0; i < 2; i++) {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(400);
      assert.equal(await page.locator('ewo-sheet[open]').count(), 0);
      assert.equal(await drawer(page).count(), 0);
    },
    'names there’s no room for stay in the field': async (t) => {
      const page = await open(t, { names: names(Array.from({ length: 29 }, (_, i) => `N${i}`)) });
      await page.locator('.bar .who').click();
      await page.locator('#add-names').fill('Xenia, Yara, Zoe');
      await page.keyboard.press('Enter');
      assert.equal((await kept(page)).names.length, 30);
      assert.equal(await page.locator('#add-names').inputValue(), 'Yara, Zoe');
    },
    'a second person with the same name is in with a number, the same list again isn’t': async (t) => {
      const page = await open(t);
      await page.locator('.bar .who').click();
      const add = async (text) => { await page.locator('#add-names').fill(text); await page.keyboard.press('Enter'); };
      await add('ben, Zoe');
      const now = [...PEOPLE, 'ben 2', 'Zoe'];
      assert.deepEqual((await kept(page)).names.map((x) => x.n), now);
      await page.getByText('That name was in already: now ben 2 is too.').waitFor();
      await add(PEOPLE.join(', '));
      await page.getByText('These names are all in already.').waitFor();
      assert.deepEqual((await kept(page)).names.map((x) => x.n), now);
    },
    '30 ducks fit a phone with Safari’s bars up': async (t) => {
      const page = await open(t, { mode: 'race', names: names(Array.from({ length: 30 }, (_, i) => `Name ${i}`)) }, { ...t.PHONE, viewport: { width: 390, height: 664 } });
      const last = await page.locator('.river .lane').nth(29).boundingBox();
      const river = await page.locator('.river').boundingBox();
      const foot = await page.locator('.foot .go').boundingBox();
      assert.ok(last.y + last.height <= river.y + river.height, JSON.stringify([last, river]));
      assert.ok(river.y + river.height <= foot.y, JSON.stringify([river, foot]));
    },
    'a second finger or a machine changed in mid-turn doesn’t leave the wheel on the hand': async (t) => {
      const page = await open(t);
      const wheel = await page.locator('.wheel canvas').boundingBox();
      const at = (a) => [wheel.x + wheel.width * (0.5 + 0.3 * Math.cos(a)), wheel.y + wheel.height * (0.52 + 0.3 * Math.sin(a))];
      await page.mouse.move(...at(0));
      await page.mouse.down();
      await page.mouse.move(...at(0.3), { steps: 4 });
      await page.keyboard.press('2');
      await page.waitForTimeout(100);
      await page.mouse.up();
      await page.keyboard.press('1');
      await page.waitForTimeout(200);
      const before = await page.locator('.wheel canvas').evaluate((c) => c.getContext('2d').getImageData(c.width * 0.3, c.height * 0.3, 40, 40).data.join());
      await page.mouse.move(...at(1.2), { steps: 6 });
      await page.waitForTimeout(100);
      const after = await page.locator('.wheel canvas').evaluate((c) => c.getContext('2d').getImageData(c.width * 0.3, c.height * 0.3, 40, 40).data.join());
      assert.ok(before === after, 'the wheel turns with nobody holding it');
      assert.equal((await kept(page)).ticket, 5);
    },
    'a phone held sideways: nothing lies on anything else': async (t) => {
      for (const [width, height] of [[844, 390], [667, 375]]) {
        const page = await open(t, { mode: 'slots' }, { ...t.PHONE, viewport: { width, height } });
        const boxes = {};
        for (const s of ['.logo', '.side.left .signs', '.side.right .signs', '.cabinet', '.foot .go']) boxes[s] = await page.locator(s).boundingBox();
        const all = Object.entries(boxes);
        for (const [i, [a, x]] of all.entries())
          for (const [b, y] of all.slice(i + 1)) {
            const over = Math.min(Math.min(x.x + x.width, y.x + y.width) - Math.max(x.x, y.x), Math.min(x.y + x.height, y.y + y.height) - Math.max(x.y, y.y));
            assert.ok(over < 6, `${width} px: ${a} and ${b} share ${Math.round(over)} px`);
          }
        await page.context().close();
      }
    },
    'the × beside a long name is on the screen at 320 px': async (t) => {
      const page = await open(t, { names: names(['Wilhelmine Weißenberger', 'Ben'], ['Wilhelmine Weißenberger']) }, { ...t.PHONE, viewport: { width: 320, height: 568 } });
      await page.locator('.bar .who').click();
      await drawer(page).waitFor();
      const box = await page.locator('.names .del').first().boundingBox();
      assert.ok(box.x + box.width <= 320, `it ends at ${box.x + box.width}`);
    },
    'two tabs: names added in one are there after a draw in the other': async (t) => {
      const one = await open(t);
      const two = await one.context().newPage();
      await two.goto(t.base);
      await two.locator('.bar .who').click();
      await two.locator('#add-names').fill('Zoe');
      await two.keyboard.press('Enter');
      await one.bringToFront();
      await one.keyboard.press('Space');
      await winner(one);
      assert.equal((await kept(one)).names.at(-1).n, 'Zoe');
    },
    'a first visit asks for names, and two are enough to draw': async (t) => {
      const page = await t.page({ ...t.PHONE, storage: { [KEY]: 'null' } });
      await page.goto(t.base);
      await drawer(page).waitFor();
      await page.locator('#add-names').fill('Anna, ben , Anna, ,Ben');
      await page.keyboard.press('Enter');
      assert.deepEqual((await kept(page)).names.map((x) => x.n), ['Anna', 'ben', 'Anna 2', 'Ben 2']);
      await page.locator('.drawer .x').click();
      await page.locator('.foot .go').click();
      assert.match(await winner(page), /^(Anna|ben)( 2)?$/i);
    },
    'Max drama, less motion: every machine still ends on its winner': async (t) => {
      for (const mode of ['wheel', 'slots', 'race']) {
        const page = await open(t, { mode, drama: 'max' }, { reducedMotion: 'reduce' });
        await page.keyboard.press('Space');
        const name = await winner(page);
        if (mode === 'wheel') assert.equal(PEOPLE[await underPointer(page)], name);
        if (mode === 'slots') assert.equal(await page.locator('ewo-slot-reel .cell.hit span').innerText(), name);
        if (mode === 'race') assert.equal((await page.locator('.lane.won .name').innerText()).trim(), name);
        await page.context().close();
      }
    },
  },
};
