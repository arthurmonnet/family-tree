#!/usr/bin/env python3
"""Invents the demo family: python3 demo/make.py

Nobody here ever lived. The names, villages, years, land, handwriting and register pages are all made up by this script,
and the same seed always makes the same family. It writes family/ (family.json, hands/, records/), which build.py then
turns into what the page reads. To show your own tree, replace family/ and skip this script.

Needs NumPy and Pillow, and the script typefaces that come with macOS. Its output is in the repository, so nobody has to run it.
"""
import json, math, random, shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'family'
R = random.Random(20260)
N = np.random.default_rng(20260)
YEAR = 2026

# ---------------------------------------------------------------- the land, in kilometres (x to the east, y to the south)
STEP = 3.0
xs, ys = np.arange(-560, 561, STEP), np.arange(-600, 601, STEP)
X, Y = np.meshgrid(xs, ys)

def noise(cell, seed):
    """Smooth value noise on the grid."""
    g = np.random.default_rng(seed).random((int(1300 / cell) + 4, int(1300 / cell) + 4))
    u, v = (X + 620) / cell, (Y + 640) / cell
    i, j = u.astype(int), v.astype(int)
    f, h = u - i, v - j
    f, h = f * f * f * (f * (f * 6 - 15) + 10), h * h * h * (h * (h * 6 - 15) + 10)
    return (g[j, i] * (1 - f) + g[j, i + 1] * f) * (1 - h) + (g[j + 1, i] * (1 - f) + g[j + 1, i + 1] * f) * h - .5

def segments(field, level, keep=None):
    """Marching squares: the loose segments where the field crosses the level."""
    f, out = field - level, []
    s = f > 0
    for j, i in zip(*np.nonzero((s[:-1, :-1] != s[:-1, 1:]) | (s[1:, :-1] != s[1:, 1:]) | (s[:-1, :-1] != s[1:, :-1]))):
        if keep is not None and not keep[j:j + 2, i:i + 2].all(): continue
        c = [(i, j, f[j, i]), (i + 1, j, f[j, i + 1]), (i + 1, j + 1, f[j + 1, i + 1]), (i, j + 1, f[j + 1, i])]
        p = []
        for (x0, y0, a), (x1, y1, b) in zip(c, c[1:] + c[:1]):
            if (a > 0) != (b > 0):
                t = a / (a - b)
                p.append((round(xs[0] + STEP * (x0 + (x1 - x0) * t), 2), round(ys[0] + STEP * (y0 + (y1 - y0) * t), 2)))
        out += [(p[k], p[k + 1]) for k in range(0, len(p) - 1, 2)]
    return out

def chains(segs):
    """Loose segments, end to end."""
    at = {}
    for k, (a, b) in enumerate(segs):
        at.setdefault(a, []).append(k); at.setdefault(b, []).append(k)
    used, lines = set(), []
    for k in range(len(segs)):
        if k in used: continue
        used.add(k); line = list(segs[k])
        for back in (False, True):
            while True:
                end = line[0] if back else line[-1]
                n = next((q for q in at[end] if q not in used), None)
                if n is None: break
                used.add(n); a, b = segs[n]; p = b if a == end else a
                line.insert(0, p) if back else line.append(p)
        lines.append(line)
    return lines

def distance(points):
    p, q = np.array(points), np.stack([X.ravel(), Y.ravel()], 1)
    return np.concatenate([np.sqrt(((q[i:i + 4000, None] - p[None]) ** 2).sum(2).min(1)) for i in range(0, len(q), 4000)]).reshape(X.shape)

def land():
    bay = lambda x, y, r: np.exp(-((X - x) ** 2 + (Y - y) ** 2) / r ** 2)
    f = 1.02 - np.hypot(X / 400, Y / 455) ** 1.7 + 1.05 * noise(330, 5) + .62 * noise(150, 12) + .34 * noise(62, 13) + .17 * noise(26, 14) + .09 * noise(11, 15)
    f += -.75 * bay(-395, 60, 120) - .55 * bay(300, -245, 105) - .45 * bay(130, 420, 90) + .40 * bay(-255, -330, 110) + .35 * bay(345, 160, 100)
    lines = [l for l in chains(segments(f, 0)) if len(l) > 16]
    d = distance([p for l in lines for p in l[::2]])
    inside = f > 0
    waters = [segments(np.where(inside, 0, d), v, ~inside) for v in (5.5, 12, 20, 30, 42.5, 58)]
    high = np.where(inside, d, 0) + 26 * noise(120, 21) + 11 * noise(40, 22)
    gy, gx = np.gradient(high, STEP)
    rivers = []
    for x, y in ((-60, -150), (90, -60), (40, 120), (-150, 170), (150, 60)):
        line, vx, vy = [(x, y)], 0, 0
        for _ in range(400):
            i, j = int((x - xs[0]) / STEP), int((y - ys[0]) / STEP)
            if not inside[j, i]: break
            a, b = -gx[j, i], -gy[j, i]; n = math.hypot(a, b) or 1
            vx, vy = .86 * vx + .14 * a / n, .86 * vy + .14 * b / n; n = math.hypot(vx, vy) or 1
            x, y = x + 2.6 * vx / n, y + 2.6 * vy / n; line.append((x, y))
        if len(line) < 390: rivers.append(line)
    flat = lambda l: [round(c, 1) for p in l for c in p]
    return dict(coast=[flat(l) for l in lines], border=[], rivers=[flat(l) for l in rivers], waters=[[round(c, 1) for s in w for p in s for c in p] for w in waters]), inside, d

