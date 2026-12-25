// Stories told on the same canvas, one step at a time. Their words, people and places come from DATA.stories (see DATA.md).
// A step shows someone in one of the views, and may add handwriting, a register page read line by line, or a thread between two places.
const Tales = (() => {
  const $ = (id) => document.getElementById(id), W = World;
  let on = false, T = null, step = 0, before = null, turn = 0, side = 1;
  // Handwriting sits in the empty box kept above the words.
  const hands = (list) => {
    let b = null;
    return (t, E) => {
      if (!E.leaving) {
        const box = document.querySelector('#tale .body:not(.out) .hand')?.getBoundingClientRect();
        if (box?.width) b = box;
      }
      if (!b) return;
      for (const h of list) {
        const at = h.at ?? .9;
        if (t < at) h.said = false;
        else if (!h.said && !E.leaving) {
          h.said = true;
          if (t < at + .3) Sound.play('nib', { gain: .9, pan: -.45 });
        }
        const w = Math.min(h.w * b.width, h.max ?? 999);
        Light.hand(
          h.hand,
          b.left + h.x * b.width + w / 2,
          b.top + h.y * b.height,
          w,
          .95 * E.sm(0, .5, t - at),
          E.clamp((t - at) / (h.for ?? 1.5)),
          E.PAPER,
        );
      }
    };
  };
  // A register page: two names on it, and the light counts the lines between them. stage: 0 the page opens, 1 the count, 2 what came of it.
  const STEP = .30, lineAt = (k) => 1.0 + (k <= 3 ? k * .62 : 3 * .62 + (k - 3) * STEP);
  const SCALE = [0, 2, 4, 5, 7, 9, 11], note = (k) => SCALE[k % 7] + 12 * Math.floor(k / 7);
  function page({ rows = 22, first, second, child, unit = ['ligne', 'lignes'], end = 'lignes les séparent' }, stage) {
    let rung = 0;
    const A = first.row, B = second.row, N = B - A, M = (rows + 1) / 2 - .5;
    return (t, E) => {
      if (t < .1) rung = 0;
      const s = E.small,
        h = s ? Math.min(E.H * .46, 400) : Math.min(E.H * .63, E.W * .40, 800),
        gap = h / rows,
        scale = s ? 1 : h / 560,
        w = s ? E.W * .46 : h * .57,
        x0 = s ? 34 : E.W * .435,
        y0 = s ? 84 : (E.H - h) / 2 - 10,
        Y = (j) => y0 + gap * j,
        open = stage ? 1 : E.inout(E.clamp((t - .35) / 1.3)),
        draw = stage ? 1 : E.outc(t / 1.1),
        a = E.sm(0, .6, stage ? 1 : t);
      let walk = A;
      if (stage === 1) { for (let k = 1; k <= N; k++) walk += E.inout(E.clamp((t - lineAt(k) + .17) / .2)); }
      if (stage === 2) walk = B;
      const fade = stage === 2 ? 1 - .45 * E.sm(.3, 1.4, t) : 1, em = gap * .78, nem = gap * .53, edge = x0 + w * .5 * (1 - draw);
      for (let j = 1; j <= rows; j++) {
        const y = E.mix(Y(M), Y(j), open),
          key = j === A || j === B && walk >= B,
          near = stage === 1 ? E.bell(walk - j, .7) : 0,
          e = a * E.sm(rows + 1.2, rows - 3, j);
        Light.line(edge, y, edge + w * draw, y, [1, .76, .48], e * E.mix(.24, 1, open) * (.13 * fade + (key ? .24 : 0) + .75 * near), .72, .35);
        Light.number(
          'roman',
          String(j),
          x0 + 24 * scale,
          y - gap * .24,
          nem,
          e * E.sm(.9, 1.5, stage ? 9 : t) * Math.max(key ? .95 : .40 * fade, near),
          key || near > .4 ? E.GOLD : E.PAPER,
          1,
        );
      }
      const n1 = stage ? 1 : E.sm(1.5, 2.3, t), n2 = stage === 2 ? 1 : stage === 1 ? E.sm(lineAt(N), lineAt(N) + .8, t) : 0, xn = x0 + 40 * scale;
      Light.word('roman', first.name, xn, Y(A) - gap * .24, em, n1, E.PAPER);
      Light.word('roman', second.name, xn, Y(B) - gap * .24, em, n2, E.PAPER);
      // The light follows the same cubic as the thread, touching each row on the beat.
      if (stage < 2) {
        const lx = x0 - (s ? 16 : 22 * scale), bow = gap * .48, u = walk % 1;
        for (let j = A; j < walk; j++) {
          Light.thread(
            false,
            [lx, Y(j), lx - bow, Y(j + 1 / 3), lx - bow, Y(j + 2 / 3), lx, Y(j + 1)],
            ...E.IVORY,
            .56,
            .8,
            0,
            Math.min(1, walk - j),
            0,
          );
          Light.dot(lx, Y(j), 4.5 * scale, 1.8, E.GOLD);
        }
        Light.jewel(lx - 3 * bow * u * (1 - u), Y(walk), E.U * .47, E.sm(1.2, 1.8, stage ? 9 : t), E.GOLD);
      }
      if (stage === 1) {
        const k = Math.floor(walk - A + .02);
        if (!E.leaving && k > rung) {
          rung = k;
          Sound.play('line', { pick: k % 3, gain: .8 });
          Sound.semi(note(k - 1), .24 + .012 * k);
        }
        const cx = s ? E.W - 76 : E.mix(x0 + w, E.W, .5), cy = y0 + h * .56, u = t - lineAt(k), size = s ? 92 : 190;
        if (k) {
          Light.number('didot', String(k), cx, cy, size, .62 * E.sm(-.05, .12, u + .12) * (1 + .5 * E.bell(u, .16)), E.IVORY, 0);
          Light.word('italic', k === N ? end : unit[k === 1 ? 0 : 1], cx, cy + size * .28, s ? 15.5 : 25, .9, E.PAPER, 0);
        }
      }
      if (stage === 2) {
        const mx = s ? E.W - 78 : E.mix(x0 + w, E.W, .5),
          my = y0 + h * .44,
          g = E.inout(E.clamp((t - .3) / 1.5)),
          a1 = xn + Light.measure('roman', first.name) * em + 10,
          a2 = xn + Light.measure('roman', second.name) * em + 10;
        for (const [ax, ay, top] of [[a1, Y(A) - gap * .4, 1], [a2, Y(B) - gap * .4, 0]]) {
          Light.thread(
            true,
            top
              ? [ax, ay, E.mix(ax, mx, .55), ay - 5, mx, E.mix(ay, my, .35), mx, my]
              : [ax, ay, E.mix(ax, mx, .42), ay, E.mix(ax, mx, .30), my, mx, my],
            ...E.IVORY,
            .95,
            1.1,
            5,
            g,
            ay * .01,
          );
        }
        Light.jewel(mx, my, E.U * .9, E.sm(1.6, 2, t) * (1 + 1.3 * E.bell(t - 1.9, .4)), Light.HOT);
        Light.word('title', child, mx, my + (s ? 44 : 92), s ? 33 : 76, E.sm(1.8, 2.8, t), E.PAPER, 0);
        if (!E.leaving && !rung && t > 1.75) {
          rung = 1;
          [12, 16, 19, 24, 28].forEach((n, i) => Sound.semi(n, .5, i * .07, -.3 + i * .15));
        }
      }
    };
  }
  // A thread between two places, then towards someone who is not on the map.
  const bridge = ({ from, to, person }, grow) => (t, E) => {
    const c = E.cams.map,
      L = W.LAND,
      P = (k) => {
        const p = W.D.places[k].xy;
        return [E.X(c, p[0]), E.Y(c, p[1])];
      },
      name = (k) => W.D.places[k].name,
      a = P(from),
      b = P(to),
      d = [b[0] - a[0], b[1] - a[1]],
      bow = .30,
      q = [a[0] + d[0] * .3 + d[1] * bow, a[1] + d[1] * .3 - d[0] * bow, a[0] + d[0] * .7 + d[1] * bow, a[1] + d[1] * .7 - d[0] * bow],
      g = grow ? E.inout(E.clamp((t - 1.1) / 2.3)) : 0;
    if (g > 0) Light.thread(true, [...a, ...q, ...b], ...E.GOLD, 1.5, 1.5, 8, g, 1);
    Light.jewel(...a, E.U * .8, E.sm(.3, 1, t), E.GOLD);
    Light.word('italic', name(from), a[0] + 18, a[1] + 5, E.small ? 16 : 20, E.sm(.6, 1.4, t), E.PAPER);
    if (!grow) return;
    Light.jewel(...b, E.U * .9, E.sm(3.1, 3.5, t) * (1 + E.bell(t - 3.4, .4)), Light.HOT);
    Light.word('italic', name(to), b[0] + 18, b[1] - 8, E.small ? 16 : 20, E.sm(3.3, 4.1, t), E.PAPER);
    if (!person) return;
    const n = E.small ? [E.W * .3, b[1] - E.U * .2] : [E.X(c, L.frame[0] - 100 * L.k), E.Y(c, L.y - 202 * L.k)], h = E.inout(E.clamp((t - 6) / 1.5));
    if (h > 0) {
      const w = b[0] - n[0];
      Light.thread(true, [...b, b[0] - w * .3, b[1] - w * .16, n[0] + w * .3, n[1] - w * .05, ...n], ...E.GOLD, 1, 1.2, 4, h, 2, 1);
      Light.jewel(...n, E.U * .75, E.sm(7.3, 7.6, t), E.GOLD);
      Light.word('title', W.byN.get(person).short, n[0], n[1] + 40 * E.S, 32 * E.S, E.sm(7.4, 8.3, t), E.PAPER, 0);
      Light.word('italic', 'hors de la carte', n[0], n[1] + 62 * E.S, 14.5 * E.S, E.sm(7.8, 8.7, t) * .8, [1, .76, .46], 0);
    }
  };
  const both = (l) => l.length ? (t, E) => l.forEach((g) => g(t, E)) : null,
    record = ({ person, file }) => {
      const l = W.byN.get(person).p.media ?? [], i = l.findIndex((m) => m.file === file);
      return () => UI.records(l, Math.max(0, i));
    };
  // From the words of DATA.stories to the steps the canvas can play.
  const list = (W.D.stories ?? []).map((s) => ({
    ...s,
    slug: `recit/${s.slug}`,
    steps: s.steps.map((q) => ({
      ...q,
      id: q.person && `A-${q.person}`,
      src: q.source,
      hand: q.height,
      act: q.record && record(q.record),
      draw: both(
        [
          q.bridge && bridge(s.bridge, q.bridge === 'cross'),
          q.hands && hands(q.hands),
          q.page && page(s.page, ['open', 'count', 'child'].indexOf(q.page)),
        ].filter(Boolean),
      ),
      ...(q.page ? { view: 'fan', veil: 1, block: true } : {}),
    })),
  }));
  // The canvas letters these stories need.
  const letters = { roman: [], italic: [], title: [] };
  for (const { page: p, bridge: b } of list) {
    if (p) {
      letters.roman.push(p.first.name, p.second.name);
      letters.italic.push(...(p.unit ?? ['ligne', 'lignes']), p.end ?? 'lignes les séparent');
      letters.title.push(p.child);
    }
    if (b) {
      letters.italic.push(W.D.places[b.from].name, W.D.places[b.to].name);
      if (b.person) letters.title.push(W.byN.get(b.person).short);
    }
  }
  const say = (s) =>
    `${s.hand ? `<div class="hand" style="height:${App.small ? `${Math.round(s.hand * .72)}px` : `${s.hand / 17}rem`}"></div>` : ''}${
      s.when ? `<div class="when">${s.when}</div>` : ''
    }<h2>${s.title}</h2>${s.text ? `<p class="text">${s.text}</p>` : ''}${s.src ? `<p class="cap">${s.src[0]} <i>${s.src[1]}</i></p>` : ''}`;
  // Where the camera stands for a step: beside the words, never under them.
  function aim(s, time) {
    const k = App.small ? 1 : (parseFloat(getComputedStyle(document.documentElement).fontSize) || 17) / 17,
      dx = App.small ? 0 : innerWidth * (s.id && W.get(s.id).g > 8 ? .21 : .14),
      drop = App.small ? innerHeight * .20 : 0,
      c = App.cams[s.view];
    if (s.place || s.bridge) {
      const p = W.D.places[s.place]?.xy, z = App.cams.map.home, L = W.LAND;
      App.flyTo(
        'map',
        p
          ? { x: p[0] - dx / (z * 5), y: p[1] + drop / (z * 5), z: z * 5 }
          : App.small
          ? { x: L.x, y: L.y + 28 * L.k + drop / z, z: z * .96 }
          : { x: L.x + 15 * L.k - dx / z, y: L.y, z: z * 1.12 },
        time,
      );
      return;
    }
    if (s.home || !s.id) {
      const h = App.homeOf('fan'), z = h.z * .92;
      if (s.view === 'fan' && !App.small) App.flyTo('fan', { x: h.x - innerWidth * .1 / z, y: h.y, z }, time);
      else App.goHome(s.view, time);
      return;
    }
    const n = W.get(s.id),
      p = W.pos[s.view][n.i],
      z = c.home * (s.zoom ?? (s.walk ? n.g < 4 ? 1.3 : Math.min(9, Math.max(2, .0125 / Math.max(.0004, n.gap))) : 4.6));
    App.flyTo(s.view, { x: p[0] - dx / z + (s.view === 'time' ? 60 * k / z : 0), y: p[1] + drop / z, z }, time);
  }
  function show(i) {
    const s = T.steps[i],
      back = i < step,
      first = $('tale').hidden,
      last = i === T.steps.length - 1,
      B = $('tale').querySelector('.body'),
      had = $('tale').contains(document.activeElement) || first,
      me = ++turn;
    step = i;
    const words = () => {
      if (me !== turn) return;
      B.innerHTML = say(s);
      B.classList.remove('out');
      $('say').textContent = B.querySelector('h2').textContent;
    };
    if (first) words();
    else {
      B.classList.add('out');
      setTimeout(words, 190);
    }
    const b = (d) => $('tale').querySelector(`[data-do=${d}]`), n = b('next');
    n.textContent = last ? (T.walk ? 'Un autre fil' : 'Récit suivant') : s.next ?? 'Suivant';
    n.title = last && !T.walk ? after().name : '';
    b('back').classList.toggle('off', !i);
    b('back').disabled = !i;
    b('act').hidden = !s.act;
    b('end').textContent = last ? 'Revenir à l’arbre' : 'Quitter';
    $('tale').querySelector('.steps').innerHTML = T.steps.length > 6
      ? `${i + 1} / ${T.steps.length}`
      : T.steps.map((_, j) => `<i class="${j === i ? 'on' : j < i ? 'past' : ''}"></i>`).join('');
    $('tale').hidden = false;
    if (had) n.focus({ preventScroll: true });
    const jump = App.view !== s.view;
    if (s.id) App.select(s.id, { bare: true, again: true, wait: jump ? 1.6 : .9, quiet: true, keep: s.keep && !first });
    else {
      Sound.hush();
      App.select(null, { quiet: true });
    }
    if (jump) App.setView(s.view, { quiet: true, home: true });
    aim(s, first ? 2.2 : 1.9);
    App.scene({ draw: s.draw ?? (() => {}), page: !!s.block, veil: s.veil ?? 0, block: !!s.block, hush: s.block ? 1 : 0, lone: s.bridge ? 1 : 0 });
    UI.route();
    if (Sound.on && !s.id) Sound.semi(back ? 7 : 12, .3);
  }
  const after = () => list[(list.indexOf(T) + 1) % list.length];
  function begin(t) {
    if (!on) before = App.sel?.id ?? null;
    const fresh = !on;
    on = true;
    T = t;
    step = 0;
    document.body.classList.add('telling');
    App.skip();
    UI.opened();
    $('zoom').inert = true;
    if (fresh) $('tale').hidden = true;
    show(0);
  }
  const start = (i) => begin(list[i]);
  // Any thread can be followed: one person at a time, from the oldest down to the children, in the words of their own records.
  function walk(id) {
    const o = W.get(id), steps = [];
    for (let n = o; n && n.g > 1; n = n.g === 2 ? null : W.byN.get(n.n >> 1)) {
      const p = n.p,
        k = p.birthplace ?? p.anchor?.place,
        y = W.first(p),
        m = p.media?.[0],
        text = p.text ? UI.fr(p.text) : UI.esc([p.job, k && UI.town(k)].filter(Boolean).join(', '));
      steps.push({
        view: 'fan',
        id: n.id,
        walk: true,
        keep: true,
        when: y ? `${p.birth?.approx ? '<small>vers</small> ' : ''}${y}` : '',
        title: UI.esc(UI.full(n)),
        text,
        src: m && [W.D.words?.record ?? 'Image d’archive', UI.fr(m.label)],
        act: m && (() => UI.records(p.media, 0)),
      });
    }
    steps.push({
      view: 'fan',
      id,
      home: true,
      keep: true,
      title: `${UI.of(UI.esc(o.short)).replace(/^d/, 'D')} ${UI.KIDS.to}, ${UI.words(o.g)} générations.`,
    });
    side = o.side;
    begin({ slug: `fil/${id}`, walk: true, steps });
  }
  const other = () => {
    const ends = W.nodes.filter((n) => n.kind === 'anc' && n.g > Math.min(5, W.G - 1) && !W.byN.has(2 * n.n) && !W.byN.has(2 * n.n + 1)),
      l = ends.filter((n) => n.side !== side);
    return (l.length ? l : ends)[Math.random() * (l.length || ends.length) | 0].id;
  };
  function leave() {
    if (!on) return;
    on = false;
    turn++;
    Sound.hush();
    document.body.classList.remove('telling');
    $('zoom').inert = false;
    $('tale').hidden = true;
    App.scene(null);
  }
  function stop(quiet) {
    if (!on) return;
    leave();
    const b = before;
    before = null;
    if (quiet) {
      App.select(null, { quiet: true });
      return;
    }
    if (b && b !== App.sel?.id || b && T.walk) App.select(b, { fly: true, again: true, mute: true });
    else {
      App.select(null, { quiet: true });
      App.goHome(App.view, 1.4);
    }
    UI.route();
    UI.moved();
    $('light').focus({ preventScroll: true });
  }
  const next = () => {
      if (step < T.steps.length - 1) show(step + 1);
      else if (T.walk) walk(other());
      else begin(after());
    },
    back = () => {
      if (step) show(step - 1);
    };
  $('tale').addEventListener('click', (e) => {
    const d = e.target.closest('[data-do]')?.dataset.do;
    if (d === 'next') next();
    else if (d === 'back') back();
    else if (d === 'end') stop();
    else if (d === 'act') T.steps[step].act();
  });
  return {
    list,
    letters,
    start,
    walk,
    stop,
    leave,
    next,
    back,
    reframe: () => {
      if (on) aim(T.steps[step], .5);
    },
    get on() {
      return on;
    },
    get slug() {
      return T.slug;
    },
    get step() {
      return step;
    },
  };
})();
