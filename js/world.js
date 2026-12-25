// The family as places in three worlds: a fan (generations), a map (kilometres) and a river of years.
// Everything about the people comes from window.DATA (see DATA.md); nothing here names anybody.
const World = (() => {
  const D = window.DATA, NOW = D.year, nodes = [], byId = new Map(), byN = new Map();
  const mix = (a, b, t) => a + (b - a) * t, generation = (n) => 32 - Math.clz32(n);
  const add = (o) => {
    o.i = nodes.length;
    nodes.push(o);
    byId.set(o.id, o);
    return o;
  };
  const get = (id) => byId.get(id);

  // Ancestors carry their Ahnentafel number: 2 and 3 are the couple at the heart of the fan, 2n is the father of n, 2n + 1 the mother.
  for (const p of [...D.people].sort((a, b) => a.n - b.n)) {
    const g = generation(p.n);
    byN.set(
      p.n,
      add({
        id: `A-${p.n}`,
        p,
        n: p.n,
        g,
        short: p.short,
        family: p.family,
        sex: p.n % 2 ? 'f' : 'm',
        side: (p.n >> (g - 2)) === 2 ? -1 : 1,
        kind: 'anc',
      }),
    );
  }
  const G = Math.max(...D.people.map((p) => generation(p.n))), ROOTS = [byN.get(2), byN.get(3)];

  // The living below the couple: their children, each with a partner if there is one, and the grandchildren, who are the arrival.
  const pivot = add({ id: 'pivot', g: 1, side: 0, kind: 'joint' }), KIDS = [], BRANCHES = [];
  const living = (q, g, role) =>
    add({ id: q.id, p: { ...q, living: true }, g, short: q.short, family: q.family, sex: q.sex, side: 0, kind: 'near', role });
  for (const b of D.branches) {
    const branch = {
      who: living(b, 1, 'branch'),
      partner: b.partner ? living(b.partner, 1, 'partner') : null,
      joint: add({ id: `joint-${b.id}`, g: 1, side: 0, kind: 'joint' }),
      kids: [],
    };
    for (const k of b.children) {
      const kid = living(k, 0, 'kid');
      branch.kids.push(kid);
      KIDS.push(kid);
    }
    for (const o of [branch.who, branch.partner, branch.joint, ...branch.kids]) if (o) o.branch = branch;
    BRANCHES.push(branch);
  }

  // Links always run from the younger end (f = 0) to the older end (f = 1).
  const links = [];
  const link = (a, b, o = {}) => {
    const l = { a, b, i: links.length, seed: (links.length * 1.7) % 6.28, ...o };
    links.push(l);
    b.up ??= l;
    return l;
  };
  for (const o of nodes) if (o.kind === 'anc') link(o.g === 2 ? pivot : byN.get(o.n >> 1), o, { side: o.side });
  for (const b of BRANCHES) {
    link(b.who, pivot, { down: 1 });
    link(b.joint, b.who, { down: 2 });
    if (b.partner) link(b.joint, b.partner, { down: 2, aside: true });
    for (const k of b.kids) link(k, b.joint, { down: 3 });
  }

  // ---- layouts
  // How far each generation stands from the centre. A shallow tree spreads over the whole fan, a deep one adds rings.
  const RINGS = [0, 0, .078, .180, .285, .380, .462, .532, .594, .648, .695, .737, .773, .805, .834];
  while (RINGS.length <= G) RINGS.push(RINGS.at(-1) + .026);
  const RAD = RINGS.map((r) => r * .834 / RINGS[Math.max(G, 5)]);
  const pos = { fan: [], map: [], time: [] }, ctrl = { fan: [], map: [], time: [] }, box = {}, open = [];
  let shape = {};
  const polar = (f, r) => [-Math.cos(Math.PI * f) * r * shape.rx, -Math.sin(Math.PI * f) * r * shape.ry];
  // fan: each line takes the room its own ancestors need, and stands in the middle of it.
  const ends = (n) => byN.has(n) ? Math.max(1, ends(2 * n) + ends(2 * n + 1)) : 0;
  function spread(n, a, b) {
    const o = byN.get(n);
    if (!o) return;
    o.at = (a + b) / 2;
    const f = ends(2 * n) ** .85, m = ends(2 * n + 1) ** .85;
    if (!f && !m) return;
    const inset = f && m ? 0 : (b - a) * .06, cut = a + inset + (b - a - 2 * inset) * f / (f + m);
    spread(2 * n, a + inset, cut);
    spread(2 * n + 1, cut, b - inset);
  }
  spread(2, .01, .49);
  spread(3, .51, .99);
  // The distance to the nearest neighbour of the same generation decides how large a name can be written.
  {
    const rows = {};
    for (const o of nodes) if (o.kind === 'anc') (rows[o.g] ??= []).push(o);
    for (const r of Object.values(rows)) {
      r.sort((a, b) => a.at - b.at);
      r.forEach((o, i) => {
        o.gap = Math.min(i ? o.at - r[i - 1].at : 1, i < r.length - 1 ? r[i + 1].at - o.at : 1);
      });
    }
  }
  // time: fathers above, mothers below, so that lines never cross. The couple's own row stands between its two halves.
  const rows = [];
  (function walk(n) {
    if (n > 1 && !byN.has(n)) return;
    walk(2 * n);
    rows.push(n === 1 ? pivot : byN.get(n));
    walk(2 * n + 1);
  })(1);
  const first = (p) => p.birth?.year ?? (p.attested?.length ? Math.min(...p.attested.map((a) => a.year)) : p.death?.year);
  const last = (p) => p.death?.year ?? (p.attested?.length ? Math.max(...p.attested.map((a) => a.year)) : null);
  const START = Math.floor((Math.min(...D.people.map((p) => first(p) ?? 9999)) - 5) / 10) * 10;
  // map: people of one place gather in a sunflower
  const towns = {};
  for (const o of nodes) {
    if (o.kind === 'anc' && !o.p.living) {
      const k = o.p.birthplace ?? o.p.anchor?.place;
      o.town = k ?? null;
      if (k) (towns[k] ??= { id: k, ...D.places[k], who: [] }).who.push(o);
    }
  }
  const lost = nodes.filter((o) => o.kind === 'anc' && !o.p.living && !o.town),
    offMap = nodes.filter((o) => o.kind === 'anc' && o.p.living && o.g > 2);
  // The land: its frame in kilometres, its middle, and a unit that keeps the living at the same distance whatever its size.
  const LAND = (() => {
    let f = D.map.frame;
    if (!f) {
      f = [1e9, 1e9, -1e9, -1e9];
      for (const l of [...D.map.coast, ...D.map.border]) {
        for (let i = 0; i < l.length; i += 2) f = [Math.min(f[0], l[i]), Math.min(f[1], l[i + 1]), Math.max(f[2], l[i]), Math.max(f[3], l[i + 1])];
      }
    }
    return { frame: f, x: (f[0] + f[2]) / 2, y: (f[1] + f[3]) / 2, k: (f[3] - f[1]) / 1115 };
  })();

  function layout(W, H) {
    const tall = W / H < .8;
    shape = { tall, rx: 1, ry: tall ? Math.min(1.9, H * .52 / (W * .5)) : 1 };
    const F = pos.fan,
      uy = tall ? 2.1 : 1,
      wide = BRANCHES.map((b) => Math.max(b.kids.length, b.partner ? 2.1 : 1.1)),
      total = wide.reduce((a, b) => a + b, 0),
      kg = Math.min(tall ? .325 : .150, 1.6 / total);
    shape.kg = kg;
    for (const o of nodes) if (o.kind === 'anc') F[o.i] = polar(o.at, RAD[o.g]);
    F[pivot.i] = [0, 0];
    let x = -total / 2;
    BRANCHES.forEach((b, j) => {
      const c = x + wide[j] / 2, inner = c > .05 ? -1 : 1, d = b.partner ? .55 * inner : 0;
      x += wide[j];
      F[b.who.i] = [(c + d) * kg, .092 * uy];
      if (b.partner) F[b.partner.i] = [(c - d) * kg, .092 * uy];
      F[b.joint.i] = [c * kg, .150 * uy];
      b.kids.forEach((k, i) => {
        F[k.i] = [(c + i - (b.kids.length - 1) / 2) * kg, .205 * uy];
      });
    });
    box.fan = [-.86, -.85 * shape.ry, .86, .245 * uy];

    const M = pos.map, { frame, k: q } = LAND;
    for (const t of Object.values(towns)) {
      t.who.sort((a, b) => a.g - b.g || a.n - b.n);
      t.who.forEach((o, i) => {
        const r = .36 * Math.sqrt(i + (t.who.length > 1 ? .4 : 0)), a = i * 2.39996 + 1;
        M[o.i] = [t.xy[0] + r * Math.cos(a), t.xy[1] + r * Math.sin(a)];
      });
    }
    // The living stand in the open dark, away from the coast: they are not on the map.
    const put = (o, a, b) => {
        if (o) M[o.i] = [a, b];
      },
      mid = (KIDS.length - 1) / 2,
      half = (BRANCHES.length - 1) / 2;
    if (!tall) {
      const X = frame[0], Y = LAND.y + 28 * q, step = Math.min(36, 260 / Math.max(1, KIDS.length)) * q;
      for (const o of ROOTS) if (o.p.living) put(o, X - 32 * q, Y + (o.n === 2 ? -58 : 58) * q);
      put(pivot, X - 100 * q, Y);
      KIDS.forEach((k, i) => put(k, X - 225 * q, Y + (i - mid) * step));
      BRANCHES.forEach((b, i) => {
        const y = Y + (i - half) * 70 * q;
        put(b.who, X - 148 * q, y);
        put(b.joint, X - 172 * q, y);
        put(b.partner, X - 172 * q, y);
      });
      [...offMap, ...lost].forEach((o, i) => put(o, X - 32 * q, Y + (155 + i * 34) * q));
      LAND.off = [X - 162 * q, Y + 130 * q];
      box.map = [X - 310 * q, frame[1], frame[2], frame[3]];
    } else {
      // On a phone the living stand under the map, where there is room.
      const Y = frame[3];
      for (const o of ROOTS) if (o.p.living) put(o, LAND.x + (o.n === 2 ? -100 : 100) * q, Y + 50 * q);
      put(pivot, LAND.x, Y + 100 * q);
      BRANCHES.forEach((b, i) => {
        const x = LAND.x + (i - half) * 260 * q;
        put(b.who, x, Y + 145 * q);
        put(b.joint, x, Y + 170 * q);
        put(b.partner, x, Y + 170 * q);
      });
      KIDS.forEach((k, i) => put(k, LAND.x + (i - mid) * Math.min(190, 900 / KIDS.length) * q, Y + 245 * q));
      [...offMap, ...lost].forEach((o, i) => put(o, frame[0] + 60 * q, Y - (20 * i + 20) * q));
      LAND.off = [LAND.x, Y + 310 * q];
      box.map = [frame[0], frame[1], frame[2], Y + 310 * q];
    }

    const T = pos.time, AX = tall ? .50 : 1.55, s = tall ? .5 : 1;
    shape.AX = AX;
    shape.year = (y) => (y - START) / (NOW - START) * AX;
    const Y = {};
    rows.forEach((o, i) => {
      Y[o.n ?? 1] = i / (rows.length - 1) - .5;
    });
    for (const o of rows.filter((r) => r.n).sort((a, b) => a.g - b.g)) {
      const y = first(o.p), at = y ? shape.year(y) : AX, child = o.g > 2 ? T[byN.get(o.n >> 1).i][0] : AX;
      o.late = !o.p.birth && at >= child;
      T[o.i] = [o.late ? child - .0035 * AX : at, Y[o.n]];
    }
    T[pivot.i] = [AX + .035 * s, Y[1]];
    BRANCHES.forEach((b, i) => {
      const y = Y[1] + (i - half) * .07;
      T[b.who.i] = [AX + .075 * s, y];
      T[b.joint.i] = [AX + .10 * s, y];
      if (b.partner) T[b.partner.i] = [AX + .10 * s, y];
    });
    KIDS.forEach((k, i) => {
      T[k.i] = [AX + .15 * s, Y[1] + (i - mid) * .042];
    });
    box.time = [-.01, -.52, AX + (tall ? .20 : .235), .52];
    T.life = rows.filter((o) => o.n && !o.p.living && last(o.p) && last(o.p) > first(o.p)).map((o) => ({
      o,
      y: Y[o.n],
      x0: Math.min(T[o.i][0], shape.year(first(o.p))),
      x1: shape.year(last(o.p)),
      sure: !!(o.p.birth && o.p.death),
    }));

    links.forEach((l, i) => {
      const { a, b } = l;
      let p = F[a.i], q = F[b.i];
      if (l.down) {
        const h = q[1] - p[1];
        ctrl.fan[i] = [...p, p[0], p[1] + h * .55, q[0], q[1] - h * .45, ...q];
      } else if (b.g === 2) ctrl.fan[i] = [...p, mix(p[0], q[0], .2), q[1] * .55, mix(p[0], q[0], .7), q[1] * .9, ...q];
      else {
        const fa = a.at, fb = b.at, ra = RAD[a.g], rb = RAD[b.g];
        ctrl.fan[i] = [...p, ...polar(mix(fa, fb, .80), mix(ra, rb, .30)), ...polar(fb, mix(ra, rb, .62)), ...q];
      }
      p = M[a.i];
      q = M[b.i];
      const dx = q[0] - p[0], dy = q[1] - p[1], w = .20;
      ctrl.map[i] = [...p, p[0] + dx * .3 - dy * w, p[1] + dy * .3 + dx * w, p[0] + dx * .7 - dy * w, p[1] + dy * .7 + dx * w, ...q];
      p = T[a.i];
      q = T[b.i];
      const bow = !l.down && p[0] - q[0] < .006 * AX ? .006 * AX : 0;
      ctrl.time[i] = l.down
        ? [...p, mix(p[0], q[0], .5), p[1], mix(p[0], q[0], .5), q[1], ...q]
        : [...p, mix(p[0], q[0], .22) - bow, p[1], mix(p[0], q[0], .30) - bow, q[1], ...q];
    });
    // Places still open: a thread that leaves and dissolves.
    open.length = 0;
    for (const o of nodes) {
      if (o.kind === 'anc' && o.g < G) {
        for (const m of [2 * o.n, 2 * o.n + 1]) {
          if (!byN.has(m)) {
            const f = o.at + (m & 1 ? 1 : -1) * Math.min(.25 / 2 ** (o.g - 1), .012 + .3 / 2 ** o.g), r0 = RAD[o.g], r1 = mix(r0, RAD[o.g + 1], .8);
            open.push({ o, c: [...F[o.i], ...polar(mix(o.at, f, .8), mix(r0, r1, .3)), ...polar(f, mix(r0, r1, .6)), ...polar(f, r1)] });
          }
        }
      }
    }
    return shape;
  }
  // The line a light follows from someone down to the last children: link → its rank on the way.
  function descent(o) {
    const m = new Map(),
      who = new Map([[o, 0]]),
      go = (l, d) => {
        if (l) {
          m.set(l, d);
          who.set(l.a, d + 1);
        }
      };
    let d = 0, len = 0;
    const between = (a, b) => links.find((l) => l.a === a && l.b === b),
      below = (u, k) => {
        for (const l of links) if (l.b === u) go(l, k);
      };
    if (o.kind === 'anc') {
      for (let x = o; x; x = x.g === 2 ? null : byN.get(x.n >> 1)) go(x.up, d++);
      for (const b of BRANCHES) {
        go(between(b.who, pivot), d);
        go(between(b.joint, b.who), d + 1);
        below(b.joint, d + 2);
      }
      len = d + 3;
    } else if (o.role !== 'kid') {
      go(between(o.branch.joint, o), 0);
      below(o.branch.joint, 1);
      len = 2;
    }
    return { links: m, who, len };
  }
  return {
    D,
    G,
    NOW,
    START,
    LAND,
    ROOTS,
    BRANCHES,
    KIDS,
    nodes,
    links,
    byN,
    get,
    layout,
    pos,
    ctrl,
    box,
    open,
    towns,
    lost,
    rows,
    first,
    last,
    descent,
    RAD,
    get shape() {
      return shape;
    },
  };
})();