# ---------------------------------------------------------------- villages
PLACES = {
    'Haute-Varse': [(-70, -205), ['Corbrune', 'Vaudelain', 'Saint-Ormel', 'Montrouel', 'Brasleux']],
    'Pays de Quérance': [(-245, -105), ['Quérance', 'Aubrelles', 'Plessac-le-Haut', 'Trévaugon']],
    'Les Marelles': [(150, -120), ['Marelle', 'Fontorbe', 'Sauvigneul', 'Orcenay']],
    'Bas-Courlay': [(35, 95), ['Courlay-le-Vieux', 'Bramefont', 'Lussandre', 'Vernoison', 'Échalieu']],
    'Côte d’Esquin': [(-175, 265), ['Port-Esquin', 'Kerlaudan', 'Saint-Mévrin']],
    'Val d’Ambrelle': [(215, 175), ['Grand-Ambrel', 'Rochecline', 'Tournesac']],
}
FAMILIES = """Corvesan Talabard Brastel Quisac Elvany Morvanchet Lignereuil Pastourel Vauquelande Ferronay Brissandre Coudrelle Tressagny Malvoisin
Garambel Orsenne Plumereau Sauvelain Ribaucel Chantelouve Marsonnier Vieuxmont Dauzelle Estrabaud Grisolain Hautecourbe Jonquerel Lormelin Mirandol Noirville
Ozanneau Perdrizet Quérouart Roquevaire Savourel Tournebroc Urvalon Verdelet Wastrain Aigremont Barbezan Cassaignol Dromelet Escoubier Fauvernay Gravelois
Hennequart Issarlat Joncheray Laverdine Mazerolle Nantissard Orbeval Poncelin Quintaudon Rambervelle Soulaignac Trémouillet Vassivel Brindelois Charmoiseau
Doublevent Entraygue Fontanelle Guérandier Hurtevent Loubressac Montaigrel Pierrefeu Ravinel Solignard Tartaron Valbrègue Clairambel Rouvrelin Passelaigue
Beaurevel Cormarin Desgranchais Flamichon Grandpraz Laubépin Merisier Outrelande Pommerieux Rochebrand Sarrasquet Thorigneul Vermandel Bellegambe Crèvecœur
Dampleix Froidmantel Gâtechair Hautevigne Louvencel Maupertin Nivellard Oiselier Peyrolade Ruissel Taillevent Vigneroux Auberive Bouquerel Combelas Daguenel""".split()
MEN = {1600: 'Toussaint Gaspard Balthazar Ambroise Barnabé Gédéon Lubin Mathurin Sébastien Blaise Fiacre Gervais Hilaire Léger Médard Quentin Urbain Vivien Anselin Arnoul Aubin Bertrand Cosme Damien Didier Éloi Florent Gatien Géraud Gilles Hector Josse Lazare Lienard Marin Maurille Nicaise Noël Odon Pacôme Rémy Roch Samson Servais Simon Thibault Tristan Yves'.split(),
       1780: 'Anselme Isidore Hippolyte Théophile Aristide Évariste Casimir Honoré Prosper Zéphirin Achille Clovis Félicien Gustave Octave Ferdinand Narcisse Valère Alcide Alphonse Amédée Anatole Armand Augustin Basile Camille Constant Cyprien Désiré Edmond Émilien Ernest Fulgence Germain Gratien Jules Justin Léandre Léopold Lucien Marcellin Maxime Modeste Onésime Philibert Placide Raoul Sosthène Sylvain Ulysse Victorin Wilfrid'.split()}
WOMEN = {1600: 'Apolline Barbe Gilberte Guillemette Isabeau Jacquette Martine Nicole Péronne Perrine Radegonde Renée Sibylle Suzanne Thomasse Ursule Colette Blaisine Agnès Aliénor Andrée Antonine Bastienne Bertrande Claudine Denise Édmée Étiennette Firmine Françoise Gabrielle Geneviève Hélène Jacqueline Laurence Louise Lucrèce Madelon Marthe Mathurine Michelle Noëlle Philiberte Sébastienne Simone Thècle Toussainte Yolande'.split(),
         1780: 'Adélaïde Aglaé Appoline Clémence Delphine Eudoxie Félicité Hortense Irma Léonie Mathilde Noémie Octavie Philomène Rosalie Sidonie Victorine Zélie Alphonsine Amélie Armandine Athénaïs Augustine Aurélie Blandine Camille Célina Clotilde Constance Désirée Élodie Émilienne Ernestine Euphrasie Flore Georgette Héloïse Honorine Joséphine Justine Laure Léontine Lucie Marceline Marguerite Olympe Palmyre Pauline Rosine Séraphine Valentine Virginie Zoé'.split()}
TRADES = {'m': 'laboureur tisserand meunier tonnelier sabotier maréchal-ferrant berger charpentier batelier saunier vigneron couvreur cordier potier vannier'.split(),
          'f': 'fileuse lingère couturière dentellière marchande fermière sage-femme brodeuse'.split()}
MONTHS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split()
EN = dict(zip('laboureur tisserand meunier tonnelier sabotier maréchal-ferrant berger charpentier batelier saunier vigneron couvreur cordier potier vannier fileuse lingère couturière dentellière marchande fermière sage-femme brodeuse typographe modiste institutrice marin horloger'.split(),
              'ploughman,weaver,miller,cooper,clog maker,farrier,shepherd,carpenter,boatman,salt maker,winegrower,roofer,ropemaker,potter,basket maker,spinner,linen maid,dressmaker,lacemaker,merchant,farmer,midwife,embroiderer,typesetter,milliner,schoolteacher,sailor,clockmaker'.split(',')))
EN['facteur de pianos'] = 'piano maker'
def two(en, fr): return dict(en=en, fr=fr)                                                  # every text of the demo, in both languages
key = lambda s: ''.join(c for c in __import__('unicodedata').normalize('NFD', s.lower()) if c.isalnum() or c == '-')

