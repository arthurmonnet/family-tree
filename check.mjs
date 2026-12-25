// Opens the page from disk in a headless browser, uses it, and takes pictures:
//   node check.mjs <playwright-core> <browser> <out> [1440x900] [group,…]     groups run side by side, about a minute in all
// It names nobody: whom to click and what to look for is read from the family on the page, so it works with any tree.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';

const [, , lib, shell, out, size = '1440x900', only = ''] = process.argv;
const [W, H, D = 1] = size.split(/x|@/).map(Number), safari = /webkit|pw_run/.test(shell);
const engine = createRequire(import.meta.url)(lib)[safari ? 'webkit' : 'chromium'], here = new URL('.', import.meta.url).pathname;
const browser = await engine.launch({
  executablePath: shell,
  args: safari ? [] : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const url = pathToFileURL(here + 'index.html').href + (process.env.LANGUAGE_CHECKED ? `?lang=${process.env.LANGUAGE_CHECKED}` : ''),
  bad = [],
  net = [];

// The people the checks need, found by what they have.
const cast = () => {
  const W = World,
    anc = W.nodes.filter((n) => n.kind === 'anc'),
    dead = anc.filter((n) => !n.p.living),
    up = (n) => [W.byN.get(2 * n.n), W.byN.get(2 * n.n + 1)];
  const deep = dead.filter((n) => n.g === W.G)[0],
    mother = dead.find((n) => n.n % 2 && n.g === 3 && up(n)[0]) ?? dead.find((n) => up(n)[0]) ?? anc.find((n) => up(n)[0]);
  const town = Object.values(W.towns).sort((a, b) => b.who.length - a.who.length)[0],
    pages = dead.find((n) => n.p.media?.some((m) => m.box)),
    home = dead.find((n) => n.g > 3 && n.p.birthplace) ?? dead.find((n) => n.p.birthplace);
  const id = (n) => n?.id ?? null, name = (n) => n && UI.full(n);
  return {
    ancestors: anc.length,
    people: W.nodes.filter((n) => n.kind !== 'joint').length,
    G: W.G,
    kids: W.KIDS.map(id),
    kid: id(W.KIDS.at(-1)),
    root: id(W.ROOTS[0]),
    rootMother: id(up(W.ROOTS[0])[1]),
    branch: id(W.BRANCHES[0].who),
    deep: id(deep),
    deepName: name(deep),
    mother: id(mother),
    motherName: mother.short,
    father: id(up(mother)[0]),
    home: id(home),
    homeTown: W.towns[home.town].name,
    homeKey: home.town,
    town: town.id,
    townName: town.name,
    pages: id(pages),
    tales: W.D.stories?.map((s) => [s.slug, s.steps.length]) ?? [],
  };
};

const G = {
  async opening({ p, ok, shot, wait }) {
    await wait(2.6);
    await shot('door');
    ok('the door waits', await p.evaluate(() => Opening.door && App.birth === 0));
    await p.keyboard.press('Enter');
    await wait(.2);
    await p.evaluate(() => Opening.door) && await p.click('#o-silent');
    await wait(5);
    await shot('hands');
    ok('the light writes', await p.evaluate(() => Opening.t > 3));
    await p.keyboard.press('Escape');
    await wait(1.6);
    ok('escape skips to the tree', await p.evaluate(() => App.birth >= 99 && !document.body.classList.contains('intro')));
    await shot('fan');
    await p.click('#b-title');
    await wait(1);
    ok('the title plays it again', await p.evaluate(() => Opening.on && document.body.classList.contains('intro')));
    await p.mouse.click(W / 2, H / 2);
    await wait(1.4);
    ok('a click skips it', await p.evaluate(() => !Opening.on));
  },
  async full({ p, ok, wait, shot }) {
    await wait(1);
    await p.click('#o-silent');
    await p.waitForFunction(() => !Opening.on, null, { timeout: 40000 });
    await wait(1);
    ok('the opening ends on the tree', await p.evaluate(() => App.cams.fan.atHome && !document.body.classList.contains('intro')));
    await shot('born');
  },
  async touch({ p, ok, wait, sel, at, c }) {
    await p.evaluate(() => App.skip());
    await wait(1.4);
    let q = await at(c.mother);
    await p.mouse.move(...q, { steps: 3 });
    await wait(.3);
    ok(
      'hover names',
      (await p.textContent('#tip')).includes(c.motherName) && await p.evaluate(() => document.getElementById('tip').classList.contains('on')),
    );
    await p.mouse.click(...q);
    await wait(.15);
    ok('the label leaves after a click', !await p.evaluate(() => document.getElementById('tip').classList.contains('on')));
    await wait(1.3);
    ok('a light opens its card', await sel() === c.mother && await p.isVisible('#card'));
    ok('the address follows', p.url().endsWith(`#fan/${c.mother}`));
    await p.click('#card .kinfolk .go >> nth=0');
    await wait(.5);
    ok('the card leads to the father', await sel() === c.father);
    ok('and offers the way back', (await p.textContent('#c-back')).includes(c.motherName));
    await p.goBack();
    await wait(.5);
    ok('Back goes back in the family', await sel() === c.mother);
    await p.keyboard.press('Escape');
    await wait(1.4);
    ok('escape closes', await sel() === null && !await p.isVisible('#card'));
    q = await p.evaluate(() => {
      const l = App.probe.labelHit.find((l) =>
        l[0].g > 2 && Math.hypot((l[1] + l[3]) / 2 - App.at(l[0].id)[0], (l[2] + l[4]) / 2 - App.at(l[0].id)[1]) > 26
      );
      return l && [l[0].id, (l[1] + l[3]) / 2, (l[2] + l[4]) / 2];
    });
    if (q) {
      await p.mouse.click(q[1], q[2]);
      await wait(.3);
      ok('a written name answers like its light', await sel() === q[0]);
      await p.keyboard.press('Escape');
    }
    const press = async (k) => {
      await p.keyboard.press(k);
      return sel();
    };
    ok('arrows start with the couple', await press('ArrowUp') === c.root);
    ok('right goes to the mother', await press('ArrowRight') === c.rootMother);
    ok('down to the child', await press('ArrowDown') === c.root);
    ok('then to the first branch', await press('ArrowDown') === c.branch);
    ok('and to the children', await press('ArrowDown') === c.kids[0]);
    if (c.kids[1]) ok('one after the other', await press('ArrowRight') === c.kids[1]);
    await p.keyboard.press('Escape');
    await p.keyboard.press('0');
    await wait(1.6);
    const z = () => p.evaluate(() => App.cams.fan.z), a = await z();
    await p.mouse.move(W / 2, H * .4);
    await p.mouse.wheel(0, -400);
    await wait(.06);
    const near = await z();
    await wait(.6);
    const far = await z();
    ok('the wheel eases in', far > a * 1.2 && near < far * .97);
    const x = await p.evaluate(() => App.cams.fan.x);
    await p.mouse.down();
    await p.mouse.move(W / 2 - 200, H * .42, { steps: 6 });
    await p.mouse.up();
    ok('drag moves', await p.evaluate(() => App.cams.fan.x) > x);
    await p.click('#z-all');
    await wait(1.9);
    ok('see all returns', Math.abs(await z() - a) < 1);
    q = await at(c.kid);
    await p.mouse.click(...q);
    await wait(.6);
    ok('a child can be chosen', await sel() === c.kid);
  },
  async cards({ p, ok, c }) {
    const all = await p.evaluate(() => {
      App.skip();
      App.hold(true);
      const o = { n: 0, bad: [], leak: [], towns: 0 }, broken = /undefined|null|NaN|\[object/;
      for (const n of World.nodes) {
        if (n.kind === 'joint') continue;
        App.select(n.id, { again: true, quiet: true });
        const e = document.querySelector('#card .in:not(.out)'), t = e.textContent;
        o.n++;
        if (broken.test(t) || !e.querySelector('h2').textContent.trim()) o.bad.push(n.id);
        if (n.p.living && (n.p.text || n.p.media?.length || n.p.birthplace || n.p.job || n.p.birth?.date)) o.leak.push(n.id);
      }
      for (const t of Object.values(World.towns)) {
        UI.place(t);
        o.towns++;
        if (broken.test(document.querySelector('#card .in:not(.out)').textContent)) o.bad.push(t.id);
      }
      App.select(null);
      App.hold(false);
      return o;
    });
    ok(
      `every card reads well (${all.n} people, ${all.towns} places) ${all.bad} ${all.leak}`,
      all.n === c.people && !all.bad.length && !all.leak.length,
    );
    ok('a birthplace always comes with a birth', await p.evaluate(() => World.nodes.every((n) => !n.p?.birthplace || n.p.birth)));
    const mute = await p.evaluate(() => {
      const l = World.nodes.filter((n) => n.kind === 'anc'), lost = [], step = Math.max(1, Math.floor(l.length / 28));
      for (const v of ['fan', 'map', 'time']) {
        App.setView(v, { quiet: true });
        for (let i = 0; i < l.length; i += step) {
          const n = l[i];
          App.select(n.id, { fly: true, quiet: true });
          App.step(.05, 45);
          const h = App.probe.labelHit.find((h) => h[0] === n);
          if (!h || Math.min(h[1], h[3]) < 0 || Math.max(h[1], h[3]) > innerWidth - 24.7 * 17) lost.push(`${v} ${n.id}`);
        }
      }
      return lost;
    });
    ok(`whoever is chosen has their name beside them ${mute}`, !mute.length);
    ok(
      'in Time nobody stands to the right of their child',
      await p.evaluate(() => World.links.every((l) => l.down || World.pos.time[l.b.i][0] < World.pos.time[l.a.i][0])),
    );
    const src = readdirSync(here + 'js').map((f) => readFileSync(here + 'js/' + f, 'utf8')).join(''),
      used = new Set([...src.matchAll(/Sound\.play\(\s*'([\w-]+)'/g)].map((m) => m[1])),
      names = await p.evaluate(() => Object.keys(SFX));
    ok(
      `every sound called exists (${used.size} calls, ${names.length} takes)`,
      used.size > 10 && [...used].every((u) => u.endsWith('-') || names.some((n) => n === u || n.startsWith(u + '-'))),
    );
  },
  async views({ p, ok, wait, shot, c }) {
    await p.evaluate(() => App.skip());
    await wait(1.3);
    const jump = await p.evaluate(async () => {
      const nap = (s) => new Promise((r) => setTimeout(r, s * 1000)), r = [];
      for (const [t, a, b] of [[.3, 'map', 'time'], [.65, 'fan', 'map'], [1, 'time', 'fan'], [.5, 'map', 'fan']]) {
        App.setView(a);
        await nap(t);
        App.hold(true);
        const x = App.probe.sx.slice(), y = App.probe.sy.slice();
        App.setView(b);
        App.step(.001);
        let m = 0;
        for (let i = 0; i < x.length; i++) {
          if (x[i] > 0 && x[i] < innerWidth && y[i] > 0 && y[i] < innerHeight) {
            m = Math.max(m, Math.hypot(App.probe.sx[i] - x[i], App.probe.sy[i] - y[i]));
          }
        }
        r.push(+m.toFixed(1));
        App.hold(false);
        await nap(1.9);
      }
      return r;
    });
    ok(`changing one's mind never makes the picture jump (px: ${jump})`, Math.max(...jump) < 12);
    await p.click('[data-view=map]');
    await wait(3);
    await shot('map');
    await p.click('[data-view=time]');
    await wait(3);
    await shot('time');
    await p.evaluate((id) => App.select(id, { fly: true }), c.home);
    await wait(3);
    await shot('timesel');
    await p.click('[data-view=map]');
    await wait(3.6);
    await shot('mapsel');
    ok('the person stays chosen', await p.evaluate(() => App.sel?.id) === c.home);
    await p.click('#card [data-town]');
    await wait(2.4);
    ok('a place opens', (await p.textContent('#card h2')).includes(c.homeTown) && p.url().endsWith(`/place/${c.homeKey}`));
    await shot('place');
    await p.click('[data-view=fan]');
    await wait(2.6);
    ok('and closes with the map', !await p.isVisible('#card'));
  },
  async search({ p, ok, wait, sel, shot, c }) {
    const first = async (q) => {
        await p.fill('#q', q);
        return p.evaluate(() => {
          const b = document.querySelector('#found button');
          return b?.dataset.go ?? b?.dataset.town ?? null;
        });
      },
      plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    await p.evaluate(() => App.skip());
    await p.keyboard.press('/');
    await wait(.4);
    await shot('search');
    ok('a name finds its person', await first(plain(c.deepName)) === c.deep);
    ok('a village finds its place', await first(plain(c.townName)) === c.town);
    ok('nonsense finds nobody', await first('zzxq') === null);
    await first(c.deepName);
    await p.keyboard.press('Enter');
    await wait(2.4);
    ok('enter opens the person', await sel() === c.deep);
    await shot('found');
    if (c.G < 4) return;
    await p.click('#card [data-walk]');
    let n = 1;
    await wait(1);
    ok('a thread can be followed', p.url().endsWith(`#thread/${c.deep}`) && !await p.isVisible('#card'));
    await shot('walk');
    while (await p.evaluate(() => document.querySelector('#tale .next').textContent === Lang.T.next) && n < 40) {
      await p.click('#tale .next');
      n++;
      await wait(.12);
    }
    ok(`down to the children in ${n} steps`, n === c.G);
    await wait(.4);
    await p.click('#tale .next');
    await wait(.5);
    ok('and another one starts', await p.evaluate(() => Tales.on && Tales.step === 0));
    await p.keyboard.press('Escape');
    await wait(.5);
    ok('escape returns to the person', await sel() === c.deep);
  },
  async address({ p, ok, wait, sel, go, c }) {
    await p.evaluate((id) => {
      App.skip();
      App.select(id);
    }, c.home);
    await wait(.3);
    await p.goBack();
    await wait(.6);
    ok('Back after the first choice returns to the tree', await sel() === null && p.url().endsWith('#fan'));
    await p.click('#z-in');
    await wait(.3);
    await p.keyboard.press(await p.evaluate(() => Object.keys(Lang.T.keys).find((k) => Lang.T.keys[k] === 'map')));
    await wait(.3);
    ok('keys still answer after a button', await p.evaluate(() => App.view === 'map'));
    await go('#%E0%A4%A');
    ok('a broken address opens the tree', await p.evaluate(() => App.view === 'fan'));
    await go(`#map/${c.home}`);
    await wait(.5);
    ok('an address opens a view and a person', await sel() === c.home && await p.evaluate(() => App.view === 'map'));
    if (c.tales[0]) {
      await p.evaluate((s) => {
        location.hash = `#story/${s}`;
      }, c.tales[0][0]);
      await wait(.6);
      ok('a story closes the card', await p.evaluate(() => Tales.on) && !await p.isVisible('#card'));
      await p.evaluate(() => {
        location.hash = '#time';
      });
      await wait(.6);
      ok('an address closes the story', await p.evaluate(() => !Tales.on && App.view === 'time' && !App.sel));
    }
    await go(`#map/place/${c.town}`);
    await wait(.5);
    ok('a place has an address', (await p.textContent('#card h2')).includes(c.townName));
  },
  async tales({ p, ok, wait, shot, c }) {
    await p.evaluate((id) => {
      App.skip();
      App.select(id);
    }, c.mother);
    let last = false;
    for (const [i, [, n]] of c.tales.entries()) {
      await p.evaluate((i) => Tales.start(i), i);
      for (let k = 0; k < n; k++) {
        await wait(4.6);
        await shot(`tale${i}-${k}`);
        last = await p.evaluate(([i, k]) => !!World.D.stories[i].steps[k].home, [i, k]);
        if (last) {
          ok(
            `story ${i + 1}: at the end the children stand clear of the words`,
            await p.evaluate(() => {
              const r = document.getElementById('tale').getBoundingClientRect();
              return World.KIDS.every((k) => {
                const h = App.probe.labelHit.find((h) => h[0] === k);
                return h && h[1] > r.right && h[3] < innerWidth && h[2] < innerHeight;
              });
            }),
          );
        }
        if (k < n - 1) await p.click('#tale .next');
      }
    }
    if (c.tales.length) {
      await p.click('#tale [data-do=end]');
      await wait(.4);
      ok('leaving a story returns to the person', await p.evaluate(() => App.sel?.id) === c.mother);
    }
  },
  async records({ p, ok, wait, shot, c }) {
    if (!c.pages) return;
    await p.evaluate(() => App.skip());
    const n = await p.evaluate(async () => {
      const l = new Set(World.D.people.flatMap((q) => (q.media ?? []).map((m) => m.file))), lost = [];
      for (const f of l) {
        for (const dir of ['data/thumbs', World.D.records]) {
          const r = new Image();
          r.src = `${dir}/${encodeURI(f)}`;
          try {
            await r.decode();
          } catch {
            lost.push(`${dir}/${f}`);
          }
        }
      }
      return [l.size, lost];
    });
    ok(`every picture opens (${n[0]}) ${n[1]}`, !n[1].length);
    await p.evaluate((id) => App.select(id), c.pages);
    await wait(.8);
    await p.click('.act >> nth=0');
    await wait(4.2);
    await shot('viewer');
    ok('the original opens', await p.evaluate(() => document.getElementById('scan').naturalWidth > 0 && document.getElementById('viewer').open));
    await p.setViewportSize({ width: W - 160, height: H - 120 });
    await wait(.4);
    ok(
      'a resized window keeps the signature in the middle',
      await p.evaluate(() => {
        const s = document.getElementById('spot').style,
          b = document.getElementById('sheet').getBoundingClientRect(),
          v = (k) => parseFloat(s.getPropertyValue(k));
        return Math.abs((v('--l') + v('--r')) / 2 - b.width / 2) < 3 && Math.abs((v('--t') + v('--b')) / 2 - b.height / 2) < 3;
      }),
    );
    await p.setViewportSize({ width: W, height: H });
    await wait(.4);
    await p.click('#v-part');
    await wait(1.3);
    await shot('viewer-page');
    await p.keyboard.press('Escape');
    await wait(.3);
    ok('escape closes the page', await p.evaluate(() => !document.getElementById('viewer').open));
  },
  async languages({ p, ok, wait, shot, c }) {
    const at = () =>
      p.evaluate(() => ({
        lang: document.documentElement.lang,
        fan: document.querySelector('[data-view=fan]').textContent,
        kin: document.querySelector('#card .kin')?.textContent,
        sel: App.sel?.id,
        opening: Opening.on,
      }));
    const turn = async (b) => {
      await Promise.all([p.waitForEvent('load'), p.click(b)]);
      await wait(1);
    };
    ok(
      'every word exists in every language',
      await p.evaluate(() => {
        const l = Object.values(Lang.WORDS).map((w) => Object.keys(w).filter((k) => k !== 'page').sort().join());
        return l.every((x) => x === l[0]) && [...document.querySelectorAll('[data-t]')].every((e) => Lang.WORDS.fr.page[e.dataset.t]) &&
          [...document.querySelectorAll('[data-t-attr]')].every((e) => e.dataset.tAttr.split(' ').every((x) => Lang.WORDS.fr.page[x.split(':')[1]]));
      }),
    );
    const first = await at();
    ok('the page opens in English', first.lang === 'en' && first.fan === 'Fan');
    await turn('.door .lang');
    const door = await at();
    ok('the door speaks French, and still waits', door.lang === 'fr' && door.opening && p.url().includes('?lang=fr'));
    await shot('door-fr');
    await p.evaluate((id) => {
      App.skip();
      App.select(id);
    }, c.home);
    await wait(1.4);
    const fr = await at();
    await turn('#b-lang');
    const en = await at();
    ok(
      'the same person comes back in English',
      en.lang === 'en' && en.sel === c.home && !en.opening && en.kin !== fr.kin && !p.url().includes('lang='),
    );
    await p.evaluate(() => App.select(null));
    await wait(1);
    await turn('#b-lang');
    ok('the opening does not play again', !(await at()).opening);
    await p.reload();
    await wait(1);
    ok('the choice is kept', (await at()).lang === 'fr');
  },
  async calm({ p, ok, wait, go, shot }) {
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await go('#map');
    await wait(.6);
    ok('reduced motion skips the opening', await p.evaluate(() => !Opening.on && App.view === 'map'));
    await shot('calm');
  },
  async sound({ p, ok, wait, c }) {
    await p.evaluate(() => {
      window.heard = [];
      const f = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) {
        heard.push(+this.buffer.duration.toFixed(2));
        return f.apply(this, a);
      };
    });
    await wait(.6);
    ok('nothing plays before being asked', await p.evaluate(() => !Sound.on && !heard.length));
    await p.click('#o-sound');
    await p.waitForFunction(() => Sound.on && Sound.names.length > 0, null, { timeout: 9000 });
    await wait(12.5);
    ok(`the opening is heard (${await p.evaluate(() => heard.length)} sounds)`, await p.evaluate(() => heard.length > 4));
    await p.evaluate(() => App.skip());
    await wait(1.4);
    await p.click('#b-sound');
    await wait(.3);
    const n = await p.evaluate(() => heard.length);
    await p.evaluate((id) => App.select(id), c.mother);
    await wait(.4);
    ok('and stops when asked', !await p.evaluate(() => Sound.on) && await p.evaluate(() => heard.length) === n);
  },
  async cost({ p, wait }) {
    await p.evaluate(() => App.skip());
    await wait(1);
    console.log(
      'ms per frame',
      JSON.stringify(
        await p.evaluate(() => {
          const g = document.querySelector('canvas').getContext('webgl2'),
            px = new Uint8Array(4),
            r = { canvas: [document.querySelector('canvas').width, document.querySelector('canvas').height], hdr: Light.hdr };
          App.hold(true);
          for (const v of ['fan', 'map', 'time']) {
            App.setView(v, { quiet: true, home: true });
            App.step(.05, 50);
            g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
            const t = performance.now();
            for (let i = 0; i < 40; i++) {
              App.step(.016);
              g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
            }
            r[v] = +((performance.now() - t) / 40).toFixed(1);
          }
          App.hold(false);
          return r;
        }),
      ),
    );
  },
};

const todo = Object.keys(G).filter((n) => !only || only.split(',').includes(n));
let fail = 0;
async function one(n) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: D }), p = await ctx.newPage(), log = [];
  const ok = (t, v) => {
      if (!v) fail++;
      log.push(`${v ? 'ok  ' : 'FAIL'} ${t}`);
    },
    wait = (s) => p.waitForTimeout(s * 1000),
    shot = (k) => p.screenshot({ path: `${out}/${W}-${k}.png` });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && bad.push(`${n}: ${m.text()}`));
  p.on('pageerror', (e) => bad.push(`${n}: ${e.stack}`));
  p.on('request', (r) => /^https?:/.test(r.url()) && net.push(r.url()));
  const go = async (hash = '') => {
    await p.goto('about:blank');
    await p.goto(url + hash);
    await wait(.5);
  };
  try {
    await go();
    const c = await p.evaluate(cast);
    await G[n]({ p, ok, wait, shot, go, c, sel: () => p.evaluate(() => App.sel?.id ?? null), at: (id) => p.evaluate((i) => App.at(i), id) });
  } catch (e) {
    fail++;
    bad.push(`${n}: ${e.message.slice(0, 400)}`);
  }
  console.log(`— ${n}\n${log.join('\n')}`);
  await ctx.close();
}
const cost = todo.filter((n) => n === 'cost'), rest = todo.filter((n) => n !== 'cost');
await Promise.all(Array.from({ length: 4 }, async () => {
  while (rest.length) await one(rest.shift());
}));
for (const n of cost) await one(n);
console.log(JSON.stringify({ fail, bad: [...new Set(bad)], net }));
await browser.close();
process.exit(fail || bad.length || net.length ? 1 : 0);
