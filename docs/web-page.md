# The demo in the browser

<https://rolandzwaga.github.io/st-demo/> boots the floppy image in
[NeoST](https://github.com/habib256/neost), an Atari ST emulator that also
exists as WebAssembly.

It is there to show the demo, not to test it. Hatari remains the reference, and
nothing in the demo is changed to suit another emulator.

## What is on it

`npm run build:site` makes the complete site in `build/site`, about 8.5 MB:

| File | What |
|---|---|
| `index.html` | Our page, from `web/index.html` |
| `demo.st` | The floppy image, the same bytes as `build/demo.st` |
| `etos192uk.img` | The pinned EmuTOS ROM, the same one Hatari runs |
| `emulator/index.js`, `emulator/index.wasm` | NeoST, unmodified |
| `emulator/licenses/` | The licence texts from NeoST's package |

Only these parts of the NeoST release are used. Its own page, demos, disks and
drive sounds are left out. The version is pinned like the other tools, in
`tools/toolchain/pins.ts`.

To try it locally, serve the directory; it does not work from `file://`:

```bash
npm run build:site && python3 -m http.server --directory build/site
```

## How it is published

The CI workflow (`.github/workflows/ci.yml`) builds the site on every run. On a
push to `main`, which includes a merge, and only if all tests pass, a job
publishes it to GitHub Pages, after the one below.

This needs one setting in the repository: **Settings > Pages > Build and
deployment > Source: GitHub Actions**. Without it the publishing job fails; the
tests are not affected.

## Releases

The page's download link leads to the newest
[release](https://github.com/rolandzwaga/st-demo/releases), which has the floppy
image `demo.st` and its manifest `demo.json`.

On a push to `main` the workflow compares the tested image with the one in the
latest release and makes a new release if they differ, called `floppy-` and the
number of the workflow run. The same sources give the same bytes, so a change to
the documentation or the tools makes none.

Every run, also for a pull request, keeps its image and manifest as the artifact
`floppy-image`, on the run's page.

## What was found out about NeoST

Researched on 2026-12-28 with release 0.7.9:

| Question | Answer |
|---|---|
| Can a page of ours start our floppy by itself? | Yes. The module takes a ROM and a floppy image as arguments; its own page is not needed. |
| Does the test screen look the same as in Hatari? | Yes. All 320 x 200 pixels are identical to the golden frame, and the border is black. The visible area differs: NeoST shows 416 x 285 pixels, Hatari 416 x 276. |
| Which ROM does it need? | It takes the pinned EmuTOS 1.4 UK image, byte for byte the one in our toolchain. |
| May we redistribute it? | Yes. NeoST is GPL 3 or later and EmuTOS GPL 2. The page links to the sources of both and carries the licence texts. |
| Does it run on GitHub Pages? | Yes. It needs static files only, no special HTTP headers. NeoST's own page is published there too. |
| Is its video timing good enough for border removal? | Yes. It opens all four borders. The picture is identical to the golden frame except for two more columns at the right edge, which Hatari leaves black. |

Limits:

- Tried in Chromium only, at desktop and phone size, and with JSPI (a recent
  WebAssembly feature) switched off. Firefox and Safari were not tried. NeoST's
  notes name recent versions of both as working.
- The page has no sound, although the demo has music now. NeoST hands its sound to
  the page, and ours does nothing with it.
- The findings above are for the test picture. The finished demo was looked at on
  2026-12-29, one round of it: every part appears as in Hatari, with the same borders open.
- No automatic test opens the page in a browser. The tests check that the site
  is complete and carries the right floppy image.
