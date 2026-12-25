// Words, cards, search, records. The canvas holds the light; this file holds the text.
const UI = (() => {
  const W = World,
    D = W.D,
    $ = (id) => document.getElementById(id),
    esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    she = (n) => n.sex === 'f';
  const COUNT = [
      'zéro',
      'un',
      'deux',
      'trois',
      'quatre',
      'cinq',
      'six',
      'sept',
      'huit',
      'neuf',
      'dix',
      'onze',
      'douze',
      'treize',
      'quatorze',
      'quinze',
      'seize',
      'dix-sept',
      'dix-huit',
      'dix-neuf',
      'vingt',
    ],
    words = (n) => COUNT[n] ?? String(n);
  const of = (s) => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(s) ? 'd’' : 'de ') + s,
    list = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`;
  // The last children, all equal: “aux six enfants”, or by name when there is only one.
  const KIDS = W.KIDS.length === 1
      ? { to: `à ${W.KIDS[0].short}`, of: of(W.KIDS[0].short) }
      : { to: `aux ${words(W.KIDS.length)} enfants`, of: `des ${words(W.KIDS.length)} enfants` },
    LABEL = { record: 'Image d’archive', records: 'images d’archive', ...D.words };
  const long = (d) => {
    if (d.label) return d.label;
    if (d.date) {
      const [y, m, j] = d.date.split('-').map(Number);
      return `${j === 1 ? '1ᵉʳ' : j} ${MONTHS[m - 1]} ${y}`;
    }
    return `${d.approx ? 'vers ' : ''}${d.year}`;
  };
  const brief = (d) => d ? (d.range ? `${d.range[0]}/${String(d.range[1]).slice(2)}` : `${d.approx ? 'v. ' : ''}${d.year}`) : '?',
    town = (k) => D.places[k] ? D.places[k].name + (D.places[k].region ? ` (${D.places[k].region})` : '') : '';
  function span(n) {
    const p = n.p;
    if (p.living) return p.birth ? `${she(n) ? 'née' : 'né'} en ${p.birth.year}` : '';
    if (p.birth || p.death) return `${brief(p.birth)} – ${brief(p.death)}`;
    const a = p.attested?.at(-1);
    return a ? `${she(n) ? 'citée' : 'cité'} en ${a.year}` : 'sans date';
  }
  const full = (n) => [n.short, n.family].filter(Boolean).join(' '),
    tip = (n) => `<b>${esc(n.short)}</b> <i>${esc(n.family ?? '')}</i><span>${esc(span(n))}</span>`;
  const ORD = (g) => `${g}ᵉ`;
  function kin(n) {
    const child = she(n) ? 'Fille' : 'Fils', [M, F] = W.ROOTS, b = n.branch;
    if (n.role === 'kid') return `${child} ${of(list([b.who, b.partner].filter(Boolean).map((x) => x.short)))}`;
    if (n.role === 'branch') return `${child} ${of(M.short)} et ${F.short}`;
    if (n.role === 'partner') return `${she(n) ? 'Mère' : 'Père'} ${of(list(b.kids.map((k) => k.short)))}`;
    const w = she(n) ? 'grand-mère' : 'grand-père', by = `par ${(n.side < 0 ? M : F).short}`;
    if (n.g === 2) return `${w[0].toUpperCase()}${w.slice(1)} ${KIDS.of}`;
    return n.g <= 4 ? `${n.g === 3 ? 'Arrière-' : 'Arrière-arrière-'}${w} ${KIDS.of}, ${by}` : `${n.g} générations au-dessus ${KIDS.of}, ${by}`;
  }

  // ---- French typography: true apostrophes, raised letters
  const fr = (s) =>
    esc(s).replace(/'|&#39;/g, '’').replace(/(\d)(?:ᵉʳ|er)(?![\p{L}\d])/gu, '$1<sup>er</sup>').replace(
      /(\d)(?:ᵉ|e)(?![\p{L}\d])/gu,
      '$1<sup>e</sup>',
    );
  const years = (who) => who.map((n) => W.first(n.p)).filter(Boolean),
    range = (who) => {
      const y = years(who);
      return y.length > 1 ? `de ${Math.min(...y)} à ${Math.max(...y)}` : y.length ? `en ${y[0]}` : '';
    },
    count = (k) => `${k} ancêtre${k > 1 ? 's' : ''}`;
  const tipPlace = (t) =>
    `<b>${esc(t.land ?? t.name)}</b>${t.land ? '' : ` <i>${esc(t.region)}</i>`}<span>${count(t.who.length)}, ${range(t.who)}</span>`;

  // ---- card
  const C = $('card'), scroll = C.querySelector('.scroll');
  let shown = null, placed = null, trail = [], via = false, closing = 0;
  const name = $('c-name');
  // Keep the uncertainty mark outside the part that may be ellipsized.
  function runningTitle(label) {
    const split = label.endsWith('[?]') ? label.length - 3 : label.length;
    name.innerHTML = `<span>${esc(label.slice(0, split))}</span>${esc(label.slice(split))}`;
  }
  scroll.addEventListener('scroll', () => {
    const title = scroll.querySelector('.in:not(.out) h2');
    if (title) C.classList.toggle('scrolled', scroll.scrollTop >= title.offsetTop + title.offsetHeight);
  });
  const go = (n, extra = '') =>
      `<button class="go ${n.side < 0 ? 'gold' : n.side > 0 ? 'ivory' : ''}" data-go="${n.id}">${esc(full(n))}</button>${extra}`,
    where = (k) => W.towns[k] ? `<button class="go" data-town="${k}">${esc(town(k))}</button>` : esc(town(k));
  function fill(html, tone) {
    clearTimeout(closing);
    const first = C.hidden || C.classList.contains('leave'), old = scroll.querySelector('.in:not(.out)');
    scroll.querySelector('.out')?.remove();
    if (old && !first) {
      old.classList.add('out');
      old.inert = true;
      old.style.top = `${-scroll.scrollTop}px`;
      setTimeout(() => old.remove(), 200);
    } else old?.remove();
    const box = document.createElement('div');
    box.className = `in ${tone}`;
    box.innerHTML = html;
    scroll.append(box);
    C.classList.remove('leave', 'scrolled');
    runningTitle(shown ? full(shown) : placed.name);
    C.hidden = false;
    scroll.scrollTop = 0;
    document.body.classList.add('carded');
    if (!via) trail = [];
    via = false;
    const b = $('c-back'), t = trail.at(-1);
    b.hidden = !t;
    if (t) {
      const n = W.get(t);
      b.title = n ? full(n) : W.towns[t].name;
      b.innerHTML = `<span aria-hidden="true">←</span> <b>${esc(n?.short ?? b.title)}</b>`;
    }
    $('say').textContent = box.querySelector('h2').innerText + '. ' + (box.querySelector('.kin')?.textContent ?? '');
    if (first) Sound.play('card-in', { gain: .8, pan: .4 });
  }
  function shut() {
    shown = placed = null;
    trail = [];
    document.body.classList.remove('carded');
    if (C.hidden || C.classList.contains('leave')) return;
    C.classList.add('leave');
    closing = setTimeout(() => {
      C.hidden = true;
      C.classList.remove('leave');
      scroll.textContent = '';
    }, 220);
    Sound.play('card-out', { gain: .7, pan: .4 });
  }
  const acts = (m) => {
    const some = m.length > 4 && m.length !== 5 ? m.slice(0, 4) : m;
    return m.length
      ? `<h3 class="cap">${m.length > 1 ? `${m.length} ${LABEL.records}` : LABEL.record}</h3><div class="acts${m.length === 1 ? ' one' : ''}">${
        some.map((x, i) =>
          `<button class="act" data-act="${i}" title="${esc(x.caption)}"><span><img loading="lazy" src="data/thumbs/${
            esc(encodeURI(x.file))
          }" alt=""></span><em>${fr(x.label)}</em></button>`
        ).join('')
      }</div>${some.length < m.length ? `<button class="go all" data-act="0">Voir les ${m.length} images</button>` : ''}`
      : '';
  };
  function card(n) {
    if (!n) return shut();
    shown = n;
    placed = null;
    const p = n.p, rows = [], add = (k, v, s) => v && rows.push(`<dt>${k}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd>`), a = p.attested ?? [];
    if (!p.living) {
      if (p.birth || p.birthplace || p.birthplaceNote) {
        add(she(n) ? 'Née' : 'Né', fr(p.birth ? long(p.birth) : 'date inconnue'), p.birthplace ? where(p.birthplace) : esc(p.birthplaceNote));
      }
      if (p.death || p.deathplace) {
        add(she(n) ? 'Morte' : 'Mort', fr(p.death ? long(p.death) : 'date inconnue'), p.deathplace ? where(p.deathplace) : '');
      }
      add('Métier', fr(p.job));
      if (a.length) add(she(n) ? 'Citée' : 'Cité', a.map((x) => `${x.year}${x.what ? `, ${fr(x.what)}` : ''}`).join('<br>'));
      if (!p.birthplace && p.anchor) {
        add('Lieu', where(p.anchor.place), `${fr(p.anchor.basis)}.${p.birthplaceNote ? '' : ' Le lieu de naissance n’est pas connu.'}`);
      }
    } else if (p.birth) add(she(n) ? 'Née' : 'Né', `en ${p.birth.year}`);
    const kinfolk = [],
      put = (k, l) => {
        l = l.filter(Boolean);
        if (l.length) kinfolk.push(`<dt>${k}</dt><dd>${l.map((x) => go(x)).join('')}</dd>`);
      },
      K = W.KIDS;
    if (n.kind === 'anc') {
      const f = W.byN.get(2 * n.n), m = W.byN.get(2 * n.n + 1);
      put('Père', [f]);
      put('Mère', [m]);
      if (n.g < W.G && !(f && m)) {
        kinfolk.push(
          `<dt></dt><dd class="none">${f || m ? (f ? 'Sa mère reste inconnue.' : 'Son père reste inconnu.') : 'Ses parents restent inconnus.'}</dd>`,
        );
      }
      put('Avec', [W.byN.get(n.n ^ 1)]);
      put(
        n.g === 2 ? (W.BRANCHES.length > 1 ? 'Enfants' : 'Enfant') : W.byN.get(n.n >> 1).n % 2 ? 'Fille' : 'Fils',
        n.g === 2 ? W.BRANCHES.map((b) => b.who) : [W.byN.get(n.n >> 1)],
      );
    } else if (n.role === 'kid') put('Parents', [n.branch.who, n.branch.partner]);
    else {
      const b = n.branch;
      if (n === b.who) put('Parents', W.ROOTS);
      put('Avec', [n === b.who ? b.partner : b.who]);
      put(b.kids.length > 1 ? 'Enfants' : 'Enfant', b.kids);
    }
    const sure = p.certainty === 'record'
      ? 'Nom lu dans un acte.'
      : p.certainty === 'index'
      ? 'Aucun acte lu : index d’archives ou témoignage de la famille.'
      : '';
    fill(
      `<h2 tabindex="-1">${
        esc(n.kind === 'anc' && p.name && n.family && p.name.endsWith(n.family) ? p.name.slice(0, -n.family.length).trim() : n.short)
      }${n.family ? ` <i>${esc(n.family)}</i>` : ''}</h2><p class="kin">${fr(kin(n))}</p>${
        n.kind === 'anc' && n.g >= 4 ? `<button class="go walk" data-walk="${n.id}">Suivre ce fil jusqu’${KIDS.to}</button>` : ''
      }${rows.length ? `<dl>${rows.join('')}</dl>` : ''}<h3 class="cap">Famille</h3><dl class="kinfolk">${kinfolk.join('')}</dl>${
        p.text ? `<p class="say">${fr(p.text)}</p>` : ''
      }${K.includes(n) ? `<p class="say">Les ${ancestors} ancêtres de cet arbre sont aussi les siens.</p>` : ''}${acts(p.media ?? [])}${
        p.living
          ? ''
          : `<details><summary>Ce qu’on sait, et comment</summary><p>${sure}${p.confidence ? ` Confiance ${esc(p.confidence)}.` : ''}</p>${
            p.proof ? `<p>${fr(p.proof)}</p>` : ''
          }</details>`
      }`,
      n.side < 0 ? 'gold' : n.side > 0 ? 'ivory' : 'both',
    );
  }
  // A village, with everyone the records place there.
  function place(t) {
    shown = null;
    placed = t;
    const born = t.who.filter((n) => n.p.birthplace === t.id).length,
      rest = t.who.length - born,
      list = [...t.who].sort((a, b) => (W.first(a.p) ?? 9e3) - (W.first(b.p) ?? 9e3));
    const note = !rest
      ? ''
      : `${born ? `${born === 1 ? 'Un seul y est né de façon sûre' : `${born} y sont nés`}. ` : ''}${
        rest === 1
          ? 'Un autre y est placé par un acte, sans preuve d’une naissance ici.'
          : `${rest}${born ? ' autres' : ''} y sont placés par un acte, sans preuve d’une naissance ici.`
      }`;
    fill(
      `<h2 tabindex="-1">${esc(t.name)} <i>${esc(t.region)}</i></h2><p class="kin">${count(t.who.length)}, ${range(t.who)}</p>${
        note ? `<p class="say">${note}</p>` : ''
      }<dl class="folk">${list.map((n) => `<dt>${W.first(n.p) ?? ''}</dt><dd>${go(n)}</dd>`).join('')}</dl>`,
      'both',
    );
  }
  const head = () => C.querySelector('.in:not(.out) h2')?.focus({ preventScroll: true });
  C.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, here = shown?.id ?? placed?.id;
    if (b.id === 'c-close') {
      App.select(null);
      $('light').focus({ preventScroll: true });
    } else if (b.id === 'c-back') {
      const t = trail.pop();
      via = true;
      W.towns[t] ? App.visit(W.towns[t]) : App.select(t, { again: true });
      head();
    } else if (d.go) {
      const wide = !!placed;
      trail.push(here);
      via = true;
      App.select(d.go, wide ? { fly: true } : {});
      head();
    } else if (d.town) {
      trail.push(here);
      via = true;
      App.visit(W.towns[d.town]);
      head();
    } else if (d.walk) Tales.walk(d.walk);
    else if (d.act) records(shown.p.media, +d.act);
  });

  // ---- records, full size, from the original scans
  const V = { list: [], i: 0, x: 0, y: 0, z: 1, fit: 1, part: true, run: 0 },
    img = $('scan'),
    sheet = $('sheet'),
    spot = $('spot'),
    box = () => {
      const m = V.list[V.i], w = img.naturalWidth, h = img.naturalHeight;
      return m?.crop && (V.part || m.box) ? [m.crop[0] * w, m.crop[1] * h, m.crop[2] * w, m.crop[3] * h] : [0, 0, w, h];
    };
  function records(list, i = 0) {
    V.list = list;
    if (!$('viewer').open) {
      $('viewer').showModal();
      Sound.play('book');
    }
    App.hold(true);
    page(i, true);
  }
  function page(i, first) {
    if (!first) Sound.play('page', { pan: i > V.i ? .25 : -.25 });
    V.i = i;
    V.run++;
    V.part = true;
    const m = V.list[i], src = `${D.records ?? 'family/records'}/${encodeURI(m.file)}`;
    img.classList.remove('in');
    spot.classList.remove('on');
    img.alt = m.caption;
    $('caption').innerHTML = `<b>${fr(m.label)}</b> ${fr(m.caption)}`;
    $('v-count').textContent = `${i + 1} sur ${V.list.length}`;
    $('v-prev').disabled = i === 0;
    $('v-next').disabled = i === V.list.length - 1;
    V.mine = false;
    if (!$('viewer').contains(document.activeElement) || document.activeElement.disabled) sheet.focus({ preventScroll: true });
    for (const id of ['v-prev', 'v-next', 'v-count']) $(id).hidden = V.list.length < 2;
    $('v-part').hidden = !(m.box || m.crop);
    part();
    setTimeout(() => {
      if (V.i === i && $('viewer').open) {
        img.src = src;
        if (img.complete && img.naturalWidth) ready();
      }
    }, first ? 0 : 130);
    const n = V.list[i + 1];
    if (n) new Image().src = `${D.records ?? 'family/records'}/${encodeURI(n.file)}`;
  }
  const part = () => {
    const m = V.list[V.i];
    $('v-part').textContent = m.box
      ? (V.part ? 'Page entière' : m.several ? 'Revenir aux signatures' : 'Revenir à la signature')
      : V.part
      ? 'Image entière'
      : 'Recadrer';
  };
  function put() {
    img.style.transform = `translate(${V.x}px,${V.y}px) scale(${V.z})`;
    const m = V.list[V.i], [a, b, c, d] = box();
    img.style.clipPath = m?.crop ? `inset(${b}px ${img.naturalWidth - c}px ${img.naturalHeight - d}px ${a}px)` : '';
    if (m?.box) {
      const q = {
        '--l': V.x + m.box[0] * V.z,
        '--r': V.x + (m.box[0] + m.box[2]) * V.z,
        '--t': V.y + m.box[1] * V.z,
        '--b': V.y + (m.box[1] + m.box[3]) * V.z,
      };
      for (const k in q) spot.style.setProperty(k, `${q[k]}px`);
    }
  }
  const framed = ([a, b, c, d], k = .97, max = 9) => {
    const w = sheet.clientWidth, h = sheet.clientHeight, z = Math.min(w / (c - a), h / (d - b), max / k) * k;
    return { x: w / 2 - (a + c) / 2 * z, y: h / 2 - (b + d) / 2 * z, z };
  };
  function fit() {
    if (!img.naturalWidth) return;
    const f = framed(box());
    V.fit = f.z;
    Object.assign(V, f);
    put();
  }
  function glide(to, time = 1500) {
    const run = ++V.run,
      a = { x: V.x, y: V.y, z: V.z },
      t0 = performance.now(),
      cx = sheet.clientWidth / 2,
      cy = sheet.clientHeight / 2,
      wa = [(cx - a.x) / a.z, (cy - a.y) / a.z],
      wb = [(cx - to.x) / to.z, (cy - to.y) / to.z],
      k = to.z / a.z;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(V, to);
      return put();
    }
    const tick = (now) => {
      if (run !== V.run) return;
      const t = Math.min(1, Math.max(0, now - t0) / time),
        e = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2,
        z = a.z * k ** e,
        u = Math.abs(k - 1) < .02 ? e : (1 - k ** -e) / (1 - 1 / k);
      V.z = z;
      V.x = cx - (wa[0] + (wb[0] - wa[0]) * u) * z;
      V.y = cy - (wa[1] + (wb[1] - wa[1]) * u) * z;
      put();
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  // The page first, then the signature itself: the eye learns where it was.
  const near = (time) => {
    const s = V.list[V.i].box;
    glide(framed([s[0], s[1], s[0] + s[2], s[1] + s[3]], .52, 1.6), time);
    spot.classList.add('on');
  };
  function ready() {
    V.w = sheet.clientWidth;
    V.h = sheet.clientHeight;
    fit();
    img.classList.add('in');
    const run = ++V.run;
    if (V.list[V.i].box) {
      setTimeout(() => {
        if (run === V.run && $('viewer').open) near(1900);
      }, 1000);
    }
  }
  img.addEventListener('load', ready);
  img.addEventListener('error', () => {
    if ($('viewer').open) $('caption').textContent = 'L’image est introuvable : elle doit rester dans le dossier family/records.';
  });
  const own1 = () => {
    V.run++;
    V.mine = true;
    spot.classList.remove('on');
  };
  // A window that changes size keeps what was being looked at.
  function resized() {
    if (!$('viewer').open || !img.naturalWidth) return;
    const w = sheet.clientWidth, h = sheet.clientHeight, s = V.list[V.i].box, dx = (w - V.w) / 2, dy = (h - V.h) / 2;
    V.run++;
    V.fit = framed(box()).z;
    if (s && spot.classList.contains('on')) Object.assign(V, framed([s[0], s[1], s[0] + s[2], s[1] + s[3]], .52, 1.6));
    else if (V.mine) {
      V.x += dx;
      V.y += dy;
    } else {
      fit();
      if (s && V.part) near(900);
    }
    V.w = w;
    V.h = h;
    put();
  }
  function scale(px, py, k) {
    own1();
    const z = Math.min(Math.max(V.z * k, V.fit * .8), Math.max(4, V.fit * 8));
    V.x = px - (px - V.x) * z / V.z;
    V.y = py - (py - V.y) * z / V.z;
    V.z = z;
    put();
  }
  {
    const pts = new Map();
    let d0 = 0;
    const at = (e) => {
      const r = sheet.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    sheet.addEventListener('wheel', (e) => {
      e.preventDefault();
      scale(...at(e), Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * (e.ctrlKey ? .011 : .0024)));
    }, { passive: false });
    sheet.addEventListener('dblclick', (e) => {
      const [x, y] = at(e);
      spot.classList.remove('on');
      if (V.z > V.fit * 1.6) glide(framed(box()), 500);
      else {
        const z = V.z * 3;
        glide({ x: x - (x - V.x) * 3, y: y - (y - V.y) * 3, z }, 500);
      }
    });
    sheet.addEventListener('pointerdown', (e) => {
      sheet.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, at(e));
      d0 = 0;
      sheet.classList.add('held');
    });
    sheet.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const q = at(e);
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1) own1();
      pts.set(e.pointerId, q);
      const k = pts.size;
      V.x += (q[0] - p[0]) / k;
      V.y += (q[1] - p[1]) / k;
      put();
      if (k === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d0) scale((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / d0);
        d0 = d;
      }
    });
    for (const t of ['pointerup', 'pointercancel']) {
      sheet.addEventListener(t, (e) => {
        pts.delete(e.pointerId);
        d0 = 0;
        sheet.classList.remove('held');
      });
    }
  }
  $('v-part').onclick = () => {
    const m = V.list[V.i];
    V.part = !V.part;
    part();
    V.mine = false;
    if (m.box) {
      if (V.part) near(1100);
      else {
        spot.classList.remove('on');
        glide(framed(box()), 1000);
      }
    } else {
      const f = framed(box());
      V.fit = f.z;
      glide(f, 700);
    }
  };
  $('v-prev').onclick = () => page(V.i - 1);
  $('v-next').onclick = () => page(V.i + 1);
  $('v-close').onclick = () => $('viewer').close();
  $('viewer').addEventListener('close', () => {
    V.run++;
    App.hold(false);
    img.removeAttribute('src');
    img.classList.remove('in');
    Sound.play('close');
  });
  $('viewer').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' && V.i < V.list.length - 1) page(V.i + 1);
    if (e.key === 'ArrowLeft' && V.i) page(V.i - 1);
  });
  addEventListener('resize', resized);

  // ---- search
  const plain = (s) =>
    String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'-]/g, ' ').replace(/œ/g, 'oe').replace(/\s+/g, ' ')
      .trim();
  const index = W.nodes.filter((n) => n.kind !== 'joint').map((n) => {
    const p = n.p, y = [p.birth?.year, p.death?.year, ...(p.attested ?? []).map((a) => a.year)].filter(Boolean);
    return {
      n,
      name: plain(`${p.name ?? ''} ${n.short} ${n.family ?? ''}`),
      call: plain(full(n)),
      rest: plain([y.join(' '), p.living ? '' : [town(p.birthplace), town(p.deathplace), town(p.anchor?.place), p.job].join(' ')].join(' ')),
      text: p.living ? '' : plain(p.text),
    };
  });
  const lieux = Object.values(W.towns).map((t) => ({ t, name: plain(t.name), all: plain(`${t.name} ${t.region}`) })),
    SMALL = new Set(['mamie', 'papi', 'papy', 'grand', 'mere', 'pere', 'arriere', 'le', 'la', 'plus', 'de', 'du']);
  const ancestors = W.nodes.filter((n) => n.kind === 'anc').length,
    eldest = W.nodes.filter((n) => n.kind === 'anc' && n.p.birth).sort((a, b) => a.p.birth.year - b.p.birth.year)[0];
  const row = (n, i, small) => {
    const p = n.p, k = p.birthplace ?? p.anchor?.place;
    return `<button data-go="${n.id}"${i ? '' : ' class="on"'}><b>${
      esc(p.living ? n.short : p.name?.replace(n.family ?? '\u0000', '').trim() || n.short)
    } <i class="${n.side < 0 ? 'gold' : 'ivory'}">${esc(n.family ?? '')}</i></b><span>${esc(span(n))}</span>${
      small ? `<small>${small}</small>` : !p.living && k ? `<small>${esc(town(k))}</small>` : ''
    }</button>`;
  };
  function find() {
    const q = plain($('q').value);
    let w = q.split(' ').filter(Boolean), out = $('found');
    const big = w.filter((k) => !SMALL.has(k));
    if (big.length) w = big;
    out.scrollTop = 0;
    if (!w.length) {
      const l = [
        ...(eldest ? [[eldest.id, 'La naissance la plus ancienne', `${full(eldest)}, ${long(eldest.p.birth)}`]] : []),
        ...(D.suggestions ?? []).map((s) => [`A-${s.n}`, s.why, full(W.byN.get(s.n))]),
        ['?', 'Un ancêtre au hasard', ''],
      ];
      out.innerHTML = `<p>Un nom, un village, une année, un métier. Ou bien :</p>${
        l.map(([id, a, b]) => `<button data-go="${id}"><b>${a}</b><span>${esc(b)}</span></button>`).join('')
      }`;
      return;
    }
    const score = (x) => {
      let s = 0;
      for (const k of w) {
        const words = x.name.split(' ');
        if (words.includes(k)) s += 0;
        else if (words.some((v) => v.startsWith(k))) s += .5;
        else if (x.name.includes(k)) s += 1;
        else if ((` ${x.rest}`).includes(` ${k}`)) s += 2;
        else if (k.length > 3 && (` ${x.text}`).includes(` ${k}`)) s += 3;
        else return null;
      }
      return s - (` ${x.call} `.includes(` ${q} `) ? 2 : 0) + x.n.g * .001;
    };
    const spots = lieux.filter((x) => w.every((k) => (` ${x.all}`).includes(` ${k}`))).sort((a, b) => b.t.who.length - a.t.who.length).slice(0, 8),
      r = index.map((x) => [score(x), x]).filter((x) => x[0] !== null).sort((a, b) => a[0] - b[0]);
    const said = (x) => {
      const k = w.find((k) => !x.name.includes(k) && !(` ${x.rest}`).includes(` ${k}`));
      if (!k) return '';
      const s = x.n.p.text.split(/(?<=[.;])\s+/).find((s) => (` ${plain(s)}`).includes(` ${k}`));
      return s ? fr(s) : '';
    };
    out.innerHTML =
      spots.map((x, i) =>
        `<button data-town="${x.t.id}"${i ? '' : ' class="on"'}><b>${esc(x.t.name)} <i class="soft">${esc(x.t.region)}</i></b><span>${
          count(x.t.who.length)
        }</span></button>`
      ).join('') + r.slice(0, 60).map(([, x], i) => row(x.n, i + spots.length, said(x))).join('') +
      (r.length > 60 ? `<p>${r.length} personnes. Précisez pour voir les autres.</p>` : '') +
      (spots.length || r.length ? '' : '<p>Rien de ce nom dans l’arbre.</p>');
  }
  // Tab and the arrow keys always agree on which result Enter will open.
  const found = $('found');
  function choose(b) {
    found.querySelector('.on')?.classList.remove('on');
    b.classList.add('on');
  }
  found.addEventListener('focusin', (e) => {
    if (e.target.matches('button')) choose(e.target);
  });
  $('q').addEventListener('input', find);
  $('search').addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && e.target === $('q')) {
      e.preventDefault();
      found.querySelector('.on')?.click();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const l = [...found.querySelectorAll('button')];
      if (!l.length) return;
      const i = l.indexOf(found.querySelector('.on')), down = e.key === 'ArrowDown', next = l[i + (down ? 1 : -1)] ?? l[down ? 0 : l.length - 1];
      if (e.target === $('q')) {
        choose(next);
        next.scrollIntoView({ block: 'nearest' });
      } else next.focus();
    }
  });
  $('found').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $('search').close();
    Tales.leave();
    if (b.dataset.town) App.visit(W.towns[b.dataset.town]);
    else {
      let id = b.dataset.go;
      if (id === '?') {
        const l = W.nodes.filter((n) => n.kind === 'anc' && n.g > Math.min(4, W.G - 1));
        id = l[Math.random() * l.length | 0].id;
      }
      App.select(id, { fly: true, again: true, wait: 1.3 });
    }
    head();
  });
  const search = () => {
    stories(false);
    App.skip();
    opened(true);
    $('search').showModal();
    Sound.play('open', { gain: .8 });
    $('q').value = '';
    find();
    $('q').focus();
  };
  $('search').addEventListener('click', (e) => {
    if (e.target === $('search')) $('search').close();
  });
  $('search').addEventListener('close', () => Sound.play('close', { gain: .7 }));

  // ---- header, hints, address
  const born = W.nodes.filter((n) => n.town && n.p.birthplace).length, cited = W.nodes.filter((n) => n.town && !n.p.birthplace).length;
  const HINT = {
    fan: [
      `Or, la famille ${of(W.ROOTS[0].short)}. Ivoire, celle ${of(W.ROOTS[1].short)}. Cliquez sur une lumière pour suivre son fil.`,
      `Or : ${W.ROOTS[0].short}. Ivoire : ${W.ROOTS[1].short}. Touchez une lumière.`,
    ],
    map: [
      `Une lumière pleine est à son lieu de naissance (${born}). Une lumière voilée est au lieu d’un acte (${cited}). Les fils sont des liens de famille, pas des itinéraires.`,
      'Les fils sont des liens de famille, pas des itinéraires.',
    ],
    time: [
      'Un trait plein va de la naissance à la mort. Un trait qui s’efface suit les seules années connues. Sans naissance connue, la lumière se place au plus tard à celle de l’enfant.',
      'Un trait plein va de la naissance à la mort.',
    ],
  };
  function view(v) {
    for (const b of document.querySelectorAll('#views button')) b.setAttribute('aria-pressed', b.dataset.view === v);
    const h = $('hint'), s = HINT[v][App.small ? 1 : 0];
    if (h.textContent && h.textContent !== s) {
      h.classList.add('turn');
      setTimeout(() => {
        h.textContent = HINT[App.view][App.small ? 1 : 0];
        h.classList.remove('turn');
      }, 260);
    } else h.textContent = s;
    moved();
  }
  const moved = () => {
    const far = !App.cams[App.view].atHome;
    document.body.classList.toggle('far', far);
    $('hint').classList.toggle('dim', far && App.view === 'map');
    $('hint').classList.toggle('off', far && App.view !== 'map');
  };
  function stories(open = $('stories').hidden) {
    if ($('stories').hidden === !open) return;
    $('stories').hidden = !open;
    $('b-stories').setAttribute('aria-expanded', open);
    Sound.play(open ? 'open' : 'close', { gain: .7 });
    if (open) {
      $('stories').innerHTML = Tales.list.map((t, i) => `<button data-tale="${i}"><b>${t.when}</b><span>${t.name}</span><em>${t.line}</em></button>`)
        .join('');
    }
  }
  $('stories').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tale]');
    if (b) {
      stories(false);
      Tales.start(+b.dataset.tale);
    }
  });
  $('views').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    stories(false);
    if (Tales.on) {
      Tales.stop(true);
      if (b.dataset.view !== App.view) App.setView(b.dataset.view, { home: true });
      else {
        App.goHome();
        route();
        moved();
      }
      return;
    }
    if (b.dataset.view === App.view) {
      App.goHome();
      moved();
    } else App.setView(b.dataset.view);
  });
  $('b-search').onclick = search;
  $('b-stories').onclick = (e) => {
    e.stopPropagation();
    App.skip();
    opened(true);
    stories();
  };
  $('b-sound').onclick = async () => {
    await sound(!Sound.on);
    if (Sound.on) Sound.play('ignite', { gain: .7 });
  };
  $('z-in').onclick = () => App.zoomSoft(...App.mid, 1.8);
  $('z-out').onclick = () => App.zoomSoft(...App.mid, 1 / 1.8);
  $('z-all').onclick = () => {
    App.goHome();
    moved();
  };
  document.addEventListener('pointerdown', (e) => {
    document.body.classList.remove('tabbed');
    if (!$('stories').hidden && !e.target.closest('#stories, #b-stories')) stories(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') document.body.classList.add('tabbed');
    if (document.querySelector('dialog[open]')) return;
    const at = document.activeElement,
      free = !at?.closest('input, #stories, #tale, #opening'),
      stop = () => {
        e.preventDefault();
        e.stopPropagation();
      };
    if (Opening.on) {
      if (Opening.door) {
        if (e.key === 'Enter' && at?.tagName !== 'BUTTON') {
          stop();
          enter();
        }
      } else if (['Escape', 'Enter', ' '].includes(e.key)) {
        stop();
        leap();
      }
      return;
    }
    if (e.key === 'Escape') {
      if (!$('stories').hidden) {
        stories(false);
        $('b-stories').focus();
      } else if (Tales.on) Tales.stop();
      else {
        App.select(null);
        $('light').focus({ preventScroll: true });
      }
    } else if (((e.key === '/' && !e.metaKey) || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && at?.tagName !== 'INPUT') {
      stop();
      search();
    } else if (Tales.on) {
      if (e.repeat && /^Arrow/.test(e.key)) stop();
      else if (e.key === 'ArrowRight') {
        stop();
        Tales.next();
      } else if (e.key === 'ArrowLeft') {
        stop();
        Tales.back();
      }
    } else if (free && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (/^Arrow/.test(e.key)) {
        stop();
        via = !!shown;
        App.walk(e.key);
        via = false;
      } else if (e.key === '+' || e.key === '=') {
        stop();
        $('z-in').click();
      } else if (e.key === '-') {
        stop();
        $('z-out').click();
      } else if (e.key === '0') {
        stop();
        $('z-all').click();
      } else if (/^[ect]$/i.test(e.key)) {
        stop();
        document.querySelector(`[data-view=${{ e: 'fan', c: 'map', t: 'time' }[e.key.toLowerCase()]}]`).click();
      }
    }
  }, true);
  addEventListener('wheel', (e) => {
    if (e.ctrlKey) e.preventDefault();
  }, { passive: false }); // a pinch belongs to the picture, not to the page
  // The address follows what is on screen, so that Back goes back in the family rather than out of it.
  const WORD = { fan: 'eventail', map: 'carte', time: 'temps' };
  let own = '';
  function route(replace) {
    own = Tales.on ? `#${Tales.slug}` : `#${WORD[App.view]}${placed ? `/lieu/${placed.id}` : App.sel ? `/${App.sel.id}` : ''}`;
    if (!location.hash && !replace && own !== '#eventail') history.replaceState(null, '', '#eventail');
    if (location.hash !== own) history[replace || !location.hash ? 'replaceState' : 'pushState'](null, '', own);
  }
  function read(first) {
    let s = '';
    try {
      s = decodeURIComponent(location.hash.slice(1));
    } catch { /* a broken address opens the fan */ }
    own = location.hash;
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    stories(false);
    const [v, id, t] = s.split('/'), k = Object.keys(WORD).find((x) => WORD[x] === v) ?? 'fan';
    if (v === 'recit') {
      const i = Tales.list.findIndex((t) => t.slug === `recit/${id}`);
      if (i >= 0) {
        App.skip();
        Tales.start(i);
        return;
      }
    }
    if (v === 'fil' && W.get(id)?.kind === 'anc' && W.get(id).g > 3) {
      App.skip();
      Tales.walk(id);
      return;
    }
    if (first && k === 'fan' && !W.get(id)?.p) return;
    App.skip();
    Tales.leave();
    if (id === 'lieu' && W.towns[t]) {
      App.visit(W.towns[t], { quiet: true });
      return;
    }
    const n = W.get(id)?.p ? id : null;
    if (!n) App.select(null, { quiet: true });
    if (k !== App.view) App.setView(k, { quiet: true, home: true });
    if (n) App.select(n, { fly: true, quiet: true });
  }
  addEventListener('hashchange', () => {
    if (location.hash !== own) read();
  });
  let open = false;
  const O = $('opening');
  function opened(now) {
    if (now) O.hidden = true;
    if (open) return;
    open = true;
    asleep(false);
    O.classList.add('gone');
    O.classList.remove('hands');
    document.body.classList.remove('intro');
    setTimeout(() => {
      if (open) O.hidden = true;
    }, 1200);
  }
  // The tools are out of reach while they are out of sight.
  const asleep = (v) => {
    for (const k of ['top', 'zoom']) $(k).inert = v;
  };
  // Leaving the opening, or playing it again, goes through the dark: never a cut.
  let dark = 0;
  function dip(f) {
    if (dark) return;
    document.body.classList.add('dip');
    dark = setTimeout(() => {
      f();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          document.body.classList.remove('dip');
          dark = 0;
        })
      );
    }, 240);
  }
  const leap = () => {
    Sound.hush();
    dip(() => {
      App.skip();
      opened();
    });
  };
  function enter() {
    O.classList.add('run');
    Opening.go();
    $('light').focus({ preventScroll: true });
  }
  async function sound(want) {
    const b = $('b-sound');
    b.setAttribute('aria-pressed', want);
    try {
      b.setAttribute('aria-pressed', await Sound.toggle(want));
    } catch {
      b.setAttribute('aria-pressed', false);
    }
  }
  $('o-sound').onclick = async () => {
    await sound(true);
    enter();
  };
  $('o-silent').onclick = enter;
  $('o-skip').onclick = leap;
  $('b-title').onclick = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return document.querySelector('[data-view=fan]').click();
    if (dark || Opening.on) return;
    stories(false);
    Sound.hush();
    dip(() => {
      Tales.leave();
      open = false;
      asleep(true);
      O.className = 'run';
      O.hidden = false;
      document.body.classList.add('intro');
      App.replay();
      route(true);
      $('light').focus({ preventScroll: true });
    });
  };
  const api = {
    words,
    of,
    KIDS,
    card,
    place,
    tip,
    tipPlace,
    view,
    moved,
    route,
    opened,
    leap,
    records,
    esc,
    fr,
    full,
    long,
    town,
    get placed() {
      return placed;
    },
    get story() {
      return Tales.on;
    },
  };
  document.querySelector('.o-sub').textContent = `${ancestors} ancêtres, ${words(W.G + 1)} générations`;
  document.title = D.title ?? document.title;
  for (const e of document.querySelectorAll('.o-title, #b-title')) e.textContent = document.title;
  $('b-stories').hidden = !Tales.list.length;
  for (const e of document.querySelectorAll('.notice')) {
    e.textContent = D.notice ?? '';
    e.hidden = !D.notice;
  }
  $('viewer').setAttribute('aria-label', LABEL.record);
  $('viewer').querySelector('.cap').textContent = LABEL.record;
  {
    const o = LABEL.opening, c = document.querySelector('.o-cap');
    c.hidden = !o;
    if (o) {
      c.querySelector('.cap').textContent = o[0];
      c.querySelector('i').textContent = o[1];
    }
  }
  document.body.classList.add('intro');
  queueMicrotask(async () => {
    asleep(true);
    if (!await App.start()) return;
    view('fan');
    read(true);
    if (App.birth >= 99) opened();
    else $('o-sound').focus({ preventScroll: true });
  });
  return api;
})();
