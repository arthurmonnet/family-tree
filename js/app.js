// One canvas, three views. Positions and threads are mixed on screen, so any view can become any other, at any moment.
const App = (() => {
  const GOLD = [1, .56, .185],
    IVORY = [1, .86, .64],
    PAPER = [.98, .90, .775],
    AMBER = [1, .78, .50],
    W0 = World,
    { nodes, links, pos, ctrl, box } = World,
    N = nodes.length,
    VIEWS = ['fan', 'map', 'time'];
  const $ = (id) => document.getElementById(id), cv = $('light'), tip = $('tip'), PIVOT = W0.get('pivot');
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
    mix = (a, b, t) => a + (b - a) * t,
    sm = (a, b, x) => {
      x = clamp((x - a) / (b - a));
      return x * x * (3 - 2 * x);
    };
  const inout = (x) => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2,
    outc = (x) => 1 - (1 - clamp(x)) ** 3,
    bell = (x, w) => Math.exp(-((x / w) ** 2)),
    smooth = (dt, tau) => 1 - Math.exp(-dt / tau);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 1,
    H = 1,
    S = 1,
    REM = 17,
    ratio = 1,
    U = 800,
    T = 0,
    view = 'fan',
    from = 'fan',
    blend = 1,
    birth = 0,
    ready = false,
    wake = 0,
    quality = 1;
  let sel = null,
    path = null,
    gone = null,
    dim = 0,
    hover = null,
    hoverPath = null,
    hoverTown = null,
    veil = 0,
    veilTo = 0,
    scene = null,
    sceneT = 0,
    ending = null,
    wave = -9,
    hush = 0,
    still = false,
    lone = 0,
    quiet = 0,
    calmBox = [0, 0, 0, 0],
    runner = null;
  const cams = { fan: cam(), map: cam(), time: cam() };
  function cam() {
    return { x: 0, y: 0, z: 1, home: 1, atHome: true, fly: null, aim: null, vx: 0, vy: 0, w: [0, 0, 0] };
  }
  const pad = { r: 0, v: 0, cx: 0, cy: 0 }, want = { r: 0 };
  const F = (n) => new Float32Array(n),
    sx = F(N),
    sy = F(N),
    ux = F(N),
    uy = F(N),
    seen = F(N),
    named = F(N),
    warm = F(N),
    en = F(N),
    warmL = F(links.length),
    last = F(links.length * 8),
    mv = { fan: 1, map: 0, time: 0 },
    walked = new Set();
  let zr = 1;
  // What was on screen when a change of view was interrupted: the next change starts from there.
  let snap = null;
  const SNAP = { x: F(N), y: F(N), ux: F(N), uy: F(N), l: F(links.length * 8), mv: {}, zr: 1 };
  const col = (s) => s < 0 ? GOLD : s > 0 ? IVORY : [1, .74, .44], small = () => W < 760, panel = () => small() ? 0 : 24.7 * REM;

  // ---- camera
  const area = (v) => small() ? { l: 6, r: 6, t: v === 'time' ? 100 : 74, b: 128 } : { l: 24, r: 24, t: (v === 'time' ? 140 : 84) * S, b: 78 * S };
  function home(v) {
    const a = area(v);
    let B = box[v];
    if (v === 'time' && !small()) {
      B = [B[0], B[1], W0.shape.AX + .152, B[3]];
      a.l += 80 * S;
      a.r += 96 * S;
    }
    const w = W - a.l - a.r - (small() ? 0 : want.r), h = H - a.t - a.b, z = Math.min(w / (B[2] - B[0]), h / (B[3] - B[1]));
    return { x: (B[0] + B[2]) / 2 + (a.r - a.l) / 2 / z, y: (B[1] + B[3]) / 2 + (a.b - a.t) / 2 / z, z };
  }
  const limits = (v) => {
    const h = cams[v].home;
    return [h * .7, v === 'map' ? 190 : v === 'time' ? h * 34 : h * 42];
  };
  function flyTo(v, to, time = 1.25) {
    const c = cams[v];
    to = { ...to, z: clamp(to.z, ...limits(v)) };
    c.vx = c.vy = 0;
    c.aim = null;
    c.atHome = !!to.home;
    UI.moved();
    hideTip();
    if (calm.matches) {
      Object.assign(c, { x: to.x, y: to.y, z: to.z, fly: null });
      wake = 1;
      return;
    }
    const far = Math.hypot(to.x - c.x, to.y - c.y) * Math.min(c.z, to.z) / Math.max(W, H), deep = Math.abs(Math.log(to.z / c.z));
    c.fly = {
      a: { x: c.x, y: c.y, z: c.z },
      b: to,
      v: [...c.w],
      t: 0,
      d: time * (1 + .35 * clamp(far, 0, 2)),
      lift: clamp(Math.log(1 + far) * 1.1, 0, 2.2),
    };
    wake = 1;
    if (v === view && blend >= 1 && time > .7 && (far > .35 || deep > .9)) {
      Sound.play('travel', {
        gain: clamp(.5 + .35 * far + .15 * deep, .5, 1),
        rate: clamp(1.5 / c.fly.d, .8, 1.25),
        pan: clamp((to.x - c.x) * c.z / W, -.5, .5),
      });
    }
  }
  const goHome = (v = view, time) => flyTo(v, { ...home(v), home: true }, time);
  function stepCam(v, dt) {
    const c = cams[v], x0 = c.x, y0 = c.y, z0 = c.z;
    if (c.fly) {
      // Leaves gently, settles softly, and keeps the speed it had when the choice changed on the way.
      const f = c.fly;
      f.t += dt / f.d;
      const t = clamp(f.t),
        e = 1 - (1 - t) ** 3 * (1 + 3 * t),
        slip = t * f.d * (1 - t) ** 3,
        lz = mix(Math.log(f.a.z), Math.log(f.b.z), e) - f.lift * Math.sin(Math.PI * e) ** 2 + f.v[2] * slip;
      c.z = Math.exp(lz);
      const k = f.b.z / f.a.z, u = Math.abs(Math.log(k)) < .02 ? e : (1 - k ** -e) / (1 - 1 / k);
      c.x = mix(f.a.x, f.b.x, u) + f.v[0] * slip;
      c.y = mix(f.a.y, f.b.y, u) + f.v[1] * slip;
      if (f.t >= 1) {
        Object.assign(c, { x: f.b.x, y: f.b.y, z: f.b.z });
        c.fly = null;
        recheck = true;
      }
      wake = .4;
    } else {
      if (c.aim) {
        const a = c.aim, wx = c.x + (a.px - pad.cx) / c.z, wy = c.y + (a.py - pad.cy) / c.z, d = Math.log(a.z / c.z);
        c.z = Math.abs(d) < .0006 ? a.z : c.z * Math.exp(d * smooth(dt, a.tau));
        c.x = wx - (a.px - pad.cx) / c.z;
        c.y = wy - (a.py - pad.cy) / c.z;
        if (c.z === a.z) {
          c.aim = null;
          recheck = true;
        }
        wake = .4;
      }
      if (Math.abs(c.vx) + Math.abs(c.vy) > 4) {
        c.x -= c.vx * dt / c.z;
        c.y -= c.vy * dt / c.z;
        const [ox, oy] = over(v), k = Math.exp(-dt * 4.2);
        c.vx *= ox ? k ** 5 : k;
        c.vy *= oy ? k ** 5 : k;
        wake = .3;
      }
      // Past the edge it leans back, without a wall.
      if (!pts.size) {
        const [ox, oy] = over(v);
        if (ox || oy) {
          const k = smooth(dt, .13);
          c.x -= ox * k;
          c.y -= oy * k;
          if (Math.hypot(ox, oy) * c.z > .3) wake = .3;
        }
      }
    }
    if (dt > 0) {
      c.w[0] = (c.x - x0) / dt;
      c.w[1] = (c.y - y0) / dt;
      c.w[2] = Math.log(c.z / z0) / dt;
    }
  }
  function over(v) {
    const c = cams[v], B = box[v], m = Math.min(W, H) * .3 / c.z;
    return [c.x - clamp(c.x, B[0] - m, B[2] + m), c.y - clamp(c.y, B[1] - m, B[3] + m)];
  }
  const X = (c, x) => pad.cx + (x - c.x) * c.z, Yy = (c, y) => pad.cy + (y - c.y) * c.z;
  function zoomAt(px, py, k, tau = .075) {
    const c = cams[view], z = clamp((c.aim?.z ?? c.z) * k, ...limits(view));
    c.fly = null;
    c.vx = c.vy = 0;
    c.atHome = false;
    c.aim = { z, px, py, tau: calm.matches ? .0001 : tau };
    wake = .5;
    hideTip();
  }
  function zoomSoft(x, y, k) {
    const c = cams[view], q = c.fly?.b ?? c, z = clamp(q.z * k, ...limits(view)), wx = q.x + (x - pad.cx) / q.z, wy = q.y + (y - pad.cy) / q.z;
    flyTo(view, { x: wx - (x - pad.cx) / z, y: wy - (y - pad.cy) / z, z }, .6);
    UI.moved();
  }

  // ---- size
  function sharp() {
    ratio = Math.min(devicePixelRatio || 1, 2) * quality;
    Light.resize(W, H, ratio);
    wake = 1;
  }
  function resize() {
    W = innerWidth;
    H = innerHeight;
    REM = parseFloat(getComputedStyle(document.documentElement).fontSize) || 17;
    S = small() ? 1 : clamp(REM / 17, 1, 1.4);
    U = clamp(Math.min(W * 1.15, H), 520, 1500);
    sharp();
    W0.layout(W, H);
    if (want.r) want.r = panel();
    for (const v of VIEWS) {
      const c = cams[v], h = home(v), k = h.z / c.home;
      c.home = h.z;
      if (c.atHome) {
        if (c.fly) c.fly.b = { ...h, home: true };
        else Object.assign(c, h);
      } else {
        c.z *= k;
        if (c.fly) {
          c.fly.a.z *= k;
          c.fly.b.z *= k;
        }
      }
      c.aim = null;
    }
    wake = 1;
  }
  const settle = () => {
    if (Opening.on) Opening.end();
    birth = 99;
  };

  // ---- choices
  function select(id, o = {}) {
    const n = id ? W0.get(id) : null;
    if (n === sel && !o.again && !(n === null && UI.placed)) return;
    hideTip();
    settle();
    Sound.hush();
    const had = sel;
    const next = n && n.kind !== 'joint' ? n : null, keep = o.keep && path && next && path.who.has(next);
    if (path && !path.all && !keep) gone = { links: path.links, who: path.who, t: T, t0: path.t0, dt: path.dt };
    sel = next;
    if (!sel) {
      path = null;
      UI.card(null);
      want.r = 0;
      if (cams[view].atHome) goHome(view, .9);
      wake = 2;
      if (had && !o.quiet) Sound.play('release');
      o.quiet || UI.route(o.replace);
      return;
    }
    want.r = o.bare ? 0 : panel();
    UI.card(o.bare ? null : sel);
    if (keep) {
      if (had?.up?.a === sel || had?.g === 2 && sel.g < 2) {
        runner = { l: had.up, t: T + .1 };
        walked.add(had.up);
      }
    } else {
      const all = sel.role === 'kid' || sel.role === 'branch';
      path = W0.descent(sel);
      path.t0 = T + (o.wait ?? .15);
      path.all = all;
      path.dt = clamp(2.6 / Math.max(6, path.len), .11, .20);
      if (!o.mute) Sound.play('touch', { pick: Math.min(2, Math.floor((sel.g ?? 0) / 5)), pan: (sx[sel.i] / W - .5) * .8 });
      if (all) {
        wave = T + .1;
        if (Sound.on) { for (let g = 0; g <= W0.G; g++) Sound.step(g, .30 - .012 * g, .1 + g * .13, 0); }
      } else if (Sound.on && !o.mute) {
        const g0 = sel.kind === 'near' ? 1 : sel.g;
        for (let g = g0, k = 0; g >= 0; g--, k++) {
          Sound.step(g, g === 0 || k === 0 ? .42 : .26, (o.wait ?? .15) + k * path.dt, (g % 2 ? 1 : -1) * .25);
        }
      }
    }
    o.quiet || UI.route(o.replace);
    wake = 5;
    if (o.fly) focus(sel, o);
    else if (o.bare) return;
    else if (cams[view].atHome && !small()) goHome(view, .9);
    else {
      const c = cams[view], q = c.fly?.b ?? c, s = pos[view][sel.i], r = W - want.r, x = r / 2 + (s[0] - q.x) * q.z, y = H / 2 + (s[1] - q.y) * q.z;
      if (x < 30 || x > r - 30 || y < 70 || y > H - 90 || (small() && y > H * .42)) focus(sel, { keep: true });
    }
  }
  // Where the camera should stand for someone: close to them in the fan, wide enough to hold the life and the line in the two others.
  function frameFor(n, v, o = {}) {
    if (n.kind === 'near') return { ...home(v), home: true };
    const p = pos[v][n.i], c = cams[v];
    if (o.z) return { x: p[0], y: p[1], z: o.z };
    if (v === 'fan' && !o.keep && (n.gap ?? 1) > .0074) return { ...home(v), home: true };
    if (v === 'fan') {
      return { x: p[0], y: p[1], z: o.keep ? (c.fly?.b ?? c).z : Math.max(c.z, c.home * clamp(.0125 / Math.max(.0004, n.gap ?? .2), 1.7, 16)) };
    }
    if (v === 'time' && n.g <= 3) return { ...home(v), home: true };
    const fw = W - want.r - 150 * S, fh = H - 230 * S;
    let B, hi;
    if (v === 'time') {
      const yr = 12 / (W0.NOW - W0.START) * W0.shape.AX,
        l = pos.time.life.find((q) => q.o === n),
        a = n.up.a.kind === 'joint' ? PIVOT : n.up.a,
        b = a.up && a.kind === 'anc' ? a.up.a : PIVOT,
        ys = [n, a, b].map((q) => pos.time[q.i][1]);
      B = [p[0] - yr, Math.min(...ys), Math.max(l?.x1 ?? p[0], pos.time[b.i][0]) + yr * 1.8, Math.max(...ys)];
      hi = c.home * 4;
    } else {
      if (!n.town) return { ...home(v), home: true };
      B = [...W0.towns[n.town].xy, ...W0.towns[n.town].xy];
      for (const m of path?.who.keys() ?? []) {
        if (!m.town) continue;
        const a = W0.towns[m.town].xy, C = [Math.min(B[0], a[0]), Math.min(B[1], a[1]), Math.max(B[2], a[0]), Math.max(B[3], a[1])];
        if (Math.max(C[2] - C[0], C[3] - C[1]) < 60) B = C;
      }
      hi = Math.max(B[2] - B[0], B[3] - B[1]) < 25 ? 22 : 14;
    }
    // On the map the person stays near the middle, whatever the line does around them.
    if (v === 'map') {
      const z = clamp(Math.min(fw / Math.max(1e-6, B[2] - B[0]), fh / Math.max(1e-6, B[3] - B[1])), c.home, hi),
        dx = .10 * (W - want.r) / z,
        dy = (H / 2 - 150 * S) / z;
      return { x: clamp((B[0] + B[2]) / 2, p[0] - dx, p[0] + dx), y: clamp((B[1] + B[3]) / 2, p[1] - dy, p[1] + dy), z };
    }
    return {
      x: (B[0] + B[2]) / 2,
      y: (B[1] + B[3]) / 2,
      z: clamp(Math.min(fw / Math.max(1e-6, B[2] - B[0]), fh / Math.max(1e-6, B[3] - B[1])), c.home, hi),
    };
  }
  function focus(n, o = {}) {
    const to = frameFor(n, view, o);
    if (small() && !o.bare) to.y += H * .2 / to.z;
    flyTo(view, to, o.time ?? 1.35);
  }
  function setView(v, o = {}) {
    if (v === view) return;
    const cut = blend < 1 && !calm.matches;
    if (cut) {
      SNAP.x.set(sx);
      SNAP.y.set(sy);
      SNAP.ux.set(ux);
      SNAP.uy.set(uy);
      SNAP.l.set(last);
      SNAP.mv = { ...mv };
      SNAP.zr = zr;
    }
    snap = cut ? SNAP : null;
    const wide = cams[view].atHome;
    from = view;
    view = v;
    blend = calm.matches ? 1 : 0;
    settle();
    hideTip();
    if (UI.placed && v !== 'map') {
      UI.card(null);
      want.r = 0;
    }
    const c = cams[v], to = sel?.kind === 'anc' && !o.home && !wide ? frameFor(sel, v, o) : { ...home(v), home: true };
    if (!o.keepCam) {
      if (mv[v] > .02) flyTo(v, to, 1);
      else Object.assign(c, { x: to.x, y: to.y, z: to.z, atHome: !!to.home, fly: null, aim: null, vx: 0, vy: 0, w: [0, 0, 0] });
    }
    UI.view(v);
    o.quiet || UI.route();
    wake = 3;
    Sound.play('view-' + v);
    if (Sound.on) Sound.semi({ fan: 12, map: 7, time: 14 }[v], .26, .2);
  }

  // ---- one frame
  const P8 = F(8), boxes = [], labelHit = [];
  const free = (x0, y0, x1, y1) => {
    for (const b of boxes) if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return false;
    boxes.push([x0, y0, x1, y1]);
    return true;
  };
  const under = (y) => mix(.0, 1, sm(34 * S, 92 * S, y)), seenAt = (x) => pad.r > 2 ? 1 - sm(W - pad.r - 40, W - pad.r + 10, x) : 1; // letters end where a panel begins
  function frame(dt) {
    T += dt;
    const t = still ? 0 : T;
    if (Opening.on) birth = Opening.birth();
    wake = Math.max(0, wake - dt);
    for (const v of VIEWS) stepCam(v, dt);
    if (blend < 1) {
      blend = Math.min(1, blend + dt / (snap ? 1.5 : 2.1));
      wake = .3;
      if (blend >= 1) {
        snap = null;
        recheck = true;
      }
    }
    {
      const a = 100 * (want.r - pad.r) - 20 * pad.v;
      pad.v += a * dt;
      pad.r += pad.v * dt;
      if (calm.matches || Math.abs(want.r - pad.r) + Math.abs(pad.v) * .05 < .2) {
        pad.r = want.r;
        pad.v = 0;
      } else wake = .3;
      pad.cx = (W - pad.r) / 2;
      pad.cy = H / 2;
    }
    dim += ((path && !path.all ? 1 : 0) - dim) * smooth(dt, .35);
    veil += (veilTo - veil) * smooth(dt, .45);
    hush += ((scene?.hush ?? 0) - hush) * smooth(dt, .4);
    lone += ((scene?.lone ?? 0) - lone) * smooth(dt, .4);
    if (gone && T - gone.t > 1.3) gone = null;
    const words = scene ? $('tale') : view === 'map' && !cams.map.atHome ? $('hint') : null;
    quiet += ((words ? 1 : 0) - quiet) * smooth(dt, .3);
    if (words) {
      const r = words.getBoundingClientRect();
      calmBox = [r.left, r.top + (small() ? 34 : 0), r.right + (small() ? 0 : 10), H];
    }
    const A = cams[from], B = cams[view], moving = blend < 1, s1 = sm(0, 1, blend);
    for (const v of VIEWS) mv[v] = moving ? (snap ? snap.mv[v] : +(v === from)) * (1 - s1) + (v === view ? s1 : 0) : +(v === view);
    zr = moving ? mix(snap ? snap.zr : A.z / A.home, B.z / B.home, blend) : B.z / B.home;
    const zf = clamp(zr ** .34, .8, mix(2.7, 2.0, mv.map)), show0 = 1 - veil, show = show0 * (1 - lone);
    Light.begin();
    boxes.length = labelHit.length = 0;
    if (!small()) boxes.push([W - pad.r - (cams[view].atHome ? 130 : 215) * S, H - 60 * S, W, H]);
    const ages = (g) => birth >= 99 ? 1 : outc((birth - .9 - .27 * g) / .95),
      born = (a, b) => birth >= 99 ? 1 : sm(a, b, birth),
      near = born(5.2, 6.6),
      reach = (d) => birth >= 99 ? 1 : outc((birth - 3.75 - d * .55) / .6),
      swell = birth >= 99 ? 1 : 1 + 1.7 * bell(birth - 6.15, .38),
      eg = (g) => inout(clamp(blend * 1.45 - .45 * (W0.G - g) / W0.G));

    // positions: every light at its own pace, the chosen line as one cord
    const PA = pos[from], PB = pos[view], cord = path && !path.all ? eg(6) : 0, slip = snap ? .18 * (1 - Math.exp(-blend * 1.5 / .18)) : 0;
    for (let i = 0; i < N; i++) {
      const n = nodes[i], b = PB[i];
      let x = X(B, b[0]), y = Yy(B, b[1]);
      if (moving) {
        const e = en[i] = cord && path.who.has(n) ? cord : eg(n.g),
          a = PA[i],
          ax = snap ? snap.x[i] + snap.ux[i] * slip : X(A, a[0]),
          ay = snap ? snap.y[i] + snap.uy[i] * slip : Yy(A, a[1]);
        x = mix(ax, x, e);
        y = mix(ay, y, e);
        if (dt > 0) {
          ux[i] = (x - sx[i]) / dt;
          uy[i] = (y - sy[i]) / dt;
        }
      }
      sx[i] = x;
      sy[i] = y;
    }
    const px = sx[PIVOT.i], py = sy[PIVOT.i];
    let opening = null;
    if (Opening.on) {
      opening = Opening.draw(dt, { W, H, U, S, time: T, GOLD, PAPER, pivot: [px, py], cam: [B.x, B.y, B.z, pad.cx], mouse: [mx, my] });
      wake = 1;
    }

    // rings, open places
    const f = mv.fan * show;
    if (f > .02) {
      const c = cams.fan, s = W0.shape, Kp = .5523;
      for (let g = 2; g <= W0.G; g++) {
        const r = W0.RAD[g], i = .062 * f * born(.9 + .27 * g, 1.7 + .27 * g) * (1 - .4 * dim), rx = r * s.rx, ry = r * s.ry;
        for (const d of [-1, 1]) {
          P8.set([X(c, d * rx), Yy(c, 0), X(c, d * rx), Yy(c, -ry * Kp), X(c, d * rx * Kp), Yy(c, -ry), X(c, 0), Yy(c, -ry)]);
          Light.thread(2, P8, 1, .72, .42, i, .8, 0, 1, 0);
        }
      }
      const o0 = .24 * f * born(5, 6.5) * (1 - .7 * dim) * (!moving ? 1 : view === 'fan' ? sm(.80, 1, blend) : 1 - sm(0, .16, blend));
      if (o0 > .01) {
        for (const { o, c: q } of W0.open) {
          if (Math.abs(sx[o.i] - W / 2) > W || Math.abs(sy[o.i] - H / 2) > H) continue;
          for (let k = 0; k < 8; k += 2) {
            P8[k] = X(c, q[k]);
            P8[k + 1] = Yy(c, q[k + 1]);
          }
          const k = col(o.side);
          Light.thread(false, P8, k[0], k[1], k[2], o0 * (o.g > 8 ? .7 : 1), .7 * Math.sqrt(zf), 0, 1, 0, 0);
        }
      }
    }
    if (mv.time > .02) years(cams.time, mv.time * show);

    // threads
    const CA = ctrl[from],
      CB = ctrl[view],
      seg = T - (path?.t0 ?? 0),
      wv = T - wave,
      axis = 128 * S,
      clear = (y) => mv.time > .5 ? sm(axis - 26, axis + 4, y) : 1;
    const base = mv.fan * .85 + mv.map * mix(.52, .15, sm(1, 24, cams.map.z)) + mv.time * .34,
      ww = (.00108 * mv.fan + .00085 * mv.map + .00072 * mv.time) * U * zf,
      tuck = 26 * S * mv.fan,
      kh = smooth(dt, .07),
      kl = smooth(dt, .20);
    for (let j = 0; j < links.length; j++) {
      const l = links[j], { a, b } = l, qb = CB[j], qa = CA[j], j8 = j * 8;
      for (let k = 0; k < 8; k += 2) {
        let x = X(B, qb[k]), y = Yy(B, qb[k + 1]);
        if (moving) {
          const e = en[(k < 4 ? a : b).i];
          x = mix(snap ? snap.l[j8 + k] + snap.ux[(k < 4 ? a : b).i] * slip : X(A, qa[k]), x, e);
          y = mix(snap ? snap.l[j8 + k + 1] + snap.uy[(k < 4 ? a : b).i] * slip : Yy(A, qa[k + 1]), y, e);
        }
        P8[k] = last[j8 + k] = x;
        P8[k + 1] = last[j8 + k + 1] = y;
      }
      const goal = hoverPath && !path && hoverPath.links.has(l) || hoverTown && local(l.b) ? 1 : 0;
      warmL[j] += (goal - warmL[j]) * (goal ? kh : kl);
      if (l.aside && mv.fan < .02) continue;
      if (l.down === 2) {
        P8[7] += tuck;
        P8[5] += tuck * .5;
      }
      const x0 = Math.min(P8[0], P8[2], P8[4], P8[6]),
        x1 = Math.max(P8[0], P8[2], P8[4], P8[6]),
        y0 = Math.min(P8[1], P8[3], P8[5], P8[7]),
        y1 = Math.max(P8[1], P8[3], P8[5], P8[7]);
      if (x1 < -30 || x0 > W + 30 || y1 < -30 || y0 > H + 30) continue;
      const g = b.g, grow = l.down ? reach(l.down) : ages(g), on = path?.links.get(l), was = gone?.links.get(l);
      if (grow <= 0) continue;
      let i = base * (l.down && mv.fan < .5 ? near : 1) * show * (b.weak ? .55 : 1) * mix(1, g < 7 ? 1 : g < 10 ? .80 : .60, mv.fan) *
          mix(1, g < 5 ? 1.25 : g < 8 ? .85 : .52, mv.time) * clear((P8[1] + P8[7]) / 2),
        front = 2,
        gain = 0,
        pulse = -9,
        w = (l.down ? 1.1 : g < 6 ? 1 : g < 9 ? .84 : .70) * ww;
      if (l.down && grow < 1) {
        for (let k = 0; k < 4; k += 2) {
          const u = P8[k], v = P8[k + 1];
          P8[k] = P8[6 - k];
          P8[k + 1] = P8[7 - k];
          P8[6 - k] = u;
          P8[7 - k] = v;
        }
      }
      const c = l.down ? col(0) : col(l.side), hi = mix(1.7, 4, mv.map);
      if (on !== undefined) {
        const u = (seg - on * path.dt) / path.dt;
        front = 1.1 - 1.2 * clamp(u);
        gain = hi;
        pulse = u > -.2 && u < 1.6 ? 1 - u : -9;
        if (u > 0) w *= 1 + .35 * clamp(u);
        i *= mix(1, mix(.30, 1, clamp(u)), dim);
        if (runner?.l === l) {
          const q = (T - runner.t) / .8;
          if (q < 1.4) pulse = 1 - q;
        }
      } else {
        const k = was !== undefined && gone.t > gone.t0 + was * gone.dt ? 1 - sm(0, .45, T - gone.t - .035 * was) : 0;
        i *= mix(1 - .80 * dim, 1, k);
        if (k > 0) {
          front = -.1;
          gain = hi * k;
          w *= 1 + .35 * k;
        }
      }
      if (mv.map > .5 && on === undefined && a.town !== b.town) i *= mix(1, .4, sm(40, 80, cams.map.z));
      if (path?.all && wv < 4) i *= 1 + 1.6 * bell(wv - (l.down ? .15 : .35 + g * .13), .22);
      i *= (1 + 1.2 * warmL[j]) * (walked.has(l) ? 1.22 : 1);
      const len = Math.hypot(P8[6] - P8[0], P8[7] - P8[1]);
      Light.thread(
        true,
        P8,
        c[0],
        c[1],
        c[2],
        i,
        w,
        Math.min(6.5 * S, len * .055) * mix(1, .5, mv.time),
        grow,
        l.seed,
        l.down === 2 && grow >= 1 ? 1 - mv.fan : 1,
        front,
        gain,
        pulse,
      );
    }
    // lives: from the first record to the last, each drawn once its person has arrived
    if (mv.time > .02) {
      const c = cams.time,
        come = !moving ? 1 : view === 'time' ? sm(.55, .97, blend) : 1 - sm(0, .30, blend),
        k = mv.time * show * (view === 'time' ? 1 : come);
      for (const l of pos.time.life) {
        const y = Yy(c, l.y);
        if (y < -5 || y > H + 5) continue;
        const on = path?.who.has(l.o),
          me = l.o === hover,
          i = k * clear(y) * (l.sure ? .34 : .17) * (l.o.g < 5 ? 1.2 : l.o.g < 8 ? .85 : .55) * (on ? 2.6 : (1 - .75 * dim) * (me ? 2.4 : 1)),
          q = col(l.o.side),
          x0 = X(c, l.x0),
          x1 = X(c, l.x1),
          head = view === 'time' ? come : 1;
        Light.line(x0, y, x1, y, q, i, ww * (l.sure ? 1.1 : .8), l.sure ? 1 : .2, head);
        if (l.sure && head > .98) Light.dot(x1, y, 3 * Math.sqrt(zf), i * 3, q);
      }
    }

    // people
    const spread = cams.map.z * .6, apart = sm(3, 18, spread);
    for (let i = 0; i < N; i++) {
      const n = nodes[i];
      if (n.kind === 'joint') {
        seen[i] = 0;
        if (n === PIVOT) {
          const k = born(.15, 1.1) * (birth >= 99 ? 1 : 1 + 1.2 * bell(birth - .9, .5)) * show * (1 - .55 * dim);
          Light.jewel(sx[i], sy[i], U * (.95 * mv.fan + .3 * mv.map + .34 * mv.time), k * mix(.4, .85, mv.fan), [1, .80, .54]);
        }
        continue;
      }
      const aside = n.role === 'partner',
        a = n.kind === 'near' ? (n.g === 0 ? born(5.8, 6.2) : aside ? born(5.6, 6.4) * mv.fan : born(4.6, 5.1)) : clamp(ages(n.g) * 1.4 - .4),
        x = sx[i],
        y = sy[i];
      seen[i] = a * show * clear(y);
      if (seen[i] < .01 || x < -80 || x > W + 80 || y < -80 || y > H + 80) continue;
      const on = path?.who.has(n), kid = n.g === 0, me = n === sel || n === hover, glow = me || hoverTown && local(n);
      warm[i] += ((glow ? 1 : 0) - warm[i]) * smooth(dt, .12);
      const crowd = n.town ? mix(W0.towns[n.town].who.length ** -.62, 1, apart) : 1,
        reached = on && path ? sm(-.2, .6, seg / path.dt - path.who.get(n)) : 0,
        room = n.kind === 'anc' ? n.gap * Math.PI * W0.RAD[n.g] * cams.fan.z : 99,
        air = mix(.30, 1, sm(5, 30, room)),
        left = !on && gone?.who.has(n) ? 1 - sm(0, .45, T - gone.t - .035 * gone.who.get(n)) : 0;
      let s = mv.fan * (kid ? .52 : n.g < 4 ? .60 : n.g < 6 ? .46 : n.g < 9 ? .34 : .28) + mv.map * .30 + mv.time * (n.g < 5 ? .26 : .17),
        k = seen[i] * (mv.fan * .85 * air + mv.map * .95 * crowd + mv.time * (n.g < 4 ? .8 : n.g < 7 ? .55 : .36) * (n.late ? .55 : 1)) *
          (n.weak ? .6 : 1);
      if (path && !path.all || left) k *= on ? mix(.5, 1.25, reached) : mix(1 - .80 * dim, 1.25, left);
      if (on) k = Math.max(k, .5 * reached * seen[i]);
      if (path?.all && wv < 4) k *= 1 + 1.6 * bell(wv - (.3 + n.g * .13), .2);
      if (hoverTown && !glow && n.town) k *= .7;
      s *= U * Math.sqrt(zf) * (1 + .45 * warm[i]);
      k *= 1 + .5 * warm[i];
      const c = kid ? AMBER : col(n.side), act = mv.map > .5 && n.town && !n.p.birthplace;
      if (act) {
        const q = sm(12, 20, spread);
        k *= mix(.62, .34, q);
        if (q > 0 && k > .02) {
          const r = 7 * S, i1 = 1.5 * k * q;
          Light.sprite(x, y, r, r, i1 * c[0], i1 * c[1], i1 * c[2], 1, 4);
        }
      }
      Light.jewel(x, y, s, k, c);
      if (kid && swell > 1.01) Light.jewel(x, y, s * 1.6, k * (swell - 1) * .6, c);
      if (n === sel) {
        const r = (15 + 1.2 * Math.sin(t * 2.2)) * S;
        Light.sprite(x, y, r, r, .7 * c[0] * show, .7 * c[1] * show, .7 * c[2] * show, 1, 4);
      }
    }
    names(dt, show);
    if (mv.map > .02) townNames(dt, mv.map * show);
    dust(t, (1 - .3 * veil) * born(3, 6.5));

    // the warm pool follows what matters, and never leaves the picture
    const right = W - pad.r;
    let pool = [clamp(px, W * .12, right * .88), clamp(py - U * .12, H * .2, H * .85), .62, .60 * near + .4 * born(0, 1.5)];
    if (mv.map > .01) {
      const c = cams.map, q = [clamp(X(c, W0.LAND.x), W * .12, right * .88), clamp(Yy(c, W0.LAND.y), H * .2, H * .85), .66, .72];
      pool = pool.map((v, i) => mix(v, q[i], mv.map));
    }
    if (sel) {
      const q = .85 * dim;
      pool[0] = mix(pool[0], clamp(sx[sel.i], W * .12, right * .88), q);
      pool[1] = mix(pool[1], clamp(sy[sel.i], H * .2, H * .85), q);
      pool[3] = mix(pool[3], .95, q);
    }
    if (opening && birth < 2) {
      const b = sm(0, 2, birth), q = [W / 2, H * .40, .55, .62 * opening.seen];
      pool = pool.map((v, i) => mix(q[i], v, b));
    }
    const E = { W, H, U, S, sx, sy, pool, cams, X, Y: Yy, sm, mix, clamp, outc, inout, bell, GOLD, IVORY, PAPER, col, show, small: small(), S },
      over0 = ending ? sm(0, .5, ending.out) : 1;
    if (ending) {
      ending.out += dt;
      ending.t += dt;
      wake = 1;
      Light.fade(1 - over0);
      ending.s.draw(ending.t, { ...E, leaving: true });
      Light.fade(1);
      if (ending.out >= .5) ending = null;
    }
    if (scene) {
      sceneT += dt;
      wake = 1;
      if (scene.page && over0 < 1) Light.fade(over0);
      scene.draw(sceneT, E);
      Light.fade(1);
    }
    const m = cams.map,
      mi = mv.map * show0 * (1 - .35 * dim),
      map = mv.map > .02
        ? {
          mid: [m.x, m.y],
          off: [pad.cx, pad.cy],
          scale: m.z,
          sets: [
            ['coast', 1, [1, .72, .42], .30 * mi],
            ['border', .8, GOLD, .13 * mi],
            ['rivers', .8, IVORY, .085 * mi * (1 - .8 * sm(6, 18, m.z))],
            ...W0.D.map.waters.map((_, i) => ['sea' + i, .7, [1, .66, .34], (.095 - .014 * i) * mi]),
          ],
        }
        : null;
    pool[3] *= .62;
    Light.end({ time: t, pool, drift: [(B.x * .02) % 5, (B.y * .02) % 5], exposure: 1, map, grain: opening, calm: calmBox, hush: quiet });
    if (recheck && !moving && !B.fly) {
      recheck = false;
      if (over1 && !pts.size && !scene?.block && !Opening.on) point(mx, my);
    }
  }

  // ---- letters on the canvas
  // Only test life lines and bends near the label. Reuse each horizontal strip's storage.
  const strips = [];
  function reserve(x0, y0, x1, y1) {
    for (let i = Math.max(0, y0 >> 5), last = Math.min(H, y1) >> 5; i <= last; i++) (strips[i] ??= []).push(x0, y0, x1, y1);
  }
  function fitsTime(x0, y0, x1, y1) {
    for (let i = y0 >> 5; i <= y1 >> 5; i++) {
      const b = strips[i];
      if (!b) continue;
      for (let k = 0; k < b.length; k += 4) if (x0 < b[k + 2] && x1 > b[k] && y0 < b[k + 3] && y1 > b[k + 1]) return false;
    }
    return free(x0, y0, x1, y1);
  }
  const clear = (x0, y0, x1, y1) =>
    free(x0, y0, x1, y1) && !pos.time.life.some((l) => {
      const y = Yy(cams.time, l.y);
      return y > y0 && y < y1 && X(cams.time, l.x0) < x1 && X(cams.time, l.x1) > x0;
    });
  function names(dt, show) {
    const old = blend < .28 && blend < 1,
      v = old ? from : view,
      fan = v === 'fan',
      c = cams[v],
      strong = path && !path.all,
      settled = blend >= 1 ? 1 : old ? 0 : sm(.72, 1, blend),
      kq = smooth(dt, old ? .07 : .16);
    let count = 0;
    grid.clear();
    later.length = 0;
    if (names.v !== v) {
      names.v = v;
      named.fill(0);
    }
    if (old && snap && !(snap.mv[v] > .75)) {
      named.fill(0);
      return;
    }
    const order = names.order ??= [...nodes].filter((n) => n.kind !== 'joint').sort((a, b) => a.g - b.g || a.at - b.at),
      eldest = names.eldest ??= nodes.filter((n) => n.kind === 'anc' && n.p.birth).sort((a, b) => a.p.birth.year - b.p.birth.year)[0],
      zoom = c.z / c.home,
      budget = 26 * zoom ** 1.4,
      fit = small() ? 1 : clamp(W0.shape.kg * c.z / (90 * S), .72, 1);
    if (v === 'time') {
      for (const b of strips) if (b) b.length = 0;
      for (const l of pos.time.life) {
        const y = Yy(c, l.y), x0 = X(c, l.x0), x1 = X(c, l.x1);
        if (y > 0 && y < H && x1 > 0 && x0 < W) reserve(x0, y - 1.5, x1, y + 1.5);
      }
      // Leave room for the bend towards a child as well as the straight life line.
      for (const l of links) {
        if (l.down || l.b.g > 8 && !path?.links.has(l)) continue;
        const q = ctrl.time[l.i];
        let x = X(c, q[0]), y = Yy(c, q[1]);
        const end = Yy(c, q[7]);
        if (x < 0 || X(c, q[6]) > W || Math.min(y, end) > H || Math.max(y, end) < 0) continue;
        const steps = clamp(Math.ceil(Math.abs(y - end) / 5), 1, 24);
        for (let j = 1; j <= steps; j++) {
          const t = j / steps,
            u = 1 - t,
            px = X(c, u * u * u * q[0] + 3 * u * u * t * q[2] + 3 * u * t * t * q[4] + t * t * t * q[6]),
            py = Yy(c, mix(q[1], q[7], t * t * (3 - 2 * t)));
          reserve(px - 1.5, Math.min(y, py) - 1.5, x + 1.5, Math.max(y, py) + 1.5);
          x = px;
          y = py;
        }
      }
    }
    let widest = 0;
    for (const k of W0.KIDS) widest = Math.max(widest, Light.measure('title', k.short));
    if (names.sel !== sel) {
      names.sel = sel;
      names.first = sel ? [sel, ...order.filter((n) => n !== sel)] : order;
    }
    if (sel && !fan) boxes.push([sx[sel.i] - 13 * S, sy[sel.i] - 13 * S, sx[sel.i] + 13 * S, sy[sel.i] + 13 * S]);
    for (const pass of strong ? [1, 0] : [0]) {
      for (const n of names.first) {
        const on = strong && path.who.has(n);
        if (strong && (pass === 1) !== on) continue;
        const i = n.i, x = sx[i], y = sy[i], near = n.kind === 'near', me = n === sel, hot = me || n === hover;
        let goal = 0, em = 12 * S, al = -1, dx = 0, dy = 0, two = false, fam = false, flat = false, L4 = null, wide = 0;
        if (seen[i] > .3 && x > -40 && x < W + 40 && y > -20 && y < H + 20) {
          if (fan) {
            if (near) {
              const k = mix(1, 1.15, sm(1, 1.9, zoom));
              em = (n.g === 0 ? (small() ? 16 : 20) : (small() ? 12.5 : 15.5)) * S * fit * k;
              al = 0;
              dy = em * 1.25 + (me ? 9 * S : 0);
              goal = 1;
            } else if (n.g === 2) {
              em = (small() ? 13 : 17) * S;
              al = n.side < 0 ? 1 : -1;
              dx = n.side * 3;
              dy = sy[PIVOT.i] - y + em * .95;
              goal = 1;
            } else {
              const r = n.gap * Math.PI * W0.RAD[n.g] * Math.min(1, .55 + .45 * W0.shape.ry) * c.z,
                len = Math.hypot(sx[n.up.a.i] - x, sy[n.up.a.i] - y),
                adv = Math.max(Light.measure('roman', n.short), .0001),
                top = (n.g < 4 ? 17.5 : n.g < 6 ? 16 : 15) * S;
              em = Math.min(r * .50, len * .76 / adv, top);
              two = !!n.family && r > em * 2.9 && em > 10;
              goal = em > 8.8 ? sm(8.8, 10, em) : 0;
              if (on && em < 12.5 * S && (me || len > adv * 13 * S)) {
                em = me ? Math.max(10, Math.min(12.5 * S, len * .92 / adv)) : 12.5 * S;
                goal = 1;
                two = false;
              }
              if (me && (goal === 0 || em < 11.5 * S) || me && len * .92 / adv < 11.5 * S) { // too long for its thread: written straight, outside the fan
                flat = true;
                two = false;
                goal = 1;
                em = 15 * S;
                fam = !!n.family;
                wide = adv * em + (fam ? Light.measure('italic', n.family) * em + 5 : 0);
                const u = (x - sx[PIVOT.i]) / Math.max(1, Math.hypot(x - sx[PIVOT.i], y - sy[PIVOT.i]));
                if (Math.abs(u) < .34) {
                  al = 0;
                  dy = -28 * S;
                } else {
                  al = u < 0 ? 1 : -1;
                  dx = Math.sign(u) * 26 * S;
                  dy = em * .3 - 10 * S;
                }
                const s = x + dx - (al + 1) / 2 * wide;
                dx += clamp(s, 20 * S, W - want.r - wide - 20 * S) - s;
                for (let q = 0; q <= wide; q += em) {
                  const c = key(s + q, y + dy - em * .3), v = [s + q, y + dy - em * .3, em * .8];
                  if (grid.has(c)) grid.get(c).push(v);
                  else grid.set(c, [v]);
                }
              }
              if (goal > 0 && !flat) {
                const L = sample(n.up.i),
                  fat = Math.min(6.5 * S, L * .055) * .8,
                  up = fat + em * .20 + (on ? 3 : 0),
                  gap = (7 + em * .25) * (S > 1 ? 1.1 : 1);
                ARC.out = n.at > .5;
                if (!fits(adv, em, gap, up) && !me) goal = 0;
                else L4 = [em, up, -fat - em * .80, gap, two];
              }
            }
          } else {
            const time = v === 'time', kid = n.g === 0;
            em = (kid ? (small() ? 12 : 16) : n.g < 4 ? 14 : 12.5) * S;
            fam = !near && !!n.family;
            wide = Light.measure('roman', n.short) * em + (fam ? Light.measure('italic', n.family) * em + 5 : 0);
            if (near) {
              if (kid) {
                al = time ? -1 : 1;
                dx = (time ? 11 : -11) * S;
                dy = em * .33;
                goal = 1;
                if (!time && W0.shape.tall) {
                  al = 0;
                  dx = 0;
                  dy = 22;
                }
              } else {
                goal = zoom > 1.7 && n.role === 'branch' ? 1 : 0;
                al = 0;
                dy = -10 * S;
              }
            } else if (!time && n.g === 2) {
              al = n.side < 0 ? 0 : 1;
              dx = n.side < 0 ? 0 : -13 * S;
              dy = n.side < 0 ? -12 * S : 19 * S;
              goal = 1;
              if (W0.shape.tall) {
                al = n.side;
                dx = n.side * 10;
                dy = 4;
              }
            } else if (time) {
              // Prefer the side away from the child. Keep the last offset while a name fades.
              const low = sy[n.up.a.i] < y, leaf = !W0.byN.has(2 * n.n) && !W0.byN.has(2 * n.n + 1), hop = me ? 15 : 0;
              if (on || n === eldest || count < budget && (zoom > 1.4 || n.g < 7)) {
                const order = low ? [1, 0, 4, 3] : [0, 1, 3, 4];
                if (leaf) order.unshift(2);
                if (!me && (on || n.g < 4)) order.push(5, 6);
                if (order.includes(n.spot)) order.unshift(n.spot);
                // The closest generations keep their names even where a bend passes behind one, never where a life line would strike it out.
                for (const fits of n.g < 5 ? [fitsTime, clear] : [fitsTime]) {
                  if (goal) break;
                  for (const q of order) {
                    const gap = (q >= 5 ? 21 : 7 + hop) * S,
                      x0 = x + (q < 2 || q >= 5 ? (7 - hop / 3) * S : -(9 + hop) * S - wide),
                      y0 = y + (q === 2 ? em * .3 : q === 0 || q === 3 || q === 5 ? -gap : gap + em * .75);
                    if (
                      x0 < 8 || x0 + wide > W - pad.r - 8 || y0 < 118 * S || y0 > H - 10 || !fits(x0 - 4, y0 - em * .85, x0 + wide + 6, y0 + em * .24)
                    ) continue;
                    goal = 1;
                    n.spot = q;
                    n.tx = x0 - x;
                    n.ty = y0 - y;
                    break;
                  }
                }
              }
              if (me && !goal) {
                goal = 1;
                n.tx = clamp(x + 2 * S, 8, W - pad.r - wide - 8) - x;
                n.ty = y < 150 * S ? 32 * S : -22 * S;
                boxes.push([x + n.tx - 4, y + n.ty - em, x + n.tx + wide + 6, y + n.ty + em * .24]);
              }
              dx = n.tx ?? 0;
              dy = n.ty ?? 0;
            } else if (!n.town) {
              al = 0;
              dy = 22 * S;
              goal = 1;
              Light.word('italic', 'lieu inconnu', x, y + 38 * S, em, show * mv.map * settled * .6 * (strong && !on ? .25 : 1), [1, .76, .46], 0);
            } else {
              // four places around the light, the one its own threads leave free first
              const sp = c.z * .6;
              if (me || sp > 46 * S && count < 120) {
                const far1 = me ? 34 : 20,
                  at4 = [[0, 0, far1], [0, 0, -far1 + 7], [-1, far1 - 7, em * .3 / S], [1, 7 - far1, em * .3 / S]],
                  way = [[0, 1], [0, -1], [1, 0], [-1, 0]],
                  cost = (q) => {
                    let s = q === (n.spot4 ?? 0) ? -.35 : 0;
                    for (const m of around(n)) {
                      const dx = sx[m.i] - x, dy = sy[m.i] - y, l = Math.hypot(dx, dy) || 1;
                      s += Math.max(0, (dx * way[q][0] + dy * way[q][1]) / l) ** 2;
                    }
                    return s;
                  };
                for (const q of [0, 1, 2, 3].map((q) => [cost(q), q]).sort((a, b) => a[0] - b[0]).map((a) => a[1])) {
                  const [a1, d1, d2] = at4[q], x0 = x + d1 * S - (a1 + 1) / 2 * wide;
                  if (free(x0 - 5, y + d2 * S - em * .9, x0 + wide + 5, y + d2 * S + em * .32)) {
                    goal = 1;
                    al = a1;
                    dx = d1 * S;
                    dy = d2 * S;
                    n.spot4 = q;
                    break;
                  }
                }
                if (me && !goal) {
                  goal = 1;
                  al = 0;
                  dy = far1 * S;
                }
              }
            }
          }
          if (strong && !on) goal *= fan ? .22 : .25;
          if (n.weak && fan) goal *= .8;
        }
        named[i] += (goal * settled - named[i]) * kq;
        let o = named[i] * show * (near ? 1 : .95) * (1 - hush) * Math.min(1, seen[i] / Math.max(.01, show));
        if (o < .02) continue;
        count++;
        if (hot) o = Math.max(o, warm[i] * show * (1 - hush) * .95);
        const ink = hot ? Light.HOT : PAPER, face = n.role === 'partner' ? 'italic' : n.g === 0 ? 'title' : 'roman';
        if (fan && n.g > 2 && !flat) {
          if (L4) n.label = L4;
          if (!n.label) continue;
          sample(n.up.i);
          ARC.out = n.at > .5;
          const [e1, u1, , g1] = n.label, w1 = Light.measure('roman', n.short) * e1, p = onArc(g1, u1 + e1 * .28), q = onArc(g1 + w1, u1 + e1 * .28);
          o *= seenAt(Math.max(p[0], q[0])) * under(Math.min(p[1], q[1]));
          Light.along('roman', n.short, ARC, g1, u1, e1, o * .92, ink, ARC.out);
          later.push(n);
          if (o > .15) labelHit.push([n, ...p, ...q, e1 * .62]);
        } else if (fam) {
          const w1 = Light.measure('roman', n.short) * em, w2 = Light.measure('italic', n.family) * em, s = x + dx - (al + 1) / 2 * (w1 + 5 + w2);
          o *= seenAt(s + w1 + w2) * under(y + dy);
          Light.word('roman', n.short, s, y + dy, em, o * .9, ink);
          Light.word('italic', n.family, s + w1 + 5, y + dy, em, o * .8, n.side < 0 ? [1, .70, .36] : [.95, .84, .68]);
          if (o > .15) labelHit.push([n, s, y + dy - em * .28, s + w1 + 5 + w2, y + dy - em * .28, em * .62]);
        } else {
          const w = Light.measure(face, n.short) * em, s = x + dx - (al + 1) / 2 * w;
          Light.word(face, n.short, x + dx, y + dy, em, o * .92 * seenAt(n.g === 0 && !fan && al < 0 ? s + widest * em : s + w), ink, al);
          if (o > .15) labelHit.push([n, s, y + dy - em * .28, s + w, y + dy - em * .28, em * .7]);
        }
      }
    }
    // Families come second: a first name never gives way to a family name.
    for (const n of later) {
      const [em, , down, gap, two] = n.label;
      sample(n.up.i);
      ARC.out = n.at > .5;
      const wide = Light.measure('italic', n.family) * em * .84, ok = two && fits(wide / em / .84, em * .84, gap, down);
      n.fam = (n.fam ?? 0) + ((ok ? 1 : 0) - (n.fam ?? 0)) * kq;
      if (n.fam > .02) {
        Light.along(
          'italic',
          n.family,
          ARC,
          gap,
          down,
          em * .84,
          named[n.i] * show * .76 * (1 - hush) * n.fam * seenAt(onArc(ARC.out ? gap : gap + wide, down)[0]) *
            under(onArc(gap + (ARC.out ? wide : 0), down)[1]),
          n.side < 0 ? [1, .66, .30] : [.9, .80, .66],
          ARC.out,
        );
      }
    }
  }
  const later = [], around = (n) => n.kin ??= W0.links.filter((l) => l.a === n || l.b === n).map((l) => l.a === n ? l.b : l.a);
  // Names along threads claim their place letter by letter, so that none is ever written over another.
  const grid = new Map(), key = (x, y) => Math.floor(x / 44) * 4096 + Math.floor(y / 44);
  function fits(adv, em, gap, up) {
    const r = em * .40, n = Math.max(2, Math.ceil(adv * em / (r * 1.7))), claim = [];
    for (let q = 0; q <= n; q++) {
      const [x, y] = onArc(gap + adv * em * q / n, up + em * .27);
      for (let i = -1; i < 2; i++) {
        for (let j = -1; j < 2; j++) {
          const c = grid.get(key(x + i * 44, y + j * 44));
          if (c) { for (const [u, v, w] of c) if ((u - x) ** 2 + (v - y) ** 2 < (w + r) ** 2) return false; }
        }
      }
      claim.push([x, y, r]);
    }
    for (const p of claim) {
      const c = key(p[0], p[1]);
      if (grid.has(c)) grid.get(c).push(p);
      else grid.set(c, [p]);
    }
    return true;
  }
  // The thread of a person, sampled from the ancestor towards the child, in pixels.
  const ARC = { n: 25, x: F(25), y: F(25), s: F(25), out: false };
  function sample(j) {
    const q = ctrl.fan[j], c = cams.fan;
    let L = 0;
    for (let k = 0; k < 25; k++) {
      const f = 1 - k / 24, u = 1 - f, a = u * u * u, b = 3 * u * u * f, d = 3 * u * f * f, e = f * f * f;
      ARC.x[k] = X(c, a * q[0] + b * q[2] + d * q[4] + e * q[6]);
      ARC.y[k] = Yy(c, a * q[1] + b * q[3] + d * q[5] + e * q[7]);
      if (k) L += Math.hypot(ARC.x[k] - ARC.x[k - 1], ARC.y[k] - ARC.y[k - 1]);
      ARC.s[k] = L;
    }
    return L;
  }
  function onArc(a, up) {
    let k = 0;
    while (k < ARC.n - 2 && ARC.s[k + 1] < a) k++;
    const f = (a - ARC.s[k]) / (ARC.s[k + 1] - ARC.s[k] || 1),
      dx = ARC.x[k + 1] - ARC.x[k],
      dy = ARC.y[k + 1] - ARC.y[k],
      h = up * (ARC.out ? -1 : 1) / (Math.hypot(dx, dy) || 1);
    return [ARC.x[k] + dx * f + dy * h, ARC.y[k] + dy * f - dx * h];
  }

  // On the whole map, the lands of the family; closer, its villages. DATA.lands names them; without it, each region of the places is one.
  const LANDS = (W0.D.lands ?? [...new Set(Object.values(W0.towns).map((t) => t.region))].map((name) => ({ name }))).map(
    ({ name, regions = [name], label, nudge = 0 }) => {
      const t = Object.values(W0.towns).filter((t) => regions.includes(t.region)), xs = t.map((q) => q.xy[0]), ys = t.map((q) => q.xy[1]);
      if (!t.length) return null;
      const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
        al = (label ?? ((b[0] + b[2]) / 2 < W0.LAND.x ? 'left' : 'right')) === 'left' ? 1 : -1;
      return { land: name, al, nudge, towns: new Set(t.map((q) => q.id)), who: t.flatMap((q) => q.who), box: b, a: 0 };
    },
  ).filter(Boolean).sort((a, b) => b.who.length - a.who.length).slice(0, 9);
  const townHit = [], local = (n) => hoverTown.land ? hoverTown.towns.has(n.town) : n.town === hoverTown.id;
  function townNames(dt, a) {
    const c = cams.map,
      z = c.z / c.home,
      kq = smooth(dt, .14),
      still1 = blend >= 1 ? 1 : view === 'map' ? sm(.8, 1, blend) : 1 - sm(0, .15, blend),
      strong = path && !path.all;
    townHit.length = 0;
    a *= still1 * (1 - hush);
    const far = 1 - sm(2.2, 3.2, z);
    if (far > .02) {
      for (const l of LANDS) {
        const x = X(c, l.al > 0 ? l.box[0] : l.box[2]) - l.al * 24 * S,
          y = Yy(c, (l.box[1] + l.box[3]) / 2) + l.nudge * S,
          em = 17 * S,
          w = Light.measure('roman', l.land) * em,
          on = !strong || l.who.some((n) => path.who.has(n)),
          x0 = l.al > 0 ? x - w : x,
          s = far * a * seenAt(x0 + w) * (on ? 1 : .3);
        l.a += ((l === hoverTown ? 1 : 0) - l.a) * kq;
        Light.word('roman', l.land, x, y + 2 * S, em, s * .95, l.a > .5 ? Light.HOT : PAPER, l.al);
        const e2 = 13.5 * S,
          num = String(l.who.length),
          kin = l.who.length > 1 ? 'ancêtres' : 'ancêtre',
          w2 = [...num].reduce((q, ch) => q + Light.measure('roman', ch), 0) * e2,
          w3 = Light.measure('italic', kin) * e2,
          s0 = l.al > 0 ? x - w2 - 4 - w3 : x;
        Light.number('roman', num, s0, y + 20 * S, e2, s * .7, [1, .76, .46]);
        Light.word('italic', kin, s0 + w2 + 4, y + 20 * S, e2, s * .7, [1, .76, .46]);
        const bounds = [Math.min(s0, x0) - 8, y - 20 * S, Math.max(x0 + w, s0 + w2 + 4 + w3) + 8, y + 26 * S];
        boxes.push(bounds);
        if (s > .3) townHit.push([...bounds, l]);
      }
    }
    const close = sm(2.4, 3.6, z);
    if (close < .02) return;
    const list = townNames.list ??= Object.values(W0.towns).sort((p, q) => q.who.length - p.who.length),
      R = (t) => Math.max(5 * S, .36 * Math.sqrt(t.who.length) * c.z);
    const discs = list.map((t) => [X(c, t.xy[0]), Yy(c, t.xy[1]), R(t) + 3, t]),
      touch = (t, x0, y0, x1, y1) => discs.some(([x, y, r, u]) => u !== t && (x - clamp(x, x0, x1)) ** 2 + (y - clamp(y, y0, y1)) ** 2 < r * r);
    for (const t of sel?.town ? [W0.towns[sel.town], ...list.filter((t) => t.id !== sel.town)] : list) {
      const x = X(c, t.xy[0]), y = Yy(c, t.xy[1]);
      if (x < -60 || x > W + 60 || y < -30 || y > H + 30) continue;
      const r = R(t),
        on = strong && [...path.who.keys()].some((n) => n.town === t.id),
        em = 14 * S * mix(1, 1.25, sm(20, 60, c.z)),
        w = Light.measure('italic', t.name) * em,
        all = [[0, -r - 10 * S], [0, r + em + 8 * S], [r + w / 2 + 10 * S, em * .3], [-r - w / 2 - 10 * S, em * .3]];
      let ok = false;
      if (t.who.length > 4 || z > 8 || on) {
        for (const q of [t.spot ?? 0, 0, 1, 2, 3]) {
          const [ox, oy] = all[q], x0 = x + ox - w / 2 - 6, y0 = y + oy - em;
          if ((t.id === sel?.town || !touch(t, x0, y0, x0 + w + 12, y0 + em + 5)) && free(x0, y0, x0 + w + 12, y0 + em + 5)) {
            ok = true;
            t.spot = q;
            break;
          }
        }
      }
      const [ox, oy] = all[t.spot ?? 0], lx1 = x + ox, by = y + oy;
      t.a = (t.a ?? 0) + ((ok ? (strong ? (on ? 1 : .22) : 1) : 0) - (t.a ?? 0)) * kq;
      const s = close * a * t.a * seenAt(lx1 + w / 2) * under(by);
      if (s > .02) {
        Light.word('italic', t.name, lx1, by, em, s * .9, on || t === hoverTown ? Light.HOT : [1, .76, .46], 0);
        if (s > .15) townHit.push([lx1 - w / 2 - 8, by - em - 6, lx1 + w / 2 + 8, by + 8, t]);
      }
    }
    if (far > .3) {
      const e2 = 13.5 * S;
      Light.word('italic', 'hors de la carte', X(c, W0.LAND.off[0]), Yy(c, W0.LAND.off[1]), e2, far * a * .5, [1, .76, .46], 0);
    }
  }
  function years(c, a) {
    const Q = W0.shape,
      px = Q.AX * c.z / (W0.NOW - W0.START),
      step = px * 10 > 58 * S ? 10 : px * 20 > 58 * S ? 20 : px * 50 > 54 * S ? 50 : 100,
      top = small() ? 78 : 94 * S,
      em = (small() ? 11 : 13.5) * S;
    for (let y = Math.ceil(W0.START / step) * step; y <= W0.NOW; y += step) {
      const x = X(c, Q.year(y));
      if (x < -20 || x > W + 20) continue;
      const big = y % 100 === 0;
      Light.line(x, top + 8, x, H - 40 * S, [1, .72, .42], a * (big ? .095 : .030), .8, 0);
      Light.number('roman', String(y), x, top, em, a * (big ? .85 : .42) * (1 - hush) * seenAt(x + 18), [1, .76, .46], 0);
    }
  }
  const seeds = Array.from({ length: 170 }, (_, i) => {
    const r = (k) => {
      const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5;
      return v - Math.floor(v);
    };
    return [r(1), r(2), r(3), r(4)];
  });
  function dust(t, a) {
    for (const [x, y, z, p] of seeds) {
      const u = (y + 4 - t * (.0016 + .004 * z)) % 1;
      Light.dot(
        (x + .01 * Math.sin(t * .07 + p * 9)) * W,
        u * H,
        U * (.0010 + .0016 * z * z),
        a * (.05 + .26 * z ** 3) * (.55 + .45 * Math.sin(t * (.4 + z) + p * 20)),
        p > .25 ? IVORY : GOLD,
      );
    }
  }

  // ---- pointer
  const pts = new Map();
  let moved = 0, down = [0, 0], tapAt = [0, 0], mx = -999, my = -999, over1 = false, recheck = false, pinch = 0, lastTap = 0, lx = 0, ly = 0, lt = 0;
  function hideTip() {
    hover = null;
    hoverPath = null;
    hoverTown = null;
    tip.classList.remove('on');
    cv.style.cursor = 'grab';
  }
  function hit(x, y, touch) {
    let best = null, d = touch ? 30 : 20;
    for (const n of nodes) {
      if (n.kind === 'joint' || seen[n.i] < .3) continue;
      const q = Math.hypot(sx[n.i] - x, sy[n.i] - y) - (n.g < 3 ? 6 : 0);
      if (q < d) {
        d = q;
        best = n;
      }
    }
    if (view === 'map') {
      const t = townHit.find((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
      if (t && (!best || cams.map.z * .6 < 14)) return { town: t[4] };
      if (best?.town && cams.map.z / cams.map.home < 2.6) return { town: LANDS.find((l) => l.who.includes(best)) };
      if (best?.town && cams.map.z * .6 < 14 && W0.towns[best.town].who.length > 1) return { town: W0.towns[best.town] };
    }
    // The word answers like the light beside it.
    if (!best || d > 9) {
      let near = 1;
      for (const [n, x0, y0, x1, y1, r] of labelHit) {
        const dx = x1 - x0,
          dy = y1 - y0,
          f = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)),
          q = Math.hypot(x0 + dx * f - x, y0 + dy * f - y) / (r + 4);
        if (q < near) {
          near = q;
          best = n;
        }
      }
    }
    if (!best && view === 'time') {
      const c = cams.time;
      let e = 6;
      for (const l of pos.time.life) {
        const q = Math.abs(Yy(c, l.y) - y);
        if (q < e && x > X(c, l.x0) - 4 && x < X(c, l.x1) + 4 && seen[l.o.i] > .3) {
          e = q;
          best = l.o;
        }
      }
    }
    return best ? { person: best } : null;
  }
  function point(x, y) {
    const h = hit(x, y), n = h?.person ?? null, t = h?.town ?? null, fresh = n !== hover || t !== hoverTown;
    if (fresh) {
      hover = n;
      hoverTown = t;
      hoverPath = n && !path ? W0.descent(n) : null;
      wake = .6;
      if (n && n !== sel || t) {
        Sound.play('hover', { pick: n ? [4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1, 0, 0, 0, 0][clamp(n.g, 0, 14)] : 2, pan: x / W * 1.6 - .8 });
      }
    }
    cv.style.cursor = h ? 'pointer' : pts.size ? 'grabbing' : 'grab';
    if (!h || n && n === sel) {
      tip.classList.remove('on');
      return;
    }
    if (fresh || !tip.classList.contains('on')) tip.innerHTML = t ? UI.tipPlace(t) : UI.tip(n);
    const w = tip.offsetWidth,
      hh = tip.offsetHeight,
      tx = clamp(x - w / 2, 10, W - pad.r - w - 10),
      land = t?.land && townHit.find((b) => b[4] === t);
    const top = Math.min(y - 24, land ? land[1] - 8 : H) - hh, bottom = Math.max(y + 28, land ? land[3] + 8 : 0);
    const low = bottom + hh < H - 10 &&
      (view === 'time' && (n?.ty ?? 0) <= 0 || top < 60 * S ||
        land && townHit.some(([x0, y0, x1, y1, u]) => u !== t && x0 < tx + w && x1 > tx && y0 < top + hh && y1 > top));
    tip.style.transform = `translate(${tx}px,${low ? bottom : top}px)`;
    tip.classList.add('on');
  }
  function tap(x, y, touch) {
    if (Opening.door) return;
    if (birth < 7.4) return UI.leap();
    if (scene?.block) return;
    const h = hit(x, y, touch);
    if (h?.town) visit(h.town);
    else if (h) {
      if (UI.story) Tales.leave();
      select(h.person.id, { again: true });
    } else if ((sel || UI.placed) && !UI.story) select(null);
  }
  function visit(t, o = {}) {
    Sound.hush();
    if (view !== 'map') setView('map', { home: true, quiet: true });
    if (t.land) {
      const b = t.box, m = 14;
      want.r = 0;
      if (sel || UI.placed) select(null, { quiet: true });
      flyTo('map', { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, z: Math.min((W - 260) / (b[2] - b[0] + m), (H - 300) / (b[3] - b[1] + m)) }, 1.6);
      UI.route(true);
      return;
    }
    if (sel) {
      gone = path && !path.all ? { links: path.links, who: path.who, t: T, t0: path.t0, dt: path.dt } : null;
      sel = null;
      path = null;
    }
    want.r = panel();
    UI.place(t);
    o.quiet || UI.route();
    const r = Math.max(1.4, .36 * Math.sqrt(t.who.length) * 1.25);
    flyTo('map', { x: t.xy[0], y: t.xy[1], z: Math.min(170, Math.min(W - want.r, H - 200) * .42 / r) }, 1.6);
  }
  // Arrow keys walk through the family.
  function walk(k) {
    if (!sel) {
      select(W0.ROOTS[0].id, { fly: false });
      return true;
    }
    const n = sel, at = (i) => W0.byN.get(i), K = W0.KIDS, L = W0.BRANCHES, b = n.branch, i = K.indexOf(n), j = L.indexOf(b);
    const to = n.kind === 'anc'
      ? { ArrowUp: at(2 * n.n), ArrowRight: at(2 * n.n + 1), ArrowLeft: at(n.n ^ 1), ArrowDown: n.g === 2 ? L[0]?.who : at(n.n >> 1) }[k]
      : n.role === 'kid'
      ? { ArrowUp: b.who, ArrowLeft: K[i - 1], ArrowRight: K[i + 1] }[k]
      : {
        ArrowUp: n.role === 'branch' ? W0.ROOTS[0] : b.who,
        ArrowDown: b.kids[0],
        ArrowLeft: n.role === 'branch' ? L[j - 1]?.who : b.who,
        ArrowRight: n.role === 'branch' ? L[j + 1]?.who ?? W0.ROOTS[1] : null,
      }[k];
    if (to) select(to.id, { fly: view === 'fan' && !cams.fan.atHome || to.g > 6 });
    return true;
  }
  function wire() {
    cv.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      if (Opening.on && !Opening.door) return tap(e.clientX, e.clientY);
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      moved = 0;
      down = [e.clientX, e.clientY];
      lx = e.clientX;
      ly = e.clientY;
      lt = e.timeStamp;
      const c = cams[view];
      c.vx = c.vy = 0;
      c.aim = null;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
        moved = 99;
      }
    });
    cv.addEventListener('pointermove', (e) => {
      over1 = true;
      if (Opening.on) return;
      if (pts.has(e.pointerId) && e.pointerType === 'mouse' && !(e.buttons & 1)) {
        up({ type: 'pointercancel', pointerId: e.pointerId, timeStamp: e.timeStamp });
      }
      const p = pts.get(e.pointerId);
      if (!p) {
        if (e.pointerType === 'mouse' && !scene?.block) point(e.clientX, e.clientY);
        return;
      }
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      moved = Math.max(moved, Math.hypot(e.clientX - down[0], e.clientY - down[1]));
      if (scene?.block) return;
      const c = cams[view];
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        c.x -= dx / 2 / c.z;
        c.y -= dy / 2 / c.z;
        if (pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch, .02);
        pinch = d;
      } else if (moved > 5) {
        c.fly = null;
        c.atHome = false;
        const [ox, oy] = over(view),
          rx = ox * -dx > 0 ? 1 / (1 + Math.abs(ox) * c.z / 60) : 1,
          ry = oy * -dy > 0 ? 1 / (1 + Math.abs(oy) * c.z / 60) : 1;
        c.x -= dx * rx / c.z;
        c.y -= dy * ry / c.z;
        const s = Math.max(8, e.timeStamp - lt);
        c.vx = mix(c.vx, (e.clientX - lx) / s * 1000, .5);
        c.vy = mix(c.vy, (e.clientY - ly) / s * 1000, .5);
        lx = e.clientX;
        ly = e.clientY;
        lt = e.timeStamp;
        hideTip();
        cv.style.cursor = 'grabbing';
      }
      wake = .5;
      UI.moved();
    });
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      cv.style.cursor = 'grab';
      if (calm.matches || e.timeStamp - lt > 70) cams[view].vx = cams[view].vy = 0;
      if (e.type === 'pointerup' && moved <= 5) {
        const now = e.timeStamp;
        if (now - lastTap < 300 && Math.hypot(e.clientX - tapAt[0], e.clientY - tapAt[1]) < 12 && !hit(e.clientX, e.clientY, true)) {
          zoomSoft(e.clientX, e.clientY, 2.2);
        } else tap(e.clientX, e.clientY, e.pointerType !== 'mouse');
        lastTap = now;
        tapAt = [e.clientX, e.clientY];
      }
      pinch = 0;
      wake = .5;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => {
      over1 = false;
      hideTip();
    });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (scene?.block || Opening.on) return;
      const d = e.deltaMode ? e.deltaY * 18 : e.deltaY;
      zoomAt(e.clientX, e.clientY, Math.exp(-clamp(d, -120, 120) * (e.ctrlKey ? .011 : .0022)), e.ctrlKey || Math.abs(d) < 40 ? .03 : .085);
      UI.moved();
    }, { passive: false });
    addEventListener('pointermove', (e) => {
      mx = e.clientX;
      my = e.clientY;
    }, { passive: true });
    let later1 = 0;
    addEventListener('resize', () => {
      resize();
      clearTimeout(later1);
      later1 = setTimeout(() => Tales.reframe(), 120);
    });
    cv.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      $('nolight').hidden = false;
    });
    cv.addEventListener('webglcontextrestored', () => location.reload());
  }

  // ---- loop: full rate while something moves, half rate at rest, nothing when hidden
  let prev = 0, dpr = devicePixelRatio, best = 1, patience = 12, up = 0, odd = false, held = false, slow = [], trial = null, tired = 0, given = false;
  const stats = { frames: 0, ms: 0 };
  // Sharpness only gives way when that truly makes the picture faster, and it comes back.
  function pace(dt) {
    slow.push(dt);
    if (slow.length < 50) return;
    const m = [...slow].sort((a, b) => a - b)[25];
    slow = [];
    if (blend < 1 || cams[view].fly) return;
    best = Math.min(best, m);
    if (up) {
      if (m > up * 1.3) {
        quality *= .8;
        sharp();
        patience *= 2;
      }
      up = 0;
      return;
    }
    if (trial) {
      if (m > trial * .85) {
        quality /= .8;
        sharp();
        given = true;
      }
      trial = null;
      return;
    }
    if (m > .027 && quality > .7 && !given) {
      trial = m;
      quality *= .8;
      sharp();
      tired = 0;
    } else if (quality < 1 && m < best * 1.15 && ++tired > patience) {
      up = m;
      quality = Math.min(1, quality / .8);
      sharp();
      tired = 0;
    }
  }
  function loop(now) {
    requestAnimationFrame(loop);
    if (devicePixelRatio !== dpr) {
      dpr = devicePixelRatio;
      resize();
    }
    if (held) {
      prev = now;
      return;
    }
    const busy = wake > 0 || Opening.on || scene || ending || pts.size;
    odd = !odd;
    if (!busy && odd) return;
    const dt = Math.min(.05, (now - prev) / 1000 || .016);
    prev = now;
    if (calm.matches && !busy && stats.frames > 30 && Math.abs(dim - (path && !path.all ? 1 : 0)) < .01) return;
    frame(dt);
    stats.frames++;
    stats.ms = dt * 1000;
    if (busy && birth > 2) pace(dt);
    if (!ready && birth > 7.4) {
      ready = true;
      UI.opened();
    }
  }
  async function start() {
    if (!Light.init(cv)) {
      $('nolight').hidden = false;
      $('opening').hidden = true;
      return false;
    }
    for (const n of nodes) n.weak = ['moyenne', 'faible'].includes(n.p?.confidence);
    still = calm.matches;
    birth = still ? 99 : 0;
    calm.addEventListener('change', () => {
      still = calm.matches;
    });
    const own = nodes.filter((n) => n.kind !== 'joint');
    Light.letters({
      roman: [...own.map((n) => n.short), ...LANDS.map((l) => l.land), ...'0123456789', ...Tales.letters.roman],
      italic: [
        ...own.map((n) => n.short),
        ...own.map((n) => n.family).filter(Boolean),
        ...Object.values(W0.towns).map((t) => t.name),
        'lieu inconnu',
        'ancêtres',
        'ancêtre',
        'hors de la carte',
        ...Tales.letters.italic,
      ],
      title: [...W0.KIDS.map((k) => k.short), ...Tales.letters.title],
      didot: [...'0123456789'],
    });
    const M = W0.D.map;
    Light.strokeSet('coast', M.coast, false, 1);
    Light.strokeSet('border', M.border, false, 1);
    Light.strokeSet('rivers', M.rivers, false, 2);
    M.waters.forEach((w, i) => Light.strokeSet('sea' + i, w, true));
    const image = Light.ink(INK);
    resize();
    wire();
    if (!still) {
      Opening.start(UI.opened);
      image.then((im) => {
        Opening.sow(im);
      });
    } else {image.then(() => {
        wake = 1;
      });}
    requestAnimationFrame((t) => {
      prev = t;
      loop(t);
    });
    return true;
  }
  function replay() {
    select(null, { quiet: true });
    view = from = 'fan';
    blend = 1;
    snap = null;
    want.r = pad.r = 0;
    UI.view('fan');
    Object.assign(cams.fan, home('fan'), { atHome: true, fly: null, aim: null });
    ready = false;
    birth = 0;
    Opening.start(UI.opened);
    Opening.go();
  }
  return {
    start,
    select,
    setView,
    homeOf: home,
    goHome,
    flyTo,
    focus,
    visit,
    walk,
    zoomSoft,
    cams,
    stats,
    resize,
    replay,
    hideTip,
    skip: settle,
    wakeUp: (s = 1) => {
      wake = Math.max(wake, s);
    },
    get view() {
      return view;
    },
    get sel() {
      return sel;
    },
    get small() {
      return small();
    },
    get S() {
      return S;
    },
    get birth() {
      return birth;
    },
    get ratio() {
      return ratio;
    },
    get mid() {
      return [(W - want.r) / 2, H / 2];
    },
    get path() {
      return path;
    },
    at: (id) => {
      const n = W0.get(id);
      return [sx[n.i], sy[n.i]];
    },
    probe: {
      sx,
      sy,
      seen,
      named,
      last,
      labelHit,
      townHit,
      LANDS,
      get blend() {
        return blend;
      },
      get quality() {
        return quality;
      },
      get mv() {
        return mv;
      },
    },
    scene(s) {
      if (scene && scene !== s && !still) ending = { s: scene, t: sceneT, out: 0 };
      scene = s;
      sceneT = 0;
      veilTo = s?.veil ?? 0;
      wake = 1;
    },
    hold(v) {
      held = v;
    },
    step(dt, n = 1) {
      for (let i = 0; i < n; i++) frame(dt);
    },
  };
})();
