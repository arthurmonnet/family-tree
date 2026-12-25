# Family tree

A family tree drawn as threads of light. Every ancestor is a light, and every thread runs down to the youngest children.

![The fan: twelve generations above the couple, their children and grandchildren below](docs/fan.jpg)

**The family shown here is invented.** Nobody in it ever lived. A script made up the names, villages, coastline, signatures and register pages.

The page is in English by default. The FR button, or `?lang=fr` in the address, switches it to French.

## Try it

```bash
git clone https://github.com/arthurmonnet/family-tree.git
```

Then open `index.html`. There is no server, no installation and no library, and the page makes no network request. It is made for a desktop browser with WebGL 2.

## What it does

| | |
|---|---|
| ![Opening](docs/opening.jpg) | **Opening.** One light writes nine signatures, from a cross in 1698 to 1946. The strokes come apart and become the tree. |
| ![Map](docs/map.jpg) | **Map.** The same lights move to where each person was born or recorded. |
| ![Time](docs/time.jpg) | **Time.** The same threads laid out by year, with a line for each known lifetime. |
| ![A story](docs/story.jpg) | **Stories.** Short stories told on the tree itself, with the signatures and the page they come from. |

- Click a light to see the person, their family and their records.
- **Follow this thread** walks down from an ancestor to the children, one generation at a time.
- Press `/` to search. The arrow keys move through the family: up for the father, right for the mother, down for the child.
- Every view, person, place and story has its own address, and Back works.
- Sound is optional. It was synthesised for this project.
- With reduced motion turned on, the opening is skipped.

## Use your own family

Clone it, replace the data, and your family gets the same opening, views and stories.

1. Replace what is in `family/`: `family.json`, `map.json`, `hands/` (signatures) and `records/` (scans). Signatures, scans and stories are optional.
2. Run `python3 build.py`. It needs Pillow and NumPy (`pip install pillow numpy`). It reports mistakes in the data, such as an ancestor listed without their child, or a missing file.
3. Open `index.html`.

[DATA.md](DATA.md) describes the format. [`examples/small`](examples/small) is a complete family of five ancestors with a map of France: try it with `python3 build.py examples/small`, and return to the demo with `python3 build.py`.

There is no GEDCOM import.

> **Your family's data is personal.** `family/` and `data/` are part of this repository. If you put real people in them, keep your copy private.

## How it is made

| | |
|---|---|
| `js/lang.js` | The words of the page, in each language |
| `js/world.js` | Places everyone in the three views |
| `js/light.js` | WebGL threads, lights, bloom and lettering |
| `js/app.js` | Camera, mouse, keyboard and movement between views |
| `js/opening.js` | The opening |
| `js/stories.js` | Stories and walks |
| `js/ui.js` | Cards, search, record viewer and addresses |
| `js/sound.js` | Music and effects |
| `build.py` | Turns `family/` into `data/` |
| `demo/make.py` | Invents the demo family (macOS only, for its script typefaces) |

`check.mjs` uses the page in a headless browser and takes pictures. It reads whom to click from the data, so it works with any tree:

```bash
mkdir -p shots
node check.mjs <path to playwright-core> <path to a headless browser> shots
```

## Credits

The map of France in `maps/france.json` is based on [Natural Earth](https://www.naturalearthdata.com/) (public domain).

Released under the [MIT licence](LICENSE).
