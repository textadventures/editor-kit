# editor-kit

Editor parts shared by the [Squiffy](https://github.com/textadventures/squiffy) and [Quest Viva](https://github.com/textadventures/quest) editors, each published to npm as a package of its own.

| Package | |
|---|---|
| [`@textadventures/editor-search`](packages/editor-search) | A Find and Replace panel and a Go to line bar for CodeMirror 6, in place of its own |
| [`@textadventures/fonts`](packages/fonts) | Fonts from Fontsource and from the author's own files, and their `@font-face` rules, for an editor's Fonts dialog |

None of them import anything from either app.

## Working on them

```bash
npm install
npm run build
npm test
npm run lint
```

To try a change in one of the apps before it's released, `npm link` it: run `npm link` in the package's directory here, then `npm link @textadventures/<package>` in the app's.

## Releasing

Each package has its own version and changelog, kept by [release-please](https://github.com/googleapis/release-please) from the titles of the PRs that touch its directory (PRs are squash-merged, so the title is the commit message). A `fix:` PR gives a patch release, `feat:` a minor one, and `chore:`, `docs:` and `test:` none. Merging a package's release PR tags it (`editor-search-v1.2.3`) and publishes it to npm, from `.github/workflows/release-please.yml`.
