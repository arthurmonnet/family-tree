#!/usr/bin/env python3
"""Prepares what the page reads: python3 build.py [folder]

Reads family/ (or the folder given): family.json, map.json, hands/*.png, records/*.
Writes data/family.js, data/ink.js and data/thumbs/. The page then opens from disk, with no server.
The format is described in DATA.md. Needs Pillow and NumPy.
"""
import base64, io, json, shutil, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
SRC = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / 'family'
OUT = ROOT / 'data'
WIDTH, GAP = 4096, 16

def check(d):
    """What the page relies on, said in plain words before it breaks on screen."""
    bad, seen, places = [], set(), d.get('places', {})
    numbers = {p.get('n') for p in d['people']}
    hands, records = {p.stem for p in (SRC / 'hands').glob('*.png')}, {p.name for p in (SRC / 'records').glob('*')}
    for p in d['people']:
        n = p.get('n'); who = f'person {n}'
        if not isinstance(n, int) or n < 2: bad.append(f'{who}: n must be an Ahnentafel number from 2 up'); continue
        if n in seen: bad.append(f'{who}: this number is used twice')
        seen.add(n)
        if n > 3 and n >> 1 not in numbers: bad.append(f'{who}: their child, {n >> 1}, is missing')
        if not p.get('short'): bad.append(f'{who}: short (the name on the tree) is missing')
        for k in (p.get('birthplace'), p.get('deathplace'), (p.get('anchor') or {}).get('place')):
            if k and k not in places: bad.append(f'{who}: the place "{k}" is not in places')
        if p.get('birthplace') and not p.get('birth'): bad.append(f'{who}: a birthplace needs a birth; use anchor for a place known from another record')
        if p.get('living') and (set(p) & {'text', 'media', 'job', 'birthplace', 'death', 'attested'} or (p.get('birth') or {}).get('date')): bad.append(f'{who}: living people only have a name and a birth year')
        if p.get('confidence') not in (None, 'high', 'good', 'medium', 'low'): bad.append(f'{who}: confidence is high, good, medium or low')
        for m in p.get('media', []):
            if m['file'] not in records: bad.append(f'{who}: records/{m["file"]} does not exist')
    if not {2, 3} <= numbers: bad.append('people 2 and 3, the couple at the centre, are both needed')
    if not d.get('branches') or not all(b.get('children') for b in d['branches']): bad.append('branches needs at least one child of the couple, each with at least one child')
    ids = [q['id'] for b in d.get('branches', []) for q in [b, b.get('partner'), *b.get('children', [])] if q]
    if len(ids) != len(set(ids)): bad.append('two of the living share the same id')
    used = [h['hand'] for h in d.get('opening', [])] + [h['hand'] for s in d.get('stories', []) for q in s['steps'] for h in q.get('hands', [])]
    for h in sorted(set(used) - hands): bad.append(f'hands/{h}.png does not exist')
    for s in d.get('stories', []):
        for q in s['steps']:
            for n in {q.get('person'), (q.get('record') or {}).get('person')} - {None} - numbers: bad.append(f'story {s["slug"]}: person {n} does not exist')
    if bad: sys.exit('family.json needs a correction:\n  ' + '\n  '.join(bad))

def light(path):
    """A hand as light on black: ink on paper is turned over, and the paper falls to black."""
    a = np.asarray(ImageOps.exif_transpose(Image.open(path)).convert('L'), 'f4') / 255
    if np.median(a) > .5: a = 1 - a
    low, high = np.percentile(a, 50), np.percentile(a, 99.7)
    return Image.fromarray((np.clip((a - low - .04) / max(.05, high - low - .04), 0, 1) * 255).astype('u1'))

def atlas():
    files = sorted((SRC / 'hands').glob('*.png')); at, put, x, y, row = {}, [], 0, 0, 0
    for f in files:
        im = light(f); im.thumbnail((1360, 700), Image.LANCZOS)
        if x + im.width > WIDTH: x, y, row = 0, y + row + GAP, 0
        at[f.stem] = [x, y, im.width, im.height]; put.append((im, x, y)); x += im.width + GAP; row = max(row, im.height)
    sheet = Image.new('L', (WIDTH, max(4, y + row)))
    for im, x, y in put: sheet.paste(im, (x, y))
    b = io.BytesIO(); sheet.convert('RGB').save(b, 'WEBP', quality=88, method=6)
    return dict(w=sheet.width, h=sheet.height, at=at, src='data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode())

def small(files):
    out = OUT / 'thumbs'; shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
    for m in files.values():
        im = ImageOps.exif_transpose(Image.open(SRC / 'records' / m['file'])).convert('RGB')
        if m.get('box'):                                                                      # around the signature
            x, y, w, h = m['box']; k = max(w, h * 1.5) * 1.25; cx, cy = x + w / 2, y + h / 2; im = im.crop([round(v) for v in (max(0, cx - k / 2), max(0, cy - k / 3), min(im.width, cx + k / 2), min(im.height, cy + k / 3))])
        im.thumbnail((640, 640), Image.LANCZOS); im.save(out / m['file'], quality=82)

if __name__ == '__main__':
    d = json.loads((SRC / 'family.json').read_text()); check(d); d['map'] = json.loads((SRC / 'map.json').read_text())
    d['records'] = (SRC / 'records').relative_to(ROOT).as_posix() if SRC.is_relative_to(ROOT) else (SRC / 'records').as_uri()
    for k in ('coast', 'border', 'rivers', 'waters'): d['map'].setdefault(k, [])
    OUT.mkdir(exist_ok=True); say = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    files = {}
    for p in d['people']:
        for m in p.get('media', []):
            if m['file'] not in files or m.get('box'): files[m['file']] = m
    ink = atlas(); small(files)
    (OUT / 'family.js').write_text(f'window.DATA={say(d)};\n'); (OUT / 'ink.js').write_text(f'window.INK={say(ink)};\n')
    print(f'{len(d["people"])} ancestors, {len(files)} records, {len(ink["at"])} hands')
