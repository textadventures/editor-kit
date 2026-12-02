import { describe, expect, test } from "vitest";
import { fontFormatOf, guessFromFilename, readFontFileInfo, readLocalFontFiles } from "./font-files.js";

// A font file with only the tables that are read: a name table with the given names, and an OS/2
// table with a weight and the italic bit

interface Name { platform: number; language: number; id: number; text: string }

function nameTable(names: Name[]): Uint8Array {
    const strings = names.map(n => n.platform === 1
        ? Uint8Array.from(n.text, c => c.charCodeAt(0))
        : new Uint8Array([...n.text].flatMap(c => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 0xff])));
    const table = new Uint8Array(6 + names.length * 12 + strings.reduce((sum, s) => sum + s.length, 0));
    const view = new DataView(table.buffer);
    view.setUint16(2, names.length);
    view.setUint16(4, 6 + names.length * 12);
    let offset = 0;
    names.forEach((n, i) => {
        const at = 6 + i * 12;
        view.setUint16(at, n.platform);
        view.setUint16(at + 2, n.platform === 3 ? 1 : 0);
        view.setUint16(at + 4, n.language);
        view.setUint16(at + 6, n.id);
        view.setUint16(at + 8, strings[i].length);
        view.setUint16(at + 10, offset);
        table.set(strings[i], 6 + names.length * 12 + offset);
        offset += strings[i].length;
    });
    return table;
}

function os2Table(weight: number, italic: boolean): Uint8Array {
    const table = new Uint8Array(96);
    const view = new DataView(table.buffer);
    view.setUint16(4, weight);
    view.setUint16(62, italic ? 1 : 0x40);
    return table;
}

function tables(names: Name[], weight: number, italic: boolean): [string, Uint8Array][] {
    return [["OS/2", os2Table(weight, italic)], ["name", nameTable(names)]];
}