# ---------------------------------------------------------------- the tree
# The thread of the first story, from the oldest mark down to the couple; and the people the stories need.
THREAD = [2898 >> k for k in range(11)]
FIXED = {  # n: first name, family, birth, trade, place
    2: ('Anselme', 'Corvesan', 1948, None, None), 3: ('Ondine', 'Talabard', 1951, None, None),
    4: ('Octave', 'Corvesan', 1917, 'typographe', 'Port-Esquin'), 5: ('Clémence', 'Lignereuil', 1921, 'modiste', 'Grand-Ambrel'),
    6: ('Aristide', 'Talabard', 1914, 'facteur de pianos', 'Vernoison'), 7: ('Mathilde', 'Ferronay', 1919, 'institutrice', 'Vernoison'),
    8: ('Prosper', 'Corvesan', 1886, 'marin', 'Port-Esquin'), 9: ('Eudoxie', 'Malvoisin', 1889, 'dentellière', 'Port-Esquin'),
    14: ('Casimir', 'Ferronay', 1884, 'horloger', 'Vaudelain'), 28: ('Isidore', 'Ferronay', 1851, 'horloger', 'Vaudelain'),
    22: ('Théophile', 'Vauquelande', 1856, 'potier', 'Bramefont'), 23: ('Sidonie', 'Brissandre', 1861, 'brodeuse', 'Bramefont'),
    181: ('Radegonde', 'Orsenne', 1767, 'marchande', 'Lussandre'), 2898: ('Balthazar', 'Valbrègue', 1647, 'batelier', 'Quérance'),
}
KNOWN = {3: 1, 4: 1, 5: 1, 6: .92, 7: .78, 8: .64, 9: .55, 10: .50, 11: .45, 12: .38}
WED = {1449: 1698, 90: 1824, 22: 1883, 8: 1912, 4: 1946}

def invent(inside, coast):
    places, regions = {}, {}
    for region, ((cx, cy), names) in PLACES.items():
        for name in names:
            if name.startswith('Port'):                                                       # a port stands on the nearest shore
                shore = inside & (coast > 2) & (coast < 7); d = np.where(shore, np.hypot(X - cx, Y - cy), 1e9); j, i = np.unravel_index(d.argmin(), d.shape); x, y = xs[i], ys[j]
            else:
                for _ in range(500):
                    x, y = cx + R.gauss(0, 40), cy + R.gauss(0, 34); j, i = int((y - ys[0]) / STEP), int((x - xs[0]) / STEP)
                    if inside[j, i] and coast[j, i] > 10 and all(math.hypot(x - p['xy'][0], y - p['xy'][1]) > 19 for p in places.values()): break
            places[key(name)] = dict(name=name, region=region, xy=[round(float(x), 1), round(float(y), 1)]); regions.setdefault(region, []).append(key(name))
    people, pool = {}, [f for f in FAMILIES if f not in {v[1] for v in FIXED.values()} | {'Brastel', 'Quisac', 'Elvany'}]
    R.shuffle(pool); pool = iter(pool * 4)
    heard = {}
    def draw(sex, age):                                                                     # a name nobody near them bears already
        names = (MEN if sex == 'm' else WOMEN)[age]; least = min(heard.get((age, x), 0) for x in names); x = R.choice([x for x in names if heard.get((age, x), 0) == least]); heard[age, x] = least + 1; return x
    todo = [2, 3]
    while todo:
        n = todo.pop(0); g = n.bit_length(); sex = 'f' if n % 2 else 'm'; child = people.get(n >> 1); f = FIXED.get(n)
        born = f[2] if f else child['y'] - R.randint(23, 37)
        family = f[1] if f else child['family'] if sex == 'm' and child else next((FIXED[n << k][1] for k in range(1, 11) if n << k in FIXED), None) or next(pool)
        age = 1780 if born > 1770 else 1600
        first = f[0] if f else draw(sex, age)
        if f: place = key(f[4]) if f[4] else None
        elif R.random() < .72: place = child['at']
        else: place = R.choice(regions[places[child['at']]['region']]) if R.random() < .55 else R.choice(list(places))
        second = '' if f else ' ' + R.choice([x for x in (MEN if sex == 'm' else WOMEN)[age] if x != first]) if R.random() < .45 and born > 1770 else ''
        people[n] = dict(n=n, y=born, at=place, short=first, family=family, name=f'{first}{second} {family}', sex=sex, trade=f[3] if f else R.choice(TRADES[sex]) if R.random() < .74 else None)
        for m in (2 * n, 2 * n + 1):
            if g < 12 and (m in THREAD or m in FIXED or any(q >> k == m for q in THREAD + list(FIXED) for k in range(12)) or R.random() < KNOWN[g + 1]): todo.append(m)
    return places, people

