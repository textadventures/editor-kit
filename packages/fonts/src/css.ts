// Reading and writing the CSS for a font: @font-face rules, font-family lists, and the comments a
// font's stylesheet starts with

import type { FontFormat } from "./font-files.js";

export type Quote = "\"" | "'";

// Text as a CSS string. Quest Viva uses single quotes, since its player writes font settings into
// style="" attributes.
export const cssString = (text: string, quote: Quote = "\"") =>
    `${quote}${text.replace(quote === "\"" ? /["\\]/g : /['\\]/g, "\\$&")}${quote}`;

// Text for a comment. A comment can't contain the end of a comment.
export const commentText = (text: string) => text.replace(/\*\//g, "* /").trimEnd();

export interface FontFaceRule {
    family: string;
    style: "normal" | "italic";
    weight: number;
    // The file: a URL, relative to the stylesheet, or a data: URL (see dataUrl)
    url: string;
    format: FontFormat;
    unicodeRange?: string;
}

// An @font-face rule, ending with a blank line
export function fontFaceRule(rule: FontFaceRule, quote: Quote = "\""): string {
    return [
        "@font-face {",
        `    font-family: ${cssString(rule.family, quote)};`,
        `    font-style: ${rule.style};`,
        `    font-weight: ${rule.weight};`,
        "    font-display: swap;",
        `    src: url(${cssString(rule.url, quote)}) format("${rule.format}");`,
        ...(rule.unicodeRange ? [`    unicode-range: ${rule.unicodeRange};`] : []),
        "}",
        "",
    ].join("\n");
}

const MIME_TYPES: Record<FontFormat, string> = { truetype: "font/ttf", opentype: "font/otf", woff: "font/woff", woff2: "font/woff2" };

export const fontMimeType = (format: FontFormat) => MIME_TYPES[format];

export function base64(bytes: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
}

// A font file as a data: URL, to embed it in a stylesheet
export const dataUrl = (bytes: Uint8Array, format: FontFormat) => `data:${fontMimeType(format)};base64,${base64(bytes)}`;

// The family a stylesheet's first @font-face rule is for, if it has one
export function fontFamilyIn(css: string): string | undefined {
    const match = /@font-face\s*\{[^}]*?font-family\s*:\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^;}]+))/i.exec(css);
    if (!match) return undefined;
    return (match[1] ?? match[2] ?? match[3]).replace(/\\(.)/g, "$1").trim();
}

// The first family in a font-family list, unquoted: the font it's for
export function firstFamily(stack: string): string {
    const match = /^\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^,]*))/.exec(stack);
    if (!match) return "";
    return (match[1] ?? match[2] ?? match[3] ?? "").replace(/\\(.)/g, "$1").trim();
}

// "a" or "an", for "a serif font" and "an unusual one"
export const article = (word: string) => /^[aeiou]/i.test(word) ? "an" : "a";
