# The site's own line drawings

These seven are published for anyone to use as [Linework](https://github.com/hammadashraf96/linework).

Original drawings for the route page, one per stop: `jobs`, `scale`, `resume`, `envelope`, `door`, `form`, `steps`.
Each is a function of an element, `jobs(el, { theme, label, play })`, that returns `{ update, destroy }`.

They are drawn with the core of [Hairline](https://github.com/lucasmarkes/hairline) (MIT): its isometric projection,
springs, frame loop, pointer and play mode, and its stylesheet. `kit.ts` is the only file that imports it.

Build (esbuild, with a checkout of Hairline):

```
esbuild drawings-src/route.ts --bundle --format=esm --minify --target=es2020 \
  --alias:hairline=<hairline>/packages/hairline/src --outfile=vendor/drawings-route.js
```