def story_of(p, people):
    """The facts of one invented life, and one or two sentences about it."""
    n, y, sex = p['n'], p['y'], p['sex']; g = n.bit_length(); f = sex == 'f'; name = PLACE[p['at']]['name'] if p['at'] else None
    if g == 2: return dict(n=n, short=p['short'], family=p['family'], living=True, birth=dict(year=y))
    q = dict(n=n, short=p['short'], family=p['family'], name=p['name']); r = R.random(); sure = g < 8 or r < .55 or n in FIXED
    child = people[n >> 1]; boy = child['sex'] == 'm'; wed = WED.get(n >> 1) or child['y'] + R.randint(21, 29)
    he, He, his = ('she', 'She', 'her') if f else ('he', 'He', 'his'); il, Il = ('elle', 'Elle') if f else ('il', 'Il')
    of, de = f'{his} {"son" if boy else "daughter"}', 'son fils' if boy else 'sa fille'
    def day(year): return dict(year=year, date=f'{year}-{R.randint(1, 12):02d}-{R.randint(1, 28):02d}')
    died = min(YEAR - 25, max(child['y'] + 1, WED.get(n >> 1, 0) + 1, y + R.randint(38, 84)))
    if sure: q['birth'] = day(y) if g < 9 or R.random() < .5 else dict(year=y, approx=True); q['birthplace'] = p['at']
    else: q['anchor'] = dict(place=p['at'], basis=two(f'Wedding of {of} in {name}, {wed}', f'Mariage de {de} à {name}, {wed}'))
    if R.random() < (.92 if g < 7 else .55): q['death'] = day(died); q['deathplace'] = p['at'] if R.random() < .8 else R.choice(list(PLACE))
    guest = [dict(year=wed, what=two(f'at the wedding of {of} {child["short"]}', f'au mariage de {de} {child["short"]}'))]
    if not sure or n in (2898, 181): q['attested'] = guest
    if p['trade']: q['job'] = two(EN[p['trade']], p['trade'])
    kid, enfant = f'{of} {child["short"]}', f'{de} {child["short"]}'
    if n in TEXT: q['text'] = TEXT[n]
    elif p['trade'] and R.random() < .62:
        t, T = p['trade'], p['trade'][0].upper() + p['trade'][1:]; w = EN[t]; W = w[0].upper() + w[1:]; an = 'an' if w[0] in 'aeiou' else 'a'
        q['text'] = R.choice([two(f'{W} in {name}, {he} signs at the wedding of {kid} in {wed}.', f'{T} à {name}, {il} signe au mariage de {enfant}, en {wed}.'),
                              two(f'{W} in {name}. At the wedding of {kid} in {wed}, {he} declares that {he} cannot sign.', f'{T} à {name}. Au mariage de {enfant}, en {wed}, {il} déclare ne savoir signer.'),
                              two(f'In {wed}, {he} is {an} {w} in {name}, and {kid} marries.', f'En {wed}, {il} est {t} à {name} et marie {enfant}.'),
                              two(f'{He} spends {his} whole life in {name}, as {an} {w}.', f'{Il} passe toute sa vie à {name}, où {il} est {t}.')])
        if 'attested' not in q and 'déclare' in q['text']['fr']: q['attested'] = guest
    q['certainty'] = 'record' if sure or R.random() < .7 else 'index'; q['confidence'] = 'high' if g < 8 else R.choice(['high', 'high', 'good', 'medium'])
    page = R.randint(3, 180); q['proof'] = two(f'Invented register of {name}, {wed}, page {page}.', f'Registre inventé de {name}, {wed}, page {page}.')
    return q

TEXT = {
    2898: two('A boatman in Quérance. At his daughter’s wedding in 1698, he draws a cross in place of his name.', 'Batelier à Quérance. Au mariage de sa fille, en 1698, il trace une croix à la place de son nom.'),
    181: two('A merchant in Lussandre. In 1824 she signs at her son’s wedding, in a hand darker than the lines above it.', 'Marchande à Lussandre. En 1824, elle signe au mariage de son fils, d’une encre plus sombre que les lignes au-dessus.'),
    22: two('A potter in Bramefont. He marries Sidonie Brissandre in 1883, and both of them sign.', 'Potier à Bramefont. Il épouse Sidonie Brissandre en 1883 ; tous deux signent.'),
    23: two('An embroiderer in Bramefont. She signs just below Théophile.', 'Brodeuse à Bramefont. Elle signe juste au-dessous de Théophile.'),
    28: two('A clockmaker in Vaudelain. In 1884 he gets the town hall clock going again, and signs the receipt.', 'Horloger à Vaudelain. En 1884, il remet en marche l’horloge de la mairie et signe le reçu.'),
    14: two('A clockmaker like his father. Thirty-five years after him, he repairs the same clock.', 'Horloger comme son père. Trente-cinq ans après lui, il répare la même horloge.'),
    8: two('A sailor in Port-Esquin. He marries Eudoxie Malvoisin in 1912, between two voyages.', 'Marin à Port-Esquin. Il épouse Eudoxie Malvoisin en 1912, entre deux voyages.'),
    9: two('A lacemaker in Port-Esquin. She signs her marriage record in a careful hand.', 'Dentellière à Port-Esquin. Elle signe son acte de mariage d’une main appliquée.'),
    4: two('A typesetter. Born in Port-Esquin, he marries in Grand-Ambrel in 1946.', 'Typographe. Né à Port-Esquin, il se marie à Grand-Ambrel en 1946.'),
    5: two('A milliner in Grand-Ambrel. She marries Octave Corvesan in 1946.', 'Modiste à Grand-Ambrel. Elle épouse Octave Corvesan en 1946.'),
    6: two('A piano maker in Vernoison. In 1936 he lives nine houses from Mathilde.', 'Facteur de pianos à Vernoison. En 1936, neuf maisons le séparent de Mathilde.'),
    7: two('A schoolteacher in Vernoison. In 1936 she lives nine houses from Aristide.', 'Institutrice à Vernoison. En 1936, neuf maisons la séparent d’Aristide.'),
}
BRANCHES = [
    dict(id='solenn', short='Solenn', family='Corvesan', sex='f', birth=dict(year=1974), partner=dict(id='ivo', short='Ivo', family='Brastel', sex='m'),
         children=[dict(id='lise', short='Lise', sex='f'), dict(id='noe', short='Noé', sex='m')]),
    dict(id='corentin', short='Corentin', family='Corvesan', sex='m', birth=dict(year=1977), partner=dict(id='nour', short='Nour', family='Elvany', sex='f'),
         children=[dict(id='swann', short='Swann', sex='m')]),
    dict(id='blanche', short='Blanche', family='Corvesan', sex='f', birth=dict(year=1981), partner=dict(id='theodore', short='Théodore', family='Quisac', sex='m'),
         children=[dict(id='ulysse', short='Ulysse', sex='m'), dict(id='iris', short='Iris', sex='f'), dict(id='basile', short='Basile', sex='m')]),
]

