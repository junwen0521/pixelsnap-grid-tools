# pixelsnap-grid-tools

Small, dependency-free tools for people who work with **AI-generated pixel art** and **Godot 4 / Aseprite sprite sheets**:

| Tool | What it does |
| --- | --- |
| [bin/pixelsnap-grid.mjs](bin/pixelsnap-grid.mjs) | CLI: finds the real pixel grid in an AI "pixel art" PNG (cells of 12.6 px, drifting, blurry) and rebuilds the image with one real pixel per cell |
| [tools/aseprite-json-to-tres.mjs](tools/aseprite-json-to-tres.mjs) | Converts an Aseprite sprite sheet JSON (array or hash format, with frame tags) into a Godot 4 SpriteFrames `.tres` |
| [godot/aseprite_json_to_spriteframes.gd](godot/aseprite_json_to_spriteframes.gd) | The same conversion as a Godot 4 `EditorScript`, so you can run it inside the editor |

Everything runs on plain Node.js 18+ (the CLI and converter) or inside Godot 4 (the script). No npm install.

## Fix an AI pixel art image

```bash
node bin/pixelsnap-grid.mjs sprite.png --out sprite_fixed.png --scale 4
```

Example output:

```
Pixel grid found: about 12.7 x 12.7 px per cell -> 24 x 24 real pixels
written: sprite_fixed.png (x4)
```

Options: `--out FILE` writes the rebuilt image, `--scale N` enlarges it by a whole number with nearest-neighbour, `--json` prints machine-readable output. Exit code `0` means a grid was found, `2` means no clear grid (a photo, a painting, a heavily blurred or rotated image), `1` is an error. Input must be an 8-bit, non-interlaced PNG.

### How it works

1. Build an edge profile along each axis, ignoring tiny colour differences (JPEG noise, dithering inside a cell).
2. Find the edge peaks with sub-pixel accuracy.
3. For every candidate cell size, find the offset that lines up most edge energy.
4. Choose the **largest** cell size that explains almost all edges (smaller divisors explain them too; multiples do not).
5. Snap every grid line to the nearest real edge, so a slowly drifting grid still works.
6. Take the dominant colour of the centre 60% of each cell instead of an average.

It does not handle rotated sprites or images where different parts use different pixel sizes. More background: [How pixel grid detection works](https://pixelsnap.wuyoung877.workers.dev/pixel-art-grid-detection).

## Aseprite JSON to a Godot 4 SpriteFrames

```bash
node tools/aseprite-json-to-tres.mjs hero.json hero.tres --res-dir res://sprites
```

- every frame tag becomes an animation, every frame an `AtlasTexture` region;
- frame durations are kept: the shortest frame of a tag sets the animation speed, others get a relative duration;
- `--res-dir` is where the PNG will live inside your Godot project (default: project root).

Prefer to stay in the editor? Copy [godot/aseprite_json_to_spriteframes.gd](godot/aseprite_json_to_spriteframes.gd) into your project, set `JSON_PATH` and `OUT_PATH` at the top and run it with **File > Run**. It was written against the Godot 4.x API; the Node converter is the one covered by tests here.

## Tests

```bash
node test/run.mjs
```

The tests generate a blurry, noisy fake pixel-art image with 12.6 px cells, check that the grid and pixels are recovered, and check the CLI and the `.tres` converter.

## Want it in the browser?

[PixelSnap](https://pixelsnap.wuyoung877.workers.dev/) runs the same grid detection in your browser, adds palette locking (PICO-8, Game Boy, Endesga 32, custom), dithering and batch sprite-sheet export with a Godot `.tres`, Aseprite-format JSON and Unity slice settings. Images are never uploaded. The grid fix is free; sprite-sheet batch export is part of the paid plan. This repository is the open-source part: you do not need PixelSnap to use it.

## Other tools worth knowing

- [Retro-Diffusion/pixel-art-fixer](https://github.com/Retro-Diffusion/pixel-art-fixer): another image-processing fixer for fake pixel art.
- [Pixelmade: why AI pixel art looks blurry](https://www.pixelmade.ai/blogs/pixelmade/fix-blurry-pixel-art): a good explanation of "mixels".
- [How to fix AI-generated pixel art (Civitai)](https://civitai.com/articles/32658/how-to-fix-ai-generated-pixel-art): a workflow article.

## License

MIT. The grid detection code is ported unchanged from PixelSnap's client.
