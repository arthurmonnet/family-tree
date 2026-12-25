// The words of the page, in English and in French. English is the default; ?lang=fr opens the page in French, and the choice is kept.
// Any text in DATA may be a plain string, or one text per language: { en: '…', fr: '…' }. To add a language, add an entry to WORDS.
const Lang = (() => {
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const WORDS = {
    en: (() => {
      const COUNT =
          'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'
            .split(' '),
        MONTHS = 'January February March April May June July August September October November December'.split(' '),
        words = (n) => COUNT[n] ?? String(n),
        and = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`,
        kids = (l) => l.length === 1 ? l[0] : `the ${words(l.length)} children`,
        her = (she) => she ? 'Her' : 'His';
      return {
        other: { id: 'fr', short: 'FR', name: 'Français' },
        title: 'Family tree',
        keys: { f: 'fan', m: 'map', t: 'time' },
        words,
        day: (d, m, y) => `${d} ${MONTHS[m - 1]} ${y}`,
        about: 'about',
        around: (y) => `about ${y}`,
        circa: (y) => `c. ${y}`,
        born: (she, y) => `born in ${y}`,
        cited: (she, y) => `recorded in ${y}`,
        undated: 'no date',
        noDate: 'date unknown',
        child: (she, parents) => `${she ? 'Daughter' : 'Son'} of ${and(parents)}`,
        parent: (she, children) => `${she ? 'Mother' : 'Father'} of ${and(children)}`,
        kin: (g, she, l, by) => {
          const w = she ? 'grandmother' : 'grandfather';
          return g === 2
            ? `${cap(w)} of ${kids(l)}`
            : g <= 4
            ? `${g === 3 ? 'Great-' : 'Great-great-'}${w} of ${kids(l)}, through ${by}`
            : `${g} generations above ${kids(l)}, through ${by}`;
        },
        span: (a, b) => a === b ? `in ${a}` : `${a} to ${b}`,
        ancestors: (n) => n > 1 ? 'ancestors' : 'ancestor',
        // card
        Born: () => 'Born',
        Died: () => 'Died',
        Cited: () => 'Recorded',
        job: 'Trade',
        place: 'Place',
        elsewhere: 'The birthplace is not known.',
        father: 'Father',
        mother: 'Mother',
        noMother: (she) => `${her(she)} mother is still unknown.`,
        noFather: (she) => `${her(she)} father is still unknown.`,
        noParents: (she) => `${her(she)} parents are still unknown.`,
        with: 'With',
        children: (n) => n > 1 ? 'Children' : 'Child',
        offspring: (she) => she ? 'Daughter' : 'Son',
        parents: 'Parents',
        family: 'Family',
        follow: (l) => `Follow this thread down to ${kids(l)}`,
        theirs: (n) => `The ${n} ancestors of this tree are theirs too.`,
        how: 'What we know, and how',
        read: 'Name read in a record.',
        indexed: 'No record read: an archive index, or what the family says.',
        confidence: (k) => `Confidence: ${k}.`,
        levels: { high: 'high', good: 'good', medium: 'medium', low: 'low' },
        placed: (born, rest) =>
          `${born ? `${born === 1 ? 'Only one was certainly born here' : `${born} were born here`}. ` : ''}${
            rest === 1
              ? `${born ? 'Another' : 'One'} is placed here by a record, with no proof of a birth here.`
              : `${rest}${born ? ' others' : ''} are placed here by a record, with no proof of a birth here.`
          }`,
        // records
        record: 'Archive image',
        records: 'archive images',
        seeAll: (n) => `See all ${n} images`,
        nth: (i, n) => `${i} of ${n}`,
        whole: 'Whole page',
        toHand: 'Back to the signature',
        toHands: 'Back to the signatures',
        wholeImage: 'Whole image',
        crop: 'Crop',
        lost: (dir) => `This image is missing: it should be in ${dir}.`,
        // search
        oldest: 'The oldest birth',
        anyone: 'An ancestor at random',
        ask: 'A name, a village, a year, a trade. Or:',
        many: (n) => `${n} people. Add a word to narrow it down.`,
        nobody: 'Nothing by that name in the tree.',
        // hints
        fan: (a, b) => `Gold, ${a}’s family. Ivory, ${b}’s. Click a light to follow its thread.`,
        fanShort: (a, b) => `Gold: ${a}. Ivory: ${b}. Touch a light.`,
        map: (born, cited) =>
          `A full light stands where someone was born (${born}). A dim one stands where a record names them (${cited}). Threads are family ties, not journeys.`,
        mapShort: 'Threads are family ties, not journeys.',
        time:
          'A solid line runs from birth to death. A fading one covers only the years we know. With no known birth, a light stands no later than the child’s.',
        timeShort: 'A solid line runs from birth to death.',
        subtitle: (n, g) => `${n} ancestors, ${words(g)} generations`,
        // stories
        next: 'Next',
        nextStory: 'Next story',
        nextThread: 'Another thread',
        leave: 'Leave',
        toTree: 'Back to the tree',
        walked: (name, l, g) => `From ${name} to ${kids(l)}, ${words(g)} generations.`,
        unit: ['line', 'lines'],
        apart: 'lines between them',
        // on the canvas
        nowhere: 'place unknown',
        offMap: 'off the map',
      };
    })(),

    fr: (() => {
      const COUNT = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt'
          .split(' '),
        MONTHS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' '),
        words = (n) => COUNT[n] ?? String(n),
        and = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`,
        of = (s) => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(s) ? 'd’' : 'de ') + s,
        to = (l) => l.length === 1 ? `à ${l[0]}` : `aux ${words(l.length)} enfants`,
        from = (l) => l.length === 1 ? of(l[0]) : `des ${words(l.length)} enfants`;
      return {
        other: { id: 'en', short: 'EN', name: 'English' },
        title: 'Arbre de famille',
        keys: { e: 'fan', c: 'map', t: 'time' },
        words,
        day: (d, m, y) => `${d === 1 ? '1ᵉʳ' : d} ${MONTHS[m - 1]} ${y}`,
        about: 'vers',
        around: (y) => `vers ${y}`,
        circa: (y) => `v. ${y}`,
        born: (she, y) => `${she ? 'née' : 'né'} en ${y}`,
        cited: (she, y) => `${she ? 'citée' : 'cité'} en ${y}`,
        undated: 'sans date',
        noDate: 'date inconnue',
        child: (she, parents) => `${she ? 'Fille' : 'Fils'} ${of(and(parents))}`,
        parent: (she, children) => `${she ? 'Mère' : 'Père'} ${of(and(children))}`,
        kin: (g, she, l, by) => {
          const w = she ? 'grand-mère' : 'grand-père';
          return g === 2
            ? `${cap(w)} ${from(l)}`
            : g <= 4
            ? `${g === 3 ? 'Arrière-' : 'Arrière-arrière-'}${w} ${from(l)}, par ${by}`
            : `${g} générations au-dessus ${from(l)}, par ${by}`;
        },
        span: (a, b) => a === b ? `en ${a}` : `de ${a} à ${b}`,
        ancestors: (n) => n > 1 ? 'ancêtres' : 'ancêtre',
        Born: (she) => she ? 'Née' : 'Né',
        Died: (she) => she ? 'Morte' : 'Mort',
        Cited: (she) => she ? 'Citée' : 'Cité',
        job: 'Métier',
        place: 'Lieu',
        elsewhere: 'Le lieu de naissance n’est pas connu.',
        father: 'Père',
        mother: 'Mère',
        noMother: () => 'Sa mère reste inconnue.',
        noFather: () => 'Son père reste inconnu.',
        noParents: () => 'Ses parents restent inconnus.',
        with: 'Avec',
        children: (n) => n > 1 ? 'Enfants' : 'Enfant',
        offspring: (she) => she ? 'Fille' : 'Fils',
        parents: 'Parents',
        family: 'Famille',
        follow: (l) => `Suivre ce fil jusqu’${to(l)}`,
        theirs: (n) => `Les ${n} ancêtres de cet arbre sont aussi les siens.`,
        how: 'Ce qu’on sait, et comment',
        read: 'Nom lu dans un acte.',
        indexed: 'Aucun acte lu : index d’archives ou témoignage de la famille.',
        confidence: (k) => `Confiance ${k}.`,
        levels: { high: 'élevée', good: 'bonne', medium: 'moyenne', low: 'faible' },
        placed: (born, rest) =>
          `${born ? `${born === 1 ? 'Un seul y est né de façon sûre' : `${born} y sont nés`}. ` : ''}${
            rest === 1
              ? `Un ${born ? 'autre' : 'seul'} y est placé par un acte, sans preuve d’une naissance ici.`
              : `${rest}${born ? ' autres' : ''} y sont placés par un acte, sans preuve d’une naissance ici.`
          }`,
        record: 'Image d’archive',
        records: 'images d’archive',
        seeAll: (n) => `Voir les ${n} images`,
        nth: (i, n) => `${i} sur ${n}`,
        whole: 'Page entière',
        toHand: 'Revenir à la signature',
        toHands: 'Revenir aux signatures',
        wholeImage: 'Image entière',
        crop: 'Recadrer',
        lost: (dir) => `L’image est introuvable : elle doit rester dans ${dir}.`,
        oldest: 'La naissance la plus ancienne',
        anyone: 'Un ancêtre au hasard',
        ask: 'Un nom, un village, une année, un métier. Ou bien :',
        many: (n) => `${n} personnes. Précisez pour voir les autres.`,
        nobody: 'Rien de ce nom dans l’arbre.',
        fan: (a, b) => `Or, la famille ${of(a)}. Ivoire, celle ${of(b)}. Cliquez sur une lumière pour suivre son fil.`,
        fanShort: (a, b) => `Or : ${a}. Ivoire : ${b}. Touchez une lumière.`,
        map: (born, cited) =>
          `Une lumière pleine est à son lieu de naissance (${born}). Une lumière voilée est au lieu d’un acte (${cited}). Les fils sont des liens de famille, pas des itinéraires.`,
        mapShort: 'Les fils sont des liens de famille, pas des itinéraires.',
        time:
          'Un trait plein va de la naissance à la mort. Un trait qui s’efface suit les seules années connues. Sans naissance connue, la lumière se place au plus tard à celle de l’enfant.',
        timeShort: 'Un trait plein va de la naissance à la mort.',
        subtitle: (n, g) => `${n} ancêtres, ${words(g)} générations`,
        next: 'Suivant',
        nextStory: 'Récit suivant',
        nextThread: 'Un autre fil',
        leave: 'Quitter',
        toTree: 'Revenir à l’arbre',
        walked: (name, l, g) => `${cap(of(name))} ${to(l)}, ${words(g)} générations.`,
        unit: ['ligne', 'lignes'],
        apart: 'lignes les séparent',
        nowhere: 'lieu inconnu',
        offMap: 'hors de la carte',
        // index.html is written in English: its other languages, by data-t key
        page: {
          tree: 'Arbre de la famille. Flèche haut : le père. Flèche droite : la mère. Flèche bas : l’enfant. Plus et moins : approcher, reculer.',
          replay: 'Revoir l’ouverture',
          views: 'Vues',
          fan: 'Éventail',
          map: 'Carte',
          time: 'Temps',
          search: 'Chercher',
          stories: 'Récits',
          sound: 'Son',
          all: 'Tout voir',
          out: 'Reculer',
          in: 'Approcher',
          withSound: 'Entrer avec le son',
          silent: 'Entrer en silence',
          skip: 'Passer',
          story: 'Récit',
          next: 'Suivant',
          act: 'Voir l’acte',
          back: 'Retour',
          leave: 'Quitter',
          card: 'Fiche',
          close: 'Fermer',
          find: 'Chercher un ancêtre',
          ask: 'Un nom, un village, une année',
          previous: 'Précédente',
          following: 'Suivante',
          whole: 'Page entière',
          nolight: 'Cette page dessine avec la carte graphique (WebGL 2), qui n’est pas disponible ici. Essayez un navigateur récent.',
        },
      };
    })(),
  };

  const DEFAULT = 'en',
    KEY = 'family-tree-language',
    kept = (f) => {
      try {
        return f();
      } catch { /* storage may be closed to the page */ }
    };
  const asked = new URLSearchParams(location.search).get('lang') ?? kept(() => localStorage.getItem(KEY)),
    id = Object.hasOwn(WORDS, asked) ? asked : DEFAULT;
  const T = WORDS[id];
  // One text per language becomes the text of this one, or the first there is.
  const pick = (v) => {
    if (Array.isArray(v)) return v.map(pick);
    if (!v || typeof v !== 'object') return v;
    const k = Object.keys(v);
    if (k.length && k.every((x) => Object.hasOwn(WORDS, x))) return v[id] ?? v[DEFAULT] ?? v[k[0]];
    return Object.fromEntries(k.map((x) => [x, pick(v[x])]));
  };
  const { map, ...rest } = window.DATA;
  window.DATA = { ...pick(rest), map };

  document.documentElement.lang = id;
  if (T.page) {
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = T.page[e.dataset.t];
    for (const e of document.querySelectorAll('[data-t-attr]')) {
      for (const [attr, key] of e.dataset.tAttr.split(' ').map((s) => s.split(':'))) e.setAttribute(attr, T.page[key]);
    }
  }
  // The page starts again in the other language, at the same address. Once the tree is open, the opening does not play again.
  const SKIP = `${KEY}-skip`, resumed = kept(() => sessionStorage.getItem(SKIP)) === '1';
  kept(() => sessionStorage.removeItem(SKIP));
  function change() {
    const to = T.other.id;
    kept(() => localStorage.setItem(KEY, to));
    kept(() => Opening.on || sessionStorage.setItem(SKIP, '1'));
    const url = `${location.pathname}${to === DEFAULT ? '' : `?lang=${to}`}${location.hash}`, same = !!location.search === (to !== DEFAULT);
    if (same) location.reload();
    else location.replace(location.protocol === 'file:' ? `file://${url}` : url);
  }
  for (const b of document.querySelectorAll('.lang')) {
    b.textContent = b.id === 'b-lang' ? T.other.short : T.other.name;
    b.lang = T.other.id;
    b.title = T.other.name;
    b.setAttribute('aria-label', T.other.name);
    b.onclick = change;
  }
  return { id, T, WORDS, resumed };
})();