# ---------------------------------------------------------------- handwriting: a script typeface, bent, pressed and worn until it is a hand
F = '/System/Library/Fonts/Supplemental/'
FACES = dict(snell=(F + 'SnellRoundhand.ttc', 0), chancery=(F + 'Apple Chancery.ttf', 0), savoye=(F + 'Savoye LET.ttc', 0))
HANDS = {  # key: text, face, slant, wander, wear
    'radegonde': ('Radegonde Orsenne', 'chancery', .10, 9, .55), 'theophile': ('Théophile Vauquelande', 'savoye', -.02, 6, .25), 'sidonie': ('Sidonie Brissandre', 'snell', .06, 5, .30),
    'isidore': ('I. Ferronay', 'snell', .16, 8, .35), 'horloge84': ('horloge de la mairie', 'savoye', .05, 6, .4), 'casimir': ('Casimir Ferronay', 'savoye', .30, 10, .30), 'horloge19': ('horloge de la mairie', 'snell', -.04, 6, .35),
    'prosper': ('P. Corvesan', 'savoye', .14, 8, .30), 'eudoxie': ('Eudoxie Malvoisin', 'snell', -.06, 6, .25), 'octave': ('Octave Corvesan', 'chancery', .20, 5, .20), 'clemence': ('C. Lignereuil', 'snell', -.24, 9, .20),
}

