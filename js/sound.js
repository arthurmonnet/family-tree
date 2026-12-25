// The film's instruments and a family of quiet effects. Nothing plays until the person asks for it.
const Sound = (() => {
  let ctx, out, music, fxBus, on = false, ready, notes = {}, fx = {};
  const BASE = { D3: 0, A3: 7, D4: 12, A4: 19, D5: 24 };
  // One degree of the scale for each generation, high for the children, low for the oldest.
  const STEP = [28, 26, 24, 21, 19, 17, 16, 14, 12, 9, 7, 5, 4, 2, 0];
  const bytes = (s) => {
    const b = atob(s), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u.buffer;
  };
  async function load() {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    out = ctx.createGain();
    out.gain.value = 0;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -10;
    out.connect(lim).connect(ctx.destination);
    music = ctx.createGain();
    fxBus = ctx.createGain();
    music.connect(out);
    fxBus.gain.value = 1.5;
    fxBus.connect(out);
    const store = window.SFX ?? {};
    await Promise.all([
      ...[...Object.keys(BASE), 'bed'].map(async (k) => {
        notes[k] = await ctx.decodeAudioData(bytes(SOUND[k]));
      }),
      ...Object.keys(store).map(async (k) => {
        fx[k] = { b: await ctx.decodeAudioData(bytes(store[k].d)), g: store[k].g };
      }),
    ]);
    const bed = ctx.createBufferSource();
    bed.buffer = notes.bed;
    bed.loop = true;
    bed.loopStart = SOUND.edge;
    bed.loopEnd = SOUND.edge + SOUND.loop;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(.21, ctx.currentTime + 2.5, 3);
    bed.connect(g).connect(music);
    bed.start(0, SOUND.edge);
  }
  async function toggle(want = !on) {
    on = want;
    if (on) {
      ready ??= load();
      await ready;
      await ctx.resume();
    }
    if (ctx) {
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, on ? .12 : .25);
      if (!on) {
        setTimeout(() => {
          if (!on) ctx.suspend();
        }, 1600);
      }
    }
    return on;
  }
  // A page out of sight falls silent.
  document.addEventListener('visibilitychange', () => {
    if (!on || !ctx) return;
    const away = document.hidden;
    out.gain.cancelScheduledValues(ctx.currentTime);
    if (away) {
      out.gain.setTargetAtTime(0, ctx.currentTime, .15);
      setTimeout(() => {
        if (document.hidden) ctx.suspend();
      }, 700);
    } else ctx.resume().then(() => on && out.gain.setTargetAtTime(1, ctx.currentTime, .6));
  });
  const live = () => on && ctx && notes.D3 && !document.hidden;
  function send(buffer, gain, rate, pan, delay, bus) {
    const b = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
    b.buffer = buffer;
    b.playbackRate.value = rate;
    g.gain.value = gain;
    p.pan.value = Math.max(-.7, Math.min(.7, pan));
    b.connect(g).connect(p).connect(bus);
    b.start(ctx.currentTime + delay);
    return {
      stop(t = .25) {
        g.gain.setTargetAtTime(0, ctx.currentTime, t / 3);
        b.stop(ctx.currentTime + t * 2);
      },
    };
  }
  let phrase = [];
  function semi(s, gain = .5, delay = 0, pan = 0) {
    if (!live()) return null;
    let best = 'D3';
    for (const k in BASE) if (Math.abs(BASE[k] - s) < Math.abs(BASE[best] - s)) best = k;
    const h = send(notes[best], gain * .55, 2 ** ((s - BASE[best]) / 12), pan, delay, music), at = ctx.currentTime + delay;
    phrase = phrase.filter((x) => x.at > ctx.currentTime);
    phrase.push({ h, at });
    return h;
  }
  // A new gesture silences the notes the last one had not played yet.
  const hush = () => {
    if (!ctx) return;
    for (const x of phrase) if (x.at > ctx.currentTime + .02) x.h.stop(.05);
    phrase = [];
  };
  const step = (g, gain, delay, pan) => semi(STEP[Math.max(0, Math.min(14, g))], gain, delay, pan);
  // Effects: never the same take twice running, a hair of pitch and level between two hearings, and never a crowd.
  const last = {}, when = {}, GAP = { hover: .085, line: .04, touch: .12, card: .18, view: .5 };
  function play(name, { gain = 1, pan = 0, delay = 0, rate = 1, pick } = {}) {
    if (!live()) return null;
    const now = ctx.currentTime + delay, kind = name.split('-')[0];
    if (when[kind] !== undefined && Math.abs(now - when[kind]) < (GAP[kind] ?? 0)) return null;
    when[kind] = now;
    let f = fx[name];
    if (!f) {
      const all = Object.keys(fx).filter((k) => k.startsWith(name + '-'));
      if (!all.length) return null;
      let k = pick !== undefined ? all[pick % all.length] : all[Math.random() * all.length | 0];
      if (pick === undefined && k === last[name] && all.length > 1) k = all[(all.indexOf(k) + 1) % all.length];
      last[name] = k;
      f = fx[k];
    }
    const w = () => Math.random() * 2 - 1;
    return send(f.b, f.g * gain * (1 + .10 * w()), rate * (1 + .006 * w()), pan, delay, fxBus);
  }
  return {
    toggle,
    step,
    semi,
    play,
    hush,
    get on() {
      return on;
    },
    get names() {
      return Object.keys(fx);
    },
  };
})();
