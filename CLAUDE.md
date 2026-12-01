# CLAUDE.md

Editor parts shared by the Squiffy and Quest Viva editors. See README.md.

- Each directory under `packages/` is one npm package, published on its own as `@textadventures/<name>`, with its own version and changelog. A new package also needs adding to `release-please-config.json` and `.release-please-manifest.json`, and to the scopes in `.github/workflows/pr-title-lint.yml`, and a trusted publisher on npmjs.com for `release-please.yml` (after a first publish by hand: npm only lets you set one up on a package that exists).
- A package imports nothing from Squiffy or Quest Viva, and no UI framework unless it's for that framework (a Svelte component, say). What it needs from the editor it's used in, such as CodeMirror, is a peer dependency.
- PR titles are Conventional Commits, and decide releases: `fix:`/`feat:` release the packages the PR touches, `chore:`/`docs:`/`test:` don't. A change only to tests or tooling is `test:` or `chore:`, even when it fixes something.
- Before calling work done: `npm run build`, `npm run lint` and `npm test` at the root.
- Every text file is UTF-8 without a BOM, with LF line endings.
