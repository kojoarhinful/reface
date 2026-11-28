## Requirements

Node.js and pnpm.

## Build

```sh
pnpm install
pnpm build
```

The extension is written to `dist`.

## Load it in Chrome

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Click **Load unpacked** and choose `dist`.

## Load it in Firefox

1. Open `about:debugging`.
2. Click **Load Temporary Add-on**.
3. Choose `dist/manifest.json`.

## While developing

```sh
pnpm watch      # rebuild on changes
pnpm typecheck  # TypeScript check
```

## Adding a font

1. Put the woff2 files in `public/fonts`. Name them after the font in lowercase
   with dashes, one file per weight: `fira-code-400.woff2`,
   `fira-code-500.woff2`, `fira-code-700.woff2`.
2. Add one line to the list in `src/fonts/manifest.ts`:

   ```ts
   font("Fira Code", "mono", 102),
   ```

   That is the name, the kind (`mono`, `sans` or `serif`), and an optional size
   adjust (100 is normal, change it if the font looks too big or small next to
   GitHub's text). If the font is missing a weight, list the ones it has as a
   fourth argument, like `[400, 500]`.
3. Add the font name to the list at the top of the website page
   (`website/src/pages/index.astro`). If it is a sans font, add it to the
   `sans` list there too.
4. Add a row for it in `FONTS.md` with a link to where the font comes from.

Only add fonts whose license allows redistributing them, like OFL, Apache 2.0
or MIT.
