import { describe, expect, test } from "vitest";
import { article, base64, commentText, cssString, dataUrl, firstFamily, fontFaceRule, fontFamilyIn } from "./css.js";

describe("writing", () => {
    test("quotes CSS strings with either quote", () => {
        expect(cssString("My \"Font\"")).toBe("\"My \\\"Font\\\"\"");
        expect(cssString("Smith's Font", "'")).toBe("'Smith\\'s Font'");
        expect(cssString("back\\slash", "'")).toBe("'back\\\\slash'");
    });

    test("writes an @font-face rule", () => {
        expect(fontFaceRule({
            family: "Literata", style: "italic", weight: 700, url: "latin-700-italic.woff2", format: "woff2", unicodeRange: "U+0000-00FF",
        })).toBe(`@font-face {
    font-family: "Literata";
    font-style: italic;
    font-weight: 700;
    font-display: swap;
    src: url("latin-700-italic.woff2") format("woff2");
    unicode-range: U+0000-00FF;
}
`);
        expect(fontFaceRule({ family: "Smith's", style: "normal", weight: 400, url: "data:font/ttf;base64,AAEA", format: "truetype" }, "'"))
            .toBe(`@font-face {
    font-family: 'Smith\\'s';
    font-style: normal;
    font-weight: 400;
    font-display: swap;
    src: url('data:font/ttf;base64,AAEA') format("truetype");
}
`);
    });

    test("embeds a file as a data: URL", () => {
        expect(dataUrl(new Uint8Array([0, 1, 0, 0]), "truetype")).toBe("data:font/ttf;base64,AAEAAA==");
        // Big enough to go through String.fromCharCode in more than one piece
        const big = new Uint8Array(100_000).map((_, i) => i % 256);
        expect(atob(base64(big)).length).toBe(100_000);
        expect(atob(base64(big)).charCodeAt(99_999)).toBe(99_999 % 256);
    });

    test("keeps a comment's text from ending it", () => {
        expect(commentText("a */ b\n\n")).toBe("a * / b");
    });

    test("says a or an", () => {
        expect(article("serif")).toBe("a");
        expect(article("unusual")).toBe("an");
    });
});

describe("reading", () => {
    test("finds the family in a stylesheet, however it's quoted", () => {
        expect(fontFamilyIn(fontFaceRule({ family: "Literata", style: "normal", weight: 400, url: "a.woff2", format: "woff2" }))).toBe("Literata");
        expect(fontFamilyIn("@font-face{font-family:'My \\'Font';src:url(a.woff2)}")).toBe("My 'Font");
        expect(fontFamilyIn("@font-face { src: url(a.woff2); font-family: Plain Name; }")).toBe("Plain Name");
        expect(fontFamilyIn("body { font-family: Georgia; }")).toBeUndefined();
    });

    test("finds the first family in a font-family list", () => {
        expect(firstFamily("'Courier Prime', 'Courier New', monospace")).toBe("Courier Prime");
        expect(firstFamily("\"It\\\"s\", serif")).toBe("It\"s");
        expect(firstFamily("Georgia, serif")).toBe("Georgia");
        expect(firstFamily("system-ui")).toBe("system-ui");
        expect(firstFamily("")).toBe("");
    });
});
