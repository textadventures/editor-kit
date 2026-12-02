# @textadventures/fonts

Fonts for a game or story, for the Fonts dialogs in the Squiffy and Quest Viva editors: finding and downloading fonts from [Fontsource](https://fontsource.org) (Google Fonts and other open source fonts), reading the author's own font files, and writing their `@font-face` rules.

Where fonts are kept is up to the app. Squiffy writes a font into the story's folder as `fonts/<id>/`, with its files, its licence and a stylesheet. Quest Viva's game files are flat, so it writes one stylesheet per font with the files embedded as `data:` URLs. Both use this package for everything up to that point. It has no framework and no imports from either app, and builds with `tsc`.

```bash
npm install @textadventures/fonts
```

```bash
npm run build   # into dist/
npm test
```

## Fonts from Fontsource

```ts
import { fetchCatalogue, fetchFontDetails, downloadFont, DEFAULT_SUBSETS } from "@textadventures/fonts";

const list = await fetchCatalogue();          // every font, fetched once
const font = await fetchFontDetails("lora");  // its files, by weight, style and subset
const { faces, files, licence } = await downloadFont(font, DEFAULT_SUBSETS, (done, total) => { /* progress */ });
```

- `downloadFont` gets the regular weight (400, or the closest there is) and a bold one (700, or the heaviest heavier one), each normal and italic, in the chosen subsets, plus the font's licence if it can be fetched. It throws if any file can't be downloaded, so an app can leave the game as it was unless the whole font can be added. `chooseWeights` and `chooseFaces` are the choosing on its own.
- A subset that isn't one of the font's files by name, such as `japanese`, means all the font's numbered subsets, which is how Fontsource splits up a font with a lot of characters.
- `faceFormat(face)` gives `woff2` or `woff`, and `faceFileName(face)` a name such as `latin-400-normal.woff2`, for an app that keeps the files as files.
- `previewUrl(id)` is a font's regular Latin file, for showing a font's name in that font before it's added. `licenceUrl(id, npmVersion)` is its licence.
- `subsetLabel("latin-ext")` gives `Latin Extended`. `fontsourceId("Special Elite")` gives `special-elite`. `DEFAULT_SUBSETS` is Latin and Latin Extended: enough for English and most European languages.

## The author's own font files

```ts
import { readLocalFontFiles, FONT_FILE_ACCEPT } from "@textadventures/fonts";

// <input type="file" multiple accept={FONT_FILE_ACCEPT}>
const { family, faces } = await readLocalFontFiles([...input.files]);
```

- `readLocalFontFiles` reads TrueType, OpenType, WOFF and WOFF2 files as one font. The family is the first file's. Each file's weight and style come from its `OS/2` table, and the family from its `name` table (the typographic family if there is one, so a family's weights stay together). A WOFF2 file's tables are compressed together and aren't read, so for one of those the weight, style and family come from the file's name, such as `MyFont-BoldItalic.woff2` (`guessFromFilename`). A file that isn't a font a browser can use, such as a font collection (`.ttc`), throws an error whose message is the file's name.
- `fontFormatOf(bytes)` and `readFontFileInfo(bytes, format)` are the steps on their own.
- `FONT_CATEGORIES` are the kinds of font an author can say theirs is, which decide what it falls back on.

## CSS

- `fontFaceRule({ family, style, weight, url, format, unicodeRange }, quote)` writes an `@font-face` rule. `url` is relative to the stylesheet, or a `data:` URL from `dataUrl(bytes, format)`. `quote` is `"` (the default) or `'`, for an app such as Quest Viva that writes font settings into `style=""` attributes.
- `fontFamilyIn(css)` gives the family a stylesheet's first `@font-face` rule is for, however it's quoted, for finding the fonts in a game. `firstFamily(stack)` gives the first family in a `font-family` list.
- `cssString`, `commentText` (text that can't end the comment it's in), `article` ("a serif font", "an unusual one") and `fontMimeType` are small helpers for writing a font's stylesheet.

What each app keeps for itself: its list of recommended fonts, the fonts it falls back on for each kind of font, the comment at the top of a font's stylesheet (and reading the kind of font back from it), and where the files go.
