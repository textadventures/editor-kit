// Fonts from Fontsource (Google Fonts and other open source fonts): its list, a font's files,
// and choosing and downloading the ones a game or story needs. Where they're kept is up to the
// app: Squiffy writes them into the story's folder, Quest Viva embeds them in one stylesheet.

const API = "https://api.fontsource.org/v1/fonts";

export type FontCategory = "serif" | "sans-serif" | "display" | "handwriting" | "monospace" | string;

// A font in Fontsource's list
export interface FontSummary {
    id: string;
    family: string;
    category: FontCategory;
    subsets: string[];
    weights: number[];
    styles: string[];
    license?: string;
}

// A font's files: variants[weight][style][subset].url.woff2. The subsets of a font with a lot of
// characters, such as a Japanese one, are numbered ("0", "1", ...), with unicodeRange keys "[0]" etc.
export interface FontDetails extends FontSummary {
    npmVersion?: string;
    unicodeRange: Record<string, string>;
    variants: Record<string, Record<string, Record<string, { url: Record<string, string> }>>>;
}

// One of a font's files: one weight and style, in one subset
export interface FontFace {
    weight: number;
    style: "normal" | "italic";
    // The subset's key in the font's variants, and its unicode-range, if it has one
    subset: string;
    unicodeRange?: string;
    url: string;
}

// The subsets a new font has to start with, if it has them: enough for English and most
// European languages
export const DEFAULT_SUBSETS = ["latin", "latin-ext"];

// A subset's name to show, e.g. "latin-ext" -> "Latin Extended"
export function subsetLabel(subset: string): string {
    return subset.split("-").map(word => word === "ext" ? "Extended" : word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

// Fontsource's id for a family, such as "Special Elite" -> "special-elite", to find a font by the
// name a game gave it
export const fontsourceId = (family: string) => family.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

let catalogue: Promise<FontSummary[]> | undefined;

// Fontsource's whole list, fetched once. Fails offline, and then fetches it again next time.
export function fetchCatalogue(): Promise<FontSummary[]> {
    catalogue ??= fetchJson<FontSummary[]>(API).catch((error: unknown) => {
        catalogue = undefined;
        throw error;
    });
    return catalogue;
}

export const fetchFontDetails = (id: string) => fetchJson<FontDetails>(`${API}/${encodeURIComponent(id)}`);

async function fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return await response.json() as T;
}

// The URL of a font's normal, regular weight Latin file, to show its name in the font
export function previewUrl(id: string): string {
    return `https://cdn.jsdelivr.net/fontsource/fonts/${encodeURIComponent(id)}@latest/latin-400-normal.woff2`;
}

// The URL of a font's licence, which has to stay with it
export function licenceUrl(id: string, npmVersion: string): string {
    return `https://cdn.jsdelivr.net/npm/@fontsource/${encodeURIComponent(id)}@${encodeURIComponent(npmVersion)}/LICENSE`;
}

// The weights a game needs: the regular one (400, or the closest there is) for its text, and a
// bold one (700, or the heaviest heavier one) for <b> and headings, if the font has one
export function chooseWeights(weights: number[]): number[] {
    if (!weights.length) return [];
    const regular = [...weights].sort((a, b) => Math.abs(a - 400) - Math.abs(b - 400) || a - b)[0];
    const heavier = weights.filter(w => w >= regular + 200);
    const bold = heavier.includes(700) ? 700 : heavier.length ? Math.max(...heavier) : undefined;
    return bold === undefined ? [regular] : [regular, bold];
}

// The files to download for a font: its regular and bold weights, normal and italic, in the
// chosen subsets. A subset that isn't among the font's files by name (such as "japanese") is the
// font's numbered subsets.
export function chooseFaces(font: FontDetails, subsets: string[]): FontFace[] {
    const faces: FontFace[] = [];
    for (const weight of chooseWeights(font.weights)) {
        for (const style of ["normal", "italic"] as const) {
            const files = font.variants[String(weight)]?.[style];
            if (!files) continue;
            const keys = Object.keys(files);
            const numbered = keys.filter(key => /^\d+$/.test(key));
            const wanted = new Set(subsets.flatMap(subset => keys.includes(subset) ? [subset] : numbered));
            for (const subset of keys.filter(key => wanted.has(key))) {
                const url = files[subset].url.woff2 ?? files[subset].url.woff;
                if (!url) continue;
                faces.push({
                    weight, style, subset, url,
                    unicodeRange: font.unicodeRange[subset] ?? font.unicodeRange[`[${subset}]`],
                });
            }
        }
    }
    return faces;
}

// A face's file format, from its URL
export const faceFormat = (face: FontFace): "woff" | "woff2" => face.url.endsWith(".woff") ? "woff" : "woff2";

// A name for a face's file, such as "latin-400-normal.woff2", for an app that keeps them as files
export const faceFileName = (face: FontFace) => `${face.subset}-${face.weight}-${face.style}.${faceFormat(face)}`;

export interface DownloadedFont {
    faces: FontFace[];
    // Each face's file, in the same order
    files: Uint8Array[];
    // The font's licence, if it could be fetched
    licence?: string;
}

// Downloads the files for a font's regular and bold weights in the chosen subsets, and its
// licence. Throws if the font has no such files, or one of them can't be downloaded, so an app can
// leave the game as it was unless the whole font can be added.
export async function downloadFont(font: FontDetails, subsets: string[],
    onprogress?: (done: number, total: number) => void): Promise<DownloadedFont> {
    const faces = chooseFaces(font, subsets);
    if (!faces.length) throw new Error(`${font.family} has no files to download.`);
    let done = 0;
    const download = async (url: string) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Couldn't download ${font.family}: ${url} answered ${response.status}.`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        onprogress?.(++done, faces.length);
        return bytes;
    };
    const [files, licence] = await Promise.all([
        Promise.all(faces.map(face => download(face.url))),
        font.npmVersion
            ? fetch(licenceUrl(font.id, font.npmVersion)).then(r => r.ok ? r.text() : undefined).catch(() => undefined)
            : Promise.resolve(undefined),
    ]);
    return { faces, files, licence };
}