def blur(shape, cell, amp):
    """Slow random waves, in pixels."""
    h, w = shape; g = N.random((h // cell + 3, w // cell + 3)) - .5
    return np.array(Image.fromarray(g.astype('f4')).resize((w, h), Image.BICUBIC)) * 2 * amp

def bend(a, wander, slant):
    h, w = a.shape; yy, xx = np.mgrid[0:h, 0:w].astype('f4')
    u = xx + slant * (yy - h / 2) + blur(a.shape, 170, wander) + blur(a.shape, 60, wander * .28); v = yy + blur(a.shape, 210, wander * 1.5) + blur(a.shape, 70, wander * .3)
    i, j = np.clip(u, 0, w - 2), np.clip(v, 0, h - 2); x0, y0 = i.astype(int), j.astype(int); fx, fy = i - x0, j - y0
    return (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy

def trim(a, m=26):
    r, c = np.nonzero(a.max(1) > .12)[0], np.nonzero(a.max(0) > .12)[0]
    return a[max(0, r[0] - m):r[-1] + m, max(0, c[0] - m):c[-1] + m]

def script(text, face, slant=0, wander=6, wear=.3, size=260):
    f = ImageFont.truetype(FACES[face][0], size, index=FACES[face][1]); l, t, r, b = f.getbbox(text)
    im = Image.new('L', (r - l + 260, b - t + 260)); ImageDraw.Draw(im).text((130 - l, 130 - t), text, font=f, fill=255)
    a = bend(np.asarray(im.filter(ImageFilter.GaussianBlur(1.6)), 'f4') / 255, wander, slant)
    press = .5 + blur(a.shape, 46, .16) + blur(a.shape, 150, .16); a = np.clip((a - (1 - press) * .72) * 3.2, 0, 1)      # the pen presses and lifts
    a *= np.clip(1 - wear * (.5 + blur(a.shape, 24, .5) + blur(a.shape, 7, .35)), .25, 1)                                   # the ink runs dry
    return trim(a)

def flourish(a, up=False):
    """A stroke under the name, drawn with the same pen."""
    h, w = a.shape; b = np.zeros((h + 120, w), 'f4'); b[:h] = a; x = np.linspace(.06, .97, 900)
    y = h + 34 - 34 * np.sin((x - .06) * 5.2) * (1 - x) + 18 * np.sin(x * 9); im = Image.fromarray((b * 255).astype('u1')); d = ImageDraw.Draw(im)
    for u, v, k in zip(x, y, np.linspace(0, 1, 900)): r = 2.2 + 3.6 * math.sin(math.pi * k) ** 1.6; d.ellipse([u * w - r, v - r, u * w + r, v + r], fill=225)
    return trim(np.asarray(im.filter(ImageFilter.GaussianBlur(1)), 'f4') / 255)

def cross():
    im = Image.new('L', (900, 900)); d = ImageDraw.Draw(im)
    for (ax, ay), (bx, by), bow in (((160, 505), (745, 420), 22), ((470, 130), (418, 780), -30)):
        for k in np.linspace(0, 1, 700):
            x, y = ax + (bx - ax) * k, ay + (by - ay) * k; nx, ny = -(by - ay), bx - ax; q = bow * math.sin(math.pi * k) / math.hypot(nx, ny); r = 8 + 13 * math.sin(math.pi * min(1, k * 1.15)) ** .7 * (1 - .35 * k)
            d.ellipse([x + nx * q - r, y + ny * q - r, x + nx * q + r, y + ny * q + r], fill=255)
    a = bend(np.asarray(im.filter(ImageFilter.GaussianBlur(2)), 'f4') / 255, 9, .05); return trim(np.clip(a * (.8 + blur(a.shape, 20, .28) + blur(a.shape, 6, .16)), 0, 1))

# ---------------------------------------------------------------- register pages
def paper(w, h, tone):
    a = np.ones((h, w, 3), 'f4') * np.array(tone, 'f4'); sh = (h, w)
    for cell, amp in ((420, 11), (90, 5), (14, 2.6)): a += blur(sh, cell, amp)[..., None] * np.array([1, 1.05, 1.25])
    a += N.normal(0, 2.1, sh)[..., None]; yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy)); a -= (34 * np.exp(-e / 34))[..., None] * np.array([1, 1.15, 1.4])
    return a

def lay(page, a, x, y, w, ink):
    """Lays a hand on the page. Returns the box it takes."""
    h = round(w * a.shape[0] / a.shape[1]); m = np.asarray(Image.fromarray((a * 255).astype('u1')).resize((w, h), Image.LANCZOS), 'f4')[..., None] / 255; x, y = round(x), round(y)
    page[y:y + h, x:x + w] = page[y:y + h, x:x + w] * (1 - m * .9) + np.array(ink, 'f4') * m * .9; return [x, y, w, h]

def register(name, title, lines, signs, face='savoye', ink=(58, 40, 28), tone=(226, 208, 176), size=66, printed=True):
    w, h = 1700, 2200; page = paper(w, h, tone); y = 330
    font = ImageFont.truetype(F + 'Baskerville.ttc', 44); im = Image.new('L', (w, 260)); d = ImageDraw.Draw(im)
    d.text((w / 2, 150), title.upper(), font=font, fill=235, anchor='mm'); d.line([(560, 205), (1140, 205)], fill=160, width=2); page[:260] = page[:260] * (1 - np.asarray(im, 'f4')[..., None] / 255 * .72) + np.array((70, 58, 48)) * np.asarray(im, 'f4')[..., None] / 255 * .72
    for line in lines:
        a = script(line, face, .04, 5, .35, 150); k = size / 150 * (.92 if face == 'chancery' else 1.32); lay(page, a, 230 + R.randint(-6, 6), y + R.randint(-4, 4) + (0 if any(c in line for c in 'bdfhklt') else 8), min(1290, round(a.shape[1] * k)), ink); y += 104
    boxes = {k: lay(page, HAND[k], x, max(y + 60, 1240) + dy, ww, ink) for k, x, dy, ww in signs}
    foot = Image.new('L', (w, 120)); ImageDraw.Draw(foot).text((w / 2, 60), 'Invented for this demo · Page inventée pour la démonstration', font=ImageFont.truetype(F + 'Baskerville.ttc', 34), fill=210, anchor='mm')
    m = np.asarray(foot, 'f4')[..., None] / 255 * .7; page[-150:-30] = page[-150:-30] * (1 - m) + np.array((96, 80, 62)) * m
    Image.fromarray(np.clip(page, 0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(.6)).save(OUT / 'records' / name, quality=84); return boxes

def around(*b): x0, y0 = min(q[0] for q in b), min(q[1] for q in b); return [x0, y0, max(q[0] + q[2] for q in b) - x0, max(q[1] + q[3] for q in b) - y0]

# ---------------------------------------------------------------- everything together
if __name__ == '__main__':
    for d in ('hands', 'records'): shutil.rmtree(OUT / d, ignore_errors=True); (OUT / d).mkdir(parents=True)
    MAP, inside, coast = land(); PLACE, tree = invent(inside, coast); people = {n: story_of(p, tree) for n, p in sorted(tree.items())}
    HAND = {'cross': cross(), **{k: script(*v) for k, v in HANDS.items()}}
    for k in ('isidore', 'octave', 'radegonde'): HAND[k] = flourish(HAND[k])
    for k, a in HAND.items(): Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).save(OUT / 'hands' / f'{k}.png', optimize=True)

    media = lambda ns, file, label, caption, box=None, **o: [people[n].setdefault('media', []).append({'file': file, 'label': label, 'caption': caption, **({'box': box} if box else {}), **o}) for n in ns]
    a, b = tree[1449], tree[1448] if 1448 in tree else None; bride = a['short'] + ' ' + a['family']
    B = register('mariage-1698-querance.jpg', 'Registre de Quérance', ['L’an mil six cent quatre-vingt-dix-huit,', f'a été mariée {bride},', 'fille de Balthazar Valbrègue, batelier,', 'lequel a déclaré ne savoir signer', 'et a fait sa marque au bas du présent.'], [('cross', 760, 40, 260)], 'chancery', tone=(214, 193, 156))
    media([2898], 'mariage-1698-querance.jpg', two('His daughter’s wedding, 1698', 'Mariage de sa fille, 1698'), two(f'Wedding of {bride}, Quérance, 1698. The cross is Balthazar Valbrègue’s.', f'Mariage de {bride}, Quérance, 1698. La croix de Balthazar Valbrègue.'), B['cross'])
    c = tree[90]; groom = c['short'] + ' ' + c['family']
    B = register('mariage-1824-lussandre.jpg', 'Commune de Lussandre', ['Le dix-sept novembre mil huit cent vingt-quatre,', 'à dix heures du matin,', f'a comparu {groom},', 'majeur, fils de Radegonde Orsenne,', 'marchande, ici présente et consentante,', 'laquelle a signé avec nous.'], [('radegonde', 640, 60, 820)], 'snell')
    media([181], 'mariage-1824-lussandre.jpg', two('Her son’s wedding, 1824', 'Mariage de son fils, 1824'), two(f'Wedding of {groom}, Lussandre, 1824. The signature is his mother’s.', f'Mariage de {groom}, Lussandre, 1824. La signature de sa mère.'), B['radegonde']); media([90], 'mariage-1824-lussandre.jpg', two('Wedding, 1824', 'Mariage, 1824'), two(f'Wedding of {groom}, Lussandre, 1824.', f'Mariage de {groom}, Lussandre, 1824.'))
    B = register('mariage-1883-bramefont.jpg', 'Commune de Bramefont', ['Le trois mai mil huit cent quatre-vingt-trois,', 'ont comparu Théophile Vauquelande, potier,', 'et Sidonie Brissandre, brodeuse,', 'tous deux de cette commune,', 'et lecture faite, les époux ont signé.'], [('theophile', 220, 40, 760), ('sidonie', 840, 270, 640)])
    media([22, 23], 'mariage-1883-bramefont.jpg', two('Wedding, 1883', 'Mariage, 1883'), two('Wedding of Théophile Vauquelande and Sidonie Brissandre, Bramefont, 1883.', 'Mariage de Théophile Vauquelande et Sidonie Brissandre, Bramefont, 1883.'), around(B['theophile'], B['sidonie']), several=True)
    B = register('recu-1884-vaudelain.jpg', 'Mairie de Vaudelain', ['Reçu de la commune de Vaudelain', 'la somme de quarante francs', 'pour avoir remis en marche', 'et réglé sur le soleil', 'Le 9 octobre 1884'], [('horloge84', 250, -10, 760), ('isidore', 760, 250, 620)], tone=(219, 209, 188))
    media([28], 'recu-1884-vaudelain.jpg', two('Receipt, 1884', 'Reçu, 1884'), two('Receipt for the town hall clock, Vaudelain, 1884.', 'Reçu pour l’horloge de la mairie, Vaudelain, 1884.'), B['isidore'])
    B = register('recu-1919-vaudelain.jpg', 'Mairie de Vaudelain', ['Reçu de la commune de Vaudelain', 'la somme de cent dix francs', 'pour le nettoyage et la réparation', 'Le 2 juin 1919'], [('horloge19', 250, 20, 780), ('casimir', 720, 290, 660)], 'snell', (36, 42, 66), (224, 216, 198))
    media([14], 'recu-1919-vaudelain.jpg', two('Receipt, 1919', 'Reçu, 1919'), two('Receipt for the town hall clock, Vaudelain, 1919.', 'Reçu pour l’horloge de la mairie, Vaudelain, 1919.'), B['casimir'])
    B = register('mariage-1912-port-esquin.jpg', 'Commune de Port-Esquin', ['Le vingt-deux avril mil neuf cent douze,', 'ont comparu Prosper Corvesan, marin,', 'et Eudoxie Malvoisin, dentellière,', 'domiciliés à Port-Esquin,', 'et ont signé après lecture.'], [('prosper', 230, 40, 560), ('eudoxie', 830, 230, 660)], 'snell', (40, 38, 58), (228, 217, 192))
    media([8, 9], 'mariage-1912-port-esquin.jpg', two('Wedding, 1912', 'Mariage, 1912'), two('Wedding of Prosper Corvesan and Eudoxie Malvoisin, Port-Esquin, 1912.', 'Mariage de Prosper Corvesan et Eudoxie Malvoisin, Port-Esquin, 1912.'), around(B['prosper'], B['eudoxie']), several=True)
    B = register('mariage-1946-grand-ambrel.jpg', 'Ville de Grand-Ambrel', ['Le huit juin mil neuf cent quarante-six,', 'Octave Corvesan, typographe,', 'et Clémence Lignereuil, modiste,', 'ont déclaré vouloir se prendre pour époux', 'et ont signé avec les témoins.'], [('octave', 220, 40, 720), ('clemence', 960, 260, 520)], 'savoye', (34, 40, 70), (231, 223, 203))
    media([4, 5], 'mariage-1946-grand-ambrel.jpg', two('Wedding, 1946', 'Mariage, 1946'), two('Wedding of Octave Corvesan and Clémence Lignereuil, Grand-Ambrel, 1946.', 'Mariage d’Octave Corvesan et Clémence Lignereuil, Grand-Ambrel, 1946.'), around(B['octave'], B['clemence']), several=True)
    for n, who, y, place, day, job in ((4, 'Octave', 1917, 'Port-Esquin', 'Le onze mars mil neuf cent dix-sept,', 'marin'), (6, 'Aristide', 1914, 'Vernoison', 'Le trente janvier mil neuf cent quatorze,', tree[12]['trade'] or 'vigneron')):
        dad = tree[2 * n]; file = f'naissance-{y}-{key(place)}.jpg'; register(file, f'Commune de {place}', [day, f'a comparu {dad["short"]} {dad["family"]},', f'{job}, lequel nous a présenté', 'un enfant du sexe masculin', f'auquel il a donné le prénom d’{who}.'], [], 'snell', (44, 40, 52), (227, 214, 187)); media([n], file, two(f'Birth, {y}', f'Naissance, {y}'), two(f'Birth of {who} {people[n]["family"]}, {place}, {y}.', f'Naissance d’{who} {people[n]["family"]}, {place}, {y}.'))
    people[4]['birth'] = dict(year=1917, date='1917-03-11'); people[6]['birth'] = dict(year=1914, date='1914-01-30'); people[2898].pop('death', None); people[2898]['birth'] = dict(year=1647, approx=True)

    made, page = two('Invented page', 'Page inventée'), two('Invented pages', 'Pages inventées'); drawn = [two('Typographic reconstruction', 'Reconstitution typographique'), two('invented census of 1936', 'recensement inventé de 1936')]
    row = lambda k, y, w, at=.9, long=1.5, x=0, **o: {'hand': k, 'x': x, 'y': y, 'w': w, 'at': at, 'for': long, **o}
    stories = [
        dict(slug='cross', when='1698', name=two('From a cross to a name', 'De la croix au nom'), line=two('A cross, then signatures, down to the children.', 'Une croix, puis des signatures, jusqu’aux enfants.'), steps=[
            dict(view='fan', person=2898, when='1698', title=two('Balthazar Valbrègue draws a cross at his daughter’s wedding.', 'Balthazar Valbrègue trace une croix au mariage de sa fille.'), source=[made, two('register of Quérance, 1698', 'registre de Quérance, 1698')], height=150, hands=[row('cross', .5, .3, max=130, long=2)], record=dict(person=2898, file='mariage-1698-querance.jpg')),
            dict(view='fan', person=181, when='1824', title=two('Radegonde Orsenne signs at her son’s wedding.', 'Radegonde Orsenne signe au mariage de son fils.'), text=two('Four generations have passed. The hand writes its name, letter by letter.', 'Quatre générations ont passé. La main écrit son nom, lettre après lettre.'), source=[made, two('Lussandre, 17 November 1824', 'Lussandre, 17 novembre 1824')], height=120, hands=[row('radegonde', .5, .9)], record=dict(person=181, file='mariage-1824-lussandre.jpg')),
            dict(view='fan', person=22, when='1883', title=two('Théophile Vauquelande and Sidonie Brissandre sign together.', 'Théophile Vauquelande et Sidonie Brissandre signent ensemble.'), source=[made, two('Bramefont, 3 May 1883', 'Bramefont, 3 mai 1883')], height=170, hands=[row('theophile', .28, .82), row('sidonie', .74, .68, 2.3, x=.2)], record=dict(person=22, file='mariage-1883-bramefont.jpg')),
            dict(view='fan', person=2898, home=True, title=two('Twelve generations after Balthazar, the thread reaches the six children.', 'Douze générations après Balthazar, le fil arrive aux six enfants.'))]),
        dict(slug='clock', when='1884', name=two('The clock', 'L’horloge'), line=two('A father, then his son, at the same clock.', 'Un père, puis son fils, devant la même horloge.'), steps=[
            dict(view='time', person=28, zoom=8, when='1884', title=two('Isidore Ferronay gets the town hall clock of Vaudelain going again.', 'Isidore Ferronay remet en marche l’horloge de Vaudelain.'), source=[page, two('town hall receipt, 1884', 'reçu de la mairie, 1884')], height=200, hands=[row('horloge84', .2, .74), row('isidore', .70, .60, 2.2)], record=dict(person=28, file='recu-1884-vaudelain.jpg')),
            dict(view='time', person=14, zoom=8, when='1919', title=two('Thirty-five years later, his son repairs it.', 'Trente-cinq ans plus tard, son fils la répare.'), text=two('Casimir has the same trade, and signs in the same place on the page.', 'Casimir a le même métier, et signe au même endroit de la page.'), source=[page, two('town hall receipt, 1919', 'reçu de la mairie, 1919')], height=210, hands=[row('horloge19', .18, .74), row('casimir', .70, .64, 2.2)], record=dict(person=14, file='recu-1919-vaudelain.jpg'))]),
        dict(slug='two-weddings', when='1912', name=two('Two weddings', 'Deux mariages'), line=two('From a port to a town, thirty-four years apart.', 'D’un port à une ville, en trente-quatre ans.'), bridge={'from': 'port-esquin', 'to': 'grand-ambrel', 'person': 2}, steps=[
            dict(view='map', place='port-esquin', bridge='start', when='1912', title=two('In Port-Esquin, Prosper Corvesan marries Eudoxie Malvoisin.', 'À Port-Esquin, Prosper Corvesan épouse Eudoxie Malvoisin.'), source=[page, two('signatures at the foot of the record', 'signatures au bas de l’acte')], height=170, hands=[row('prosper', .28, .62), row('eudoxie', .74, .74, 2.3)], record=dict(person=8, file='mariage-1912-port-esquin.jpg')),
            dict(view='map', bridge='cross', when='1946', title=two('In Grand-Ambrel, their son Octave marries Clémence Lignereuil.', 'À Grand-Ambrel, leur fils Octave épouse Clémence Lignereuil.'), text=two('The arc is a family tie, not a journey.', 'L’arc dit un lien de famille, pas un itinéraire.'), source=[page, two('signatures at the foot of the record', 'signatures au bas de l’acte')], height=100, hands=[row('octave', .5, .46, 3.4, .9), row('clemence', .5, .34, 4.4, .9, x=.56)], record=dict(person=4, file='mariage-1946-grand-ambrel.jpg'))]),
        dict(slug='nine-houses', when='1936', name=two('Nine houses', 'Neuf maisons'), line=two('Aristide and Mathilde, on the same page of the census.', 'Aristide et Mathilde, sur la même page du recensement.'), page=dict(rows=20, first=dict(name='Aristide Talabard', row=5), second=dict(name='Mathilde Ferronay', row=14), child='Ondine', unit=two(['house', 'houses'], ['maison', 'maisons']), end=two('houses between them', 'maisons les séparent')), steps=[
            dict(page='open', when='1936', title=two('In Vernoison, Aristide Talabard lives in the fifth house.', 'À Vernoison, Aristide Talabard habite la cinquième maison.'), source=drawn, next=two('Count the houses', 'Compter les maisons')),
            dict(page='count', when='1936', title=two('Now count the houses to Mathilde Ferronay.', 'Comptons jusqu’à Mathilde Ferronay.'), source=drawn),
            dict(page='child', title=two('Ondine is their daughter.', 'Ondine est leur fille.'), text=two('The page does not say when they met.', 'La page ne dit pas quand ils se rencontrent.'), source=drawn),
            dict(view='fan', person=6, home=True, title=two('The thread of Aristide and Mathilde runs down to the children.', 'Le fil d’Aristide et Mathilde descend jusqu’aux enfants.'))]),
    ]
    family = dict(
        title=two('Family tree', 'Arbre de famille'), notice=two('invented family', 'famille inventée'), year=YEAR,
        words=dict(record=made, records=two('invented pages', 'pages inventées'), opening=[page, two('a cross and imagined signatures, 1698–1946', 'une croix et des signatures imaginées, 1698–1946')]),
        branches=BRANCHES, people=list(people.values()), places=PLACE,
        lands=[dict(name='Haute-Varse', label='left'), dict(name='Pays de Quérance', label='left', nudge=-30), dict(name='Les Marelles', label='right'), dict(name='Bas-Courlay', label='right'), dict(name='Côte d’Esquin', label='left'), dict(name='Val d’Ambrelle', label='right')],
        opening=[dict(hand='cross', year=1698), dict(hand='radegonde', year=1824), dict(hand='theophile', year=1883), dict(hand='isidore', year=1884), dict(hand='prosper', year=1912), dict(hand='eudoxie'), dict(hand='casimir', year=1919), dict(hand='octave', year=1946), dict(hand='clemence')],
        suggestions=[dict(n=28, why=two('A father and his son, at the same clock', 'Le père et le fils, devant la même horloge')), dict(n=2898, why=two('A cross in place of a name', 'Une croix à la place d’un nom'))], stories=stories)
    (OUT / 'family.json').write_text(json.dumps(family, ensure_ascii=False, indent=1) + '\n'); (OUT / 'map.json').write_text(json.dumps(MAP, separators=(',', ':')) + '\n')
    print(len(people), 'ancestors,', len(PLACE), 'places,', len(MAP['coast']), 'coasts,', len(HAND), 'hands')