function sfnt(entries: [string, Uint8Array][], tag = "\0\x01\0\0"): Uint8Array {
    let offset = 12 + entries.length * 16;
    const bytes = new Uint8Array(offset + entries.reduce((sum, [, t]) => sum + t.length, 0));
    const view = new DataView(bytes.buffer);
    bytes.set(Uint8Array.from(tag, c => c.charCodeAt(0)));
    view.setUint16(4, entries.length);
    entries.forEach(([name, table], i) => {
        const at = 12 + i * 16;
        bytes.set(Uint8Array.from(name, c => c.charCodeAt(0)), at);
        view.setUint32(at + 8, offset);
        view.setUint32(at + 12, table.length);
        bytes.set(table, offset);
        offset += table.length;
    });
    return bytes;
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

// A table is stored compressed only where that makes it smaller, as the WOFF spec says
async function woff(entries: [string, Uint8Array][]): Promise<Uint8Array> {
    const compressed = await Promise.all(entries.map(async ([, t]) => {
        const deflated = await deflate(t);
        return deflated.length < t.length ? deflated : t;
    }));
    let offset = 44 + entries.length * 20;
    const bytes = new Uint8Array(offset + compressed.reduce((sum, t) => sum + t.length, 0));
    const view = new DataView(bytes.buffer);
    bytes.set(Uint8Array.from("wOFF", c => c.charCodeAt(0)));
    view.setUint32(4, 0x00010000);
    view.setUint32(8, bytes.length);
    view.setUint16(12, entries.length);
    entries.forEach(([name, table], i) => {
        const at = 44 + i * 20;
        bytes.set(Uint8Array.from(name, c => c.charCodeAt(0)), at);
        view.setUint32(at + 4, offset);
        view.setUint32(at + 8, compressed[i].length);
        view.setUint32(at + 12, table.length);
        bytes.set(compressed[i], offset);
        offset += compressed[i].length;
    });
    return bytes;
}

const US_ENGLISH = 0x409;

describe("formats", () => {
    test("knows a font file's format from its first bytes", () => {
        const padded = (tag: string) => Uint8Array.from(tag.padEnd(12, "\0"), c => c.charCodeAt(0));
        expect(fontFormatOf(padded("\0\x01\0\0"))).toBe("truetype");
        expect(fontFormatOf(padded("true"))).toBe("truetype");
        expect(fontFormatOf(padded("OTTO"))).toBe("opentype");
        expect(fontFormatOf(padded("wOFF"))).toBe("woff");
        expect(fontFormatOf(padded("wOF2"))).toBe("woff2");
        expect(fontFormatOf(padded("ttcf"))).toBeUndefined();
        expect(fontFormatOf(padded("PK\x03\x04"))).toBeUndefined();
        expect(fontFormatOf(new Uint8Array(4))).toBeUndefined();
    });
});

describe("reading a font file", () => {
    test("reads a TrueType file's family, weight and style", async () => {
        const bytes = sfnt(tables([{ platform: 3, language: US_ENGLISH, id: 1, text: "My Font" }], 700, true));
        expect(await readFontFileInfo(bytes, "truetype")).toEqual({ family: "My Font", weight: 700, italic: true });
    });

    test("prefers the typographic family, then US English, then any Windows name, then a Mac one", async () => {
        const read = (names: Name[]) => readFontFileInfo(sfnt(tables(names, 400, false)), "truetype").then(info => info.family);
        expect(await read([
            { platform: 3, language: US_ENGLISH, id: 1, text: "My Font Light" },
            { platform: 3, language: US_ENGLISH, id: 16, text: "My Font" },
        ])).toBe("My Font");
        expect(await read([
            { platform: 1, language: 0, id: 1, text: "Mac Name" },
            { platform: 3, language: 0x407, id: 1, text: "German Name" },
            { platform: 3, language: US_ENGLISH, id: 1, text: "English Name" },
        ])).toBe("English Name");
        expect(await read([
            { platform: 1, language: 0, id: 1, text: "Mac Name" },
            { platform: 3, language: 0x407, id: 1, text: "German Name" },
        ])).toBe("German Name");
        expect(await read([{ platform: 1, language: 0, id: 1, text: "Mac Name" }])).toBe("Mac Name");
    });

    test("reads a WOFF file's compressed tables", async () => {
        const bytes = await woff(tables([{ platform: 3, language: US_ENGLISH, id: 1, text: "Woff Font" }], 300, false));
        expect(fontFormatOf(bytes)).toBe("woff");
        expect(await readFontFileInfo(bytes, "woff")).toEqual({ family: "Woff Font", weight: 300, italic: false });
        // The mostly empty OS/2 table compresses, and the short name table doesn't
        const view = new DataView(bytes.buffer);
        expect(view.getUint32(44 + 8)).toBeLessThan(view.getUint32(44 + 12));
        expect(view.getUint32(64 + 8)).toBe(view.getUint32(64 + 12));
    });

    test("says nothing about a WOFF2 file, or one whose tables can't be read", async () => {
        expect(await readFontFileInfo(Uint8Array.from("wOF2".padEnd(64, "\0"), c => c.charCodeAt(0)), "woff2")).toEqual({});
        const truncated = sfnt(tables([{ platform: 3, language: US_ENGLISH, id: 1, text: "Cut Off" }], 400, false)).subarray(0, 40);
        expect(await readFontFileInfo(truncated, "truetype")).toEqual({});
    });
});

describe("guessing from a file's name", () => {
    test("finds the weight and style after the last dash", () => {
        expect(guessFromFilename("MyFont-BoldItalic.ttf")).toEqual({ family: "MyFont", weight: 700, style: "italic" });
        expect(guessFromFilename("My_Font-Regular.woff2")).toEqual({ family: "My Font", weight: 400, style: "normal" });
        expect(guessFromFilename("Font-SemiBold.otf")).toEqual({ family: "Font", weight: 600, style: "normal" });
        expect(guessFromFilename("Font-ExtraLightIt.otf")).toEqual({ family: "Font", weight: 200, style: "italic" });
        expect(guessFromFilename("Font_Black.ttf")).toEqual({ family: "Font", weight: 900, style: "normal" });
    });

    test("leaves a name alone that doesn't end in a style", () => {
        expect(guessFromFilename("Some-Family.ttf")).toEqual({ family: "Some Family", weight: 400, style: "normal" });
        expect(guessFromFilename("Plain.woff")).toEqual({ family: "Plain", weight: 400, style: "normal" });
    });
});

describe("reading the author's files", () => {
    test("reads files as one font, named by the first", async () => {
        const regular = sfnt(tables([{ platform: 3, language: US_ENGLISH, id: 1, text: "Their Font" }], 400, false));
        const bold = sfnt(tables([{ platform: 3, language: US_ENGLISH, id: 1, text: "Their Font Bold" }], 700, false));
        const woff2 = Uint8Array.from("wOF2".padEnd(64, "\0"), c => c.charCodeAt(0));
        const { family, faces } = await readLocalFontFiles([
            new File([regular], "TheirFont-Regular.ttf"),
            new File([bold], "TheirFont-Bold.ttf"),
            new File([woff2], "TheirFont-Italic.woff2"),
        ]);
        expect(family).toBe("Their Font");
        expect(faces.map(({ name, format, weight, style }) => ({ name, format, weight, style }))).toEqual([
            { name: "TheirFont-Regular.ttf", format: "truetype", weight: 400, style: "normal" },
            { name: "TheirFont-Bold.ttf", format: "truetype", weight: 700, style: "normal" },
            { name: "TheirFont-Italic.woff2", format: "woff2", weight: 400, style: "italic" },
        ]);
    });

    test("names a file that isn't a font", async () => {
        await expect(readLocalFontFiles([new File(["not a font at all"], "notes.txt")])).rejects.toThrow("notes.txt");
    });
});
