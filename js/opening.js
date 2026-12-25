// The opening. The light is the pen: it goes from hand to hand, from the oldest mark to the latest signature.
// Then every stroke comes apart into grains, the grains gather into one light, and that light opens into the family.
const Opening = (() => {
  const W0 = World;
  // Nine places in the window. DATA.opening fills them in order: { hand, year }.
  // Centre in the window, widest writing in window widths, start and length in seconds, and how the light flies in.
  // arc: two control points [x, y, x, y], the first from the last hand, the second from the next, in window sizes.
  const PLACES = [
    { x: .150, y: .335, w: .120, at: .50, for: .95 },
    { x: .355, y: .175, w: .185, at: 1.80, for: .95 },
    { x: .640, y: .185, w: .165, at: 2.95, for: .95 },
    { x: .860, y: .345, w: .130, at: 4.05, for: .65 },
    { x: .850, y: .620, w: .130, at: 4.80, for: .60 },
    { x: .655, y: .830, w: .180, at: 5.50, for: .60, arc: [.02, .25, -.05, -.13], fades: 2.6 },
    { x: .345, y: .830, w: .150, at: 6.15, for: .45, arc: [.035, -.14, -.035, -.14] },
    { x: .150, y: .640, w: .115, at: 6.67, for: .36, arc: [.04, .14, .04, .18], right: true },
    { x: .310, y: .475, w: .090, at: 7.09, for: .34 },
  ];
  const HANDS = (W0.D.opening ?? []).slice(0, PLACES.length).map((h, i) => {
    const p = PLACES[i], [, , w, height] = INK.at[h.hand];
    return { ...p, ...h, w: Math.min(p.w, .080 * w / height) };
  });
  const LAST = HANDS.length ? HANDS.at(-1).at + HANDS.at(-1).for : .5, LET = LAST + 1.32, GATHER = LET + 1.8, BIRTH = GATHER - .5, END = BIRTH + 8.4; // the strokes come apart; one light; the tree is born; done
  const WARM = [1, .74, .44];
  let state = 'off', t = 0, nib = [], ready = false, done = null, played = {}, glow = 0;
  const ease = (x) => {
      x = Math.min(1, Math.max(0, x));
      return x * x * (3 - 2 * x);
    },
    bell = (x, w) => Math.exp(-((x / w) ** 2));
  // Grains: where each one waits, where it writes, where it lands.
  function sow(image) {
    if (!image) {
      nib = [];
      end();
      return;
    }
    seed = 7;
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), k = image.naturalWidth / INK.w, pts = [];
    nib = [];
    HANDS.forEach(({ hand, x: cx, y: cy, w, at: t0, for: d }) => {
      const [a, b, iw, ih] = INK.at[hand], q = Math.min(1, 420 / (iw * k)), pw = Math.round(iw * k * q), ph = Math.round(ih * k * q);
      c.width = pw;
      c.height = ph;
      x.fillStyle = '#000';
      x.fillRect(0, 0, pw, ph);
      x.drawImage(image, a * k, b * k, iw * k, ih * k, 0, 0, pw, ph);
      const px = x.getImageData(0, 0, pw, ph).data, on = [], col = new Float32Array(pw), sum = new Float32Array(pw);
      let peak = 0;
      for (let i = 0; i < px.length; i += 4) peak = Math.max(peak, px[i]);
      for (let j = 0; j < ph; j++) {
        for (let i = 0; i < pw; i++) {
          const v = px[(j * pw + i) * 4];
          if (v > .30 * peak) {
            on.push(i, j);
            col[i] += j * v;
            sum[i] += v;
          }
        }
      }
      const path = [];
      let y = .5;
      for (let i = 0; i < 40; i++) {
        let s = 0, m = 0;
        for (let u = Math.floor(i * pw / 40); u < (i + 1) * pw / 40; u++) {
          s += col[u];
          m += sum[u];
        }
        if (m) y = s / m / ph;
        path.push(y);
      }
      nib.push({ path, ratio: ih / iw, gain: Math.sqrt(255 / Math.max(32, peak)) });
      const n = on.length ? Math.round(9000 * Math.sqrt(w)) : 0;
      for (let i = 0; i < n; i++) {
        const r = Math.floor(rnd() * on.length / 2) * 2, u = (on[r] + rnd()) / pw, v = (on[r + 1] + rnd()) / ph;
        pts.push([cx, cy, w, u - .5, (v - .5) * ih / iw, t0 + u * d]);
      }
    });
    const L = W0.links.filter((l) => !l.aside),
      len = L.map((l) => {
        const q = W0.ctrl.fan[l.i];
        return Math.hypot(q[6] - q[0], q[7] - q[1]) + .012;
      });
    let total = 0;
    const tuck = 26 * App.S / App.cams.fan.home,
      low = (l) => l.down === 2 ? tuck : 0,
      acc = len.map((v) => total += v),
      d = new Float32Array(pts.length * 12);
    let o = 0;
    pts.sort(() => rnd() - .5);
    let m = 0;
    pts.forEach((p, i) => {
      const want = (i + .5) / pts.length * total;
      while (acc[m] < want) m++;
      const l = L[m], q = W0.ctrl.fan[l.i], f = rnd(), u = 1 - f, a = u ** 3, b = 3 * u * u * f, c1 = 3 * u * f * f, e = f ** 3, g = l.b.g;
      const land = l.down ? BIRTH + 3.75 + l.down * .55 + (1 - f) * .5 : BIRTH + .48 + .27 * g + .95 * (1 - Math.cbrt(1 - f * .98));
      d.set([
        p[0],
        p[1],
        p[2],
        p[3],
        p[4],
        p[5],
        a * q[0] + b * q[2] + c1 * q[4] + e * q[6],
        a * q[1] + b * q[3] + c1 * (q[5] + low(l) * .5) + e * (q[7] + low(l)),
        land,
        rnd(),
        rnd(),
        l.down ? 0 : l.side,
      ], o);
      o += 12;
    });
    if (pts.length) Light.grains(d);
    ready = true;
  }
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const once = (k, at, f) => {
    if (!played[k] && t >= at) {
      played[k] = 1;
      if (t < at + .4) f();
    }
  };
  function start(finished) {
    done = finished;
    state = 'door';
    t = 0;
    played = {};
    glow = 0;
  }
  function go() {
    if (state !== 'door') return;
    state = 'run';
    t = 0;
    Sound.play('ignite');
  }
  function end() {
    if (state === 'off') return;
    state = 'off';
    done?.();
  }
  // What the tree should know: seconds since its birth.
  const birth = () => state === 'off' ? 99 : state === 'door' ? 0 : Math.max(0, t - BIRTH);
  function draw(dt, E) {
    if (state === 'off') return null;
    const { W, H, U } = E;
    if (state === 'run' && ready) t += dt;
    glow = Math.min(1, glow + dt / 2.2);
    const time = E.time, run = state === 'run', P = E.pivot;
    if (state === 'door') {
      const k = ease(glow) * (1 + .10 * Math.sin(time * 1.3) + .05 * Math.sin(time * 3.7));
      Light.jewel(W / 2, H * .36, U * 1.5, .55 * k, E.GOLD);
    } else if (ready) {
      // the light, writing, then flying to the next hand
      let x = W / 2, y = H * .36, last = [W / 2, H * .36, 0], s = 1.5, fade = 1 - ease((t - LET - .1) / .5), free = 0;
      const drift = 1 + .035 * ease(t / LET),
        at = (h, f) => {
          const { x: cx, y: cy, w } = HANDS[h],
            n = nib[h],
            i = Math.min(39, Math.max(0, f * 39)),
            a = Math.floor(i),
            v = n.path[a] + ((n.path[Math.min(39, a + 1)]) - n.path[a]) * (i - a);
          return [W / 2 + (cx - .5 + (f - .5) * w) * W * drift, H / 2 + ((cy - .5) * H + (v - .5) * n.ratio * w * W) * drift];
        };
      HANDS.forEach(({ hand, year, x: cx, y: cy, w, at: t0, for: d, arc, fades = 1.6, right }, h) => {
        const f = (t - t0) / d, a = at(h, 0), b = at(h, 1), wing = ease((t - free) / (t0 - free));
        free = t0 + d;
        if (wing > 0) {
          const dx = a[0] - last[0],
            dy = a[1] - last[1],
            k = .16,
            q = !h
              ? [last[0], last[1], last[0] + dx * .35, last[1] - H * .20, a[0] - W * .02, a[1] - H * .22, a[0], a[1]]
              : arc
              ? [...last, last[0] + W * arc[0], last[1] + H * arc[1], a[0] + W * arc[2], a[1] + H * arc[3], ...a]
              : [
                last[0],
                last[1],
                last[0] + dx * .3 + dy * k,
                last[1] + dy * .3 - dx * k,
                last[0] + dx * .7 + dy * k,
                last[1] + dy * .7 - dx * k,
                a[0],
                a[1],
              ];
          const old = Math.exp(-Math.max(0, t - t0) * fades);
          Light.thread(true, q, 1, .74, .44, .75 * old * fade, 1.05, 5, wing, h * 1.3);
          if (f <= 0) {
            const u = 1 - wing, bz = (i) => u ** 3 * q[i] + 3 * u * u * wing * q[2 + i] + 3 * u * wing * wing * q[4 + i] + wing ** 3 * q[6 + i];
            x = bz(0);
            y = bz(1);
            s = 1.0;
          }
        }
        if (f > 0) {
          const c = [W / 2 + (cx - .5) * W * drift, H / 2 + (cy - .5) * H * drift], alive = 1 - ease((t - LET + .15) / .55);
          Light.hand(
            hand,
            c[0],
            c[1],
            w * W * drift,
            2.05 * nib[h].gain * alive * (1 + .75 * bell(t - LET + 1.05 - .07 * h, .17)),
            Math.min(1.1, f),
            E.PAPER,
          );
          if (f < 1) {
            [x, y] = at(h, f);
            s = .8;
          }
          if (year) {
            Light.number(
              'didot',
              String(year),
              right ? b[0] : a[0],
              c[1] + nib[h].ratio * w * W * drift / 2 + 34,
              21,
              .75 * alive * ease(f * 1.6 - .2),
              [1, .66, .30],
              right ? 1 : -1,
            );
          }
          once('n' + h, t0, () => Sound.play(['nib-b', 'nib-c', 'nib-b', 'nib-a'][h % 4], { gain: .8, pan: cx * 1.4 - .7 }));
        }
        last = b;
      });
      if (t > LAST) {
        const u = ease((t - LET + .35) / .85);
        x = last[0] + (P[0] - last[0]) * u;
        y = last[1] + (P[1] - last[1]) * u;
      }
      const g = bell(t - GATHER, .30);
      Light.jewel(x, y, U * s * (1 - .3 * ease((t - LET) / 1)), t < GATHER ? .8 + .5 * ease((t - LET) / (GATHER - LET)) : 0, WARM);
      // one light, then the whole family
      if (t > LET + .5) {
        Light.jewel(P[0], P[1], U * (1.2 + 3.4 * g), 1.5 * g + .55 * ease((t - LET - .5) / 1.2) * (1 - ease((t - GATHER - .3) / 1.6)), WARM);
        const w = (t - GATHER) / 1.9;
        if (w > 0 && w < 1) {
          const r = W0.RAD[W0.G] * E.cam[2] * (.05 + .95 * (1 - (1 - w) ** 3)), i = .2 * (1 - w) ** 2, K = .5523 * r;
          for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            Light.thread(
              2,
              [P[0] + a * r, P[1], P[0] + a * r, P[1] + b * K, P[0] + a * K, P[1] + b * r, P[0], P[1] + b * r],
              1,
              .74,
              .44,
              i,
              1.1,
              0,
              1,
              0,
            );
          }
        }
      }
      document.getElementById('opening').classList.toggle('hands', HANDS.length > 0 && t > .3 && t < LET - .2);
      once('gather', LET, () => Sound.play('gather'));
      once('bloom', GATHER - .06, () => {
        Sound.play('bloom');
        Sound.play('unfold', { delay: .25 });
      });
      once('home', BIRTH + 5.95, () => Sound.play('arrive'));
      if (t > END) end();
    }
    return {
      t: run ? t : -1,
      clock: time,
      seen: ease(glow),
      pivot: P,
      cam: E.cam,
      let: LET,
      gather: GATHER,
      mouse: E.mouse,
      drift: 1 + .035 * ease(t / LET),
      quiet: state === 'door',
    };
  }
  return {
    start,
    go,
    sow,
    end,
    draw,
    birth,
    get on() {
      return state !== 'off';
    },
    get door() {
      return state === 'door';
    },
    get t() {
      return t;
    },
    set t(v) {
      t = v;
    },
    get length() {
      return END;
    },
  };
})();
