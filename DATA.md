# Data format

`build.py` reads a folder (`family/` by default) and writes `data/`, which is what the page loads.

```
family/
  family.json   people, places, stories
  map.json      coastline
  hands/        one PNG per signature
  records/      scans, as JPEG
```

The shortest complete example is [`examples/small`](examples/small).

## Languages

The page speaks English and French. Any text in the data can be a plain string, shown in both, or one text per language:

```json
"job": "joiner"
"job": { "en": "joiner", "fr": "menuisier" }
```

If a language is missing, English is shown. To add a language to the page itself, add an entry to `WORDS` in `js/lang.js`.

## family.json

| Key | |
|---|---|
| `title` | Name of the page |
| `notice` | Optional. A few words beside the title, such as "invented family" |
| `year` | The current year; the time view ends there |
| `branches` | The living, below the couple |
| `people` | The couple and their ancestors |
| `places` | Where they lived |
| `lands` | Optional. Region names on the map |
| `words` | Optional. How records are named |
| `opening` | Optional. The signatures written by the opening |
| `suggestions` | Optional. People offered by the empty search: `[{ "n": 28, "why": "…" }]` |
| `stories` | Optional. Without it, the Stories button is hidden |

### People

Each ancestor has an [Ahnentafel](https://en.wikipedia.org/wiki/Ahnentafel) number, `n`. The couple at the centre are **2** (him) and **3** (her). The father of `n` is `2n` and the mother is `2n + 1`. Both 2 and 3 are required, and nobody can be listed without their child.

```json
{
  "n": 4, "short": "John", "family": "Example", "name": "John Example",
  "birth": { "year": 1920, "date": "1920-03-11" }, "birthplace": "here",
  "death": { "year": 1990 }, "deathplace": "there",
  "job": "joiner", "text": "The village joiner.",
  "certainty": "record", "confidence": "high", "proof": "Register of Here, 1920, record 12.",
  "media": [{ "file": "birth.jpg", "label": "Birth, 1920", "caption": "…", "box": [220, 1280, 1260, 350] }]
}
```

| Key | |
|---|---|
| `short`, `family`, `name` | First name on the tree, surname, full name. Only `short` is required |
| `birth`, `death` | `{ year, date, approx }`. `date` is `YYYY-MM-DD`; `approx: true` marks an estimate |
| `birthplace`, `deathplace` | Keys of `places`. A birthplace needs a `birth` |
| `birthplaceNote` | What to say when the birthplace is not a known place |
| `anchor` | `{ place, basis }`: a place known from another record. The light is dimmer on the map, and the card says the birthplace is unknown |
| `attested` | `[{ year, what }]`: years when a record mentions them |
| `certainty` | `record` if the original record was seen, `index` if only an index was |
| `confidence` | `high`, `good`, `medium` or `low`. The last two also draw a weaker light |
| `proof` | Where it comes from |
| `media` | Scans in `records/`. `box` is the signature, `[x, y, width, height]` in pixels of the scan; the viewer opens on it. `several: true` if it holds more than one |
| `living` | `true` for living people. `build.py` then refuses anything beyond a name and a birth year |

### Branches

The children of the couple, each with an optional partner and at least one child. Any number of each.

```json
{ "id": "ada", "short": "Ada", "family": "Example", "sex": "f",
  "partner": { "id": "leo", "short": "Leo", "sex": "m" },
  "children": [{ "id": "elio", "short": "Elio", "sex": "m" }] }
```

Every `id` must be different.

### Places and lands

```json
"places": { "here": { "name": "Here", "region": "North", "xy": [120, -300] } }
"lands": [{ "name": "North", "label": "left", "nudge": -30 }]
```

`xy` uses the coordinates of the map, with y pointing down. Without `lands`, each region is named automatically. `label` puts the name to the `left` or `right`, `nudge` moves it up or down, and `regions` lets one land gather several regions.

### Words and opening

```json
"words": { "record": "Archive image", "records": "archive images", "opening": ["Archive images", "signatures, 1698–1946"] }
"opening": [{ "hand": "cross", "year": 1698 }, { "hand": "octave", "year": 1946 }]
```

The opening writes up to nine hands, in order. `year` is optional.

### Stories

```json
{ "slug": "cross", "when": "1698", "name": "From a cross to a name", "line": "Shown in the menu.",
  "steps": [
    { "view": "fan", "person": 2898, "when": "1698", "title": "…", "text": "…", "source": ["Archive image", "register, 1698"],
      "height": 150, "hands": [{ "hand": "cross", "x": 0, "y": 0.5, "w": 0.3, "at": 0.9, "for": 2 }],
      "record": { "person": 2898, "file": "wedding.jpg" } },
    { "view": "fan", "person": 2898, "home": true, "title": "…" }
  ] }
```

| Key of a step | |
|---|---|
| `view` | `fan`, `map` or `time` |
| `person`, `place` | Where the camera goes |
| `when`, `title`, `text`, `source` | The words. Only `title` is required |
| `hands`, `height` | Signatures written above the words, in a strip `height` pixels high. `x`, `y` and `w` are fractions of the strip, `at` and `for` are seconds, and `max` limits the width in pixels |
| `record` | Adds a button that opens this scan |
| `home` | Shows the whole tree, with the thread lit down to the children |
| `next` | Other words for the Next button |

Two scenes need more than a camera. The demo uses both.

- **`page`**: two names on one page of a census. The story has `page: { rows, first: { name, row }, second: { name, row }, child, unit: [one, many], end }`, and its steps have `page: "open"`, `"count"`, then `"child"`.
- **`bridge`**: a thread between two places. The story has `bridge: { from, to, person }`, and its steps have `bridge: "start"`, then `"cross"`. If given, `person` is someone the thread reaches off the map.

## map.json

Lines as flat lists of coordinates, `[x, y, x, y, …]`, with y pointing down.

| Key | |
|---|---|
| `coast` | Coastlines |
| `border`, `rivers` | Optional |
| `waters` | Optional. Lines around the coast, from the nearest to the farthest |
| `frame` | Optional. `[left, top, right, bottom]` of the land to show; the bounds of the coast otherwise |

[`maps/france.json`](maps/france.json) is ready to use: copy it as `map.json`. One unit is one kilometre, in a Lambert conformal conic projection with standard parallels 44° and 49°, centred on 3° E, 46.5° N. To place a village:

```python
from math import cos, log, pi, sin, tan
r = pi / 180
th = lambda lat: tan(pi / 4 + lat * r / 2)
n = log(cos(44 * r) / cos(49 * r)) / log(th(49) / th(44))
rho = lambda lat: 6371 * cos(44 * r) * th(44) ** n / n / th(lat) ** n
xy = lambda lon, lat: [rho(lat) * sin(n * (lon - 3) * r), rho(lat) * cos(n * (lon - 3) * r) - rho(46.5)]
```

## hands/

One PNG per signature, named after its key (`octave.png` is `octave`). Ink on paper and white on black both work: `build.py` removes the paper. Crop close to the writing.
