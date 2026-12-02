import { afterEach, describe, expect, test, vi } from "vitest";
import {
    chooseFaces, chooseWeights, downloadFont, faceFileName, faceFormat, fetchCatalogue, fontsourceId, licenceUrl, subsetLabel,
    type FontDetails,
} from "./fontsource.js";

const file = (name: string) => ({ url: { woff2: `https://cdn.example/${name}.woff2`, woff: `https://cdn.example/${name}.woff` } });

const literata: FontDetails = {
    id: "literata",
    family: "Literata",
    category: "serif",
    subsets: ["cyrillic", "latin", "latin-ext"],
    weights: [300, 400, 700, 900],
    styles: ["italic", "normal"],
    license: "OFL-1.1",
    npmVersion: "5.3.0",
    unicodeRange: { "latin": "U+0000-00FF", "latin-ext": "U+0100-02BA", "cyrillic": "U+0400-045F" },
    variants: Object.fromEntries(["300", "400", "700", "900"].map(weight => [weight, Object.fromEntries(["normal", "italic"].map(style =>
        [style, Object.fromEntries(["cyrillic", "latin", "latin-ext"].map(subset => [subset, file(`${subset}-${weight}-${style}`)]))]))])),
};

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("choosing files", () => {
    test("chooses a regular and a bold weight", () => {
        expect(chooseWeights([300, 400, 700, 900])).toEqual([400, 700]);
        expect(chooseWeights([400])).toEqual([400]);
        expect(chooseWeights([300, 500, 800])).toEqual([300, 800]);
        expect(chooseWeights([100, 200, 300])).toEqual([300]);
        expect(chooseWeights([])).toEqual([]);
    });

    test("chooses the files for the regular and bold weights, normal and italic, in the chosen subsets", () => {
        const faces = chooseFaces(literata, ["latin", "latin-ext", "greek"]);
        expect(faces.map(faceFileName)).toEqual([
            "latin-400-normal.woff2", "latin-ext-400-normal.woff2", "latin-400-italic.woff2", "latin-ext-400-italic.woff2",
            "latin-700-normal.woff2", "latin-ext-700-normal.woff2", "latin-700-italic.woff2", "latin-ext-700-italic.woff2",
        ]);
        expect(faces[1]).toEqual({
            weight: 400, style: "normal", subset: "latin-ext", unicodeRange: "U+0100-02BA", url: "https://cdn.example/latin-ext-400-normal.woff2",
        });
    });

    test("a subset that's numbered files, as a Japanese font's are, gets all of them", () => {
        const japanese: FontDetails = {
            ...literata, subsets: ["japanese", "latin"], weights: [400], styles: ["normal"],
            unicodeRange: { "[0]": "U+4E00-4EFF", "[1]": "U+4F00-4FFF", "latin": "U+0000-00FF" },
            variants: { "400": { normal: { "0": file("0"), "1": file("1"), "latin": file("latin") } } },
        };
        expect(chooseFaces(japanese, ["latin"]).map(faceFileName)).toEqual(["latin-400-normal.woff2"]);
        const faces = chooseFaces(japanese, ["japanese", "latin"]);
        expect(faces.map(faceFileName)).toEqual(["0-400-normal.woff2", "1-400-normal.woff2", "latin-400-normal.woff2"]);
        expect(faces[1].unicodeRange).toBe("U+4F00-4FFF");
    });

    test("uses a WOFF file where there's no WOFF2 one", () => {
        const old: FontDetails = {
            ...literata, weights: [400],
            variants: { "400": { normal: { latin: { url: { woff: "https://cdn.example/old.woff" } } } } },
        };
        const [face] = chooseFaces(old, ["latin"]);
        expect(faceFormat(face)).toBe("woff");
        expect(faceFileName(face)).toBe("latin-400-normal.woff");
    });
});

describe("names", () => {
    test("names subsets", () => {
        expect(subsetLabel("latin-ext")).toBe("Latin Extended");
        expect(subsetLabel("cyrillic")).toBe("Cyrillic");
    });

    test("gives Fontsource's id for a family", () => {
        expect(fontsourceId("Special Elite")).toBe("special-elite");
        expect(fontsourceId("  IM Fell English SC ")).toBe("im-fell-english-sc");
        expect(fontsourceId("Source Serif 4")).toBe("source-serif-4");
    });
});

describe("fetching", () => {
    test("fetches the list once, and again after it failed", async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(new Response("", { status: 503 }))
            .mockResolvedValueOnce(Response.json([{ id: "literata" }]));
        vi.stubGlobal("fetch", fetch);
        await expect(fetchCatalogue()).rejects.toThrow("answered 503");
        expect(await fetchCatalogue()).toEqual([{ id: "literata" }]);
        expect(await fetchCatalogue()).toEqual([{ id: "literata" }]);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    test("downloads a font's files and its licence", async () => {
        const fetch = vi.fn(async (url: string) => url === licenceUrl("literata", "5.3.0")
            ? new Response("SIL Open Font License")
            : new Response(new TextEncoder().encode(url)));
        vi.stubGlobal("fetch", fetch);
        const progress: number[] = [];
        const font = await downloadFont(literata, ["latin"], done => progress.push(done));
        expect(font.faces.map(faceFileName)).toEqual(["latin-400-normal.woff2", "latin-400-italic.woff2", "latin-700-normal.woff2", "latin-700-italic.woff2"]);
        expect(font.files.map(f => new TextDecoder().decode(f))).toEqual(font.faces.map(f => f.url));
        expect(font.licence).toBe("SIL Open Font License");
        expect(progress).toEqual([1, 2, 3, 4]);
    });

    test("downloads a font without its licence, if that can't be fetched", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/LICENSE") ? new Response("", { status: 404 }) : new Response("x")));
        expect((await downloadFont(literata, ["latin"])).licence).toBeUndefined();
    });

    test("fails if a file can't be downloaded, or there are none", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("700-italic") ? new Response("", { status: 500 }) : new Response("x")));
        await expect(downloadFont(literata, ["latin"])).rejects.toThrow("Couldn't download Literata: https://cdn.example/latin-700-italic.woff2 answered 500.");
        await expect(downloadFont({ ...literata, weights: [] }, ["latin"])).rejects.toThrow("Literata has no files to download.");
    });
});
