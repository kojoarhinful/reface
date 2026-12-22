export type FontKind = "sans" | "serif" | "mono";

export type FontWeight = 400 | 500 | 700;

export type FontFile = {
	weight: FontWeight;
	file: string;
};

export type FontDef = {
	id: string;
	name: string;
	kind: FontKind;
	fallback: string;
	/** scales glyphs and metrics so the font matches github's default size */
	sizeAdjust: number;
	files: FontFile[];
};

const FALLBACKS: Record<FontKind, string> = {
	mono: 'ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", Menlo, monospace',
	sans: "ui-sans-serif, system-ui, -apple-system, sans-serif",
	serif: "ui-serif, Georgia, serif",
};

// builds the full entry from a name. the id is the name in lowercase with
// dashes, and the files are <id>-400.woff2 and so on in public/fonts
function font(
	name: string,
	kind: FontKind,
	sizeAdjust = 100,
	weights: FontWeight[] = [400, 500, 700],
): FontDef {
	const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
	return {
		id,
		name,
		kind,
		fallback: FALLBACKS[kind],
		sizeAdjust,
		files: weights.map((weight) => ({ weight, file: `${id}-${weight}.woff2` })),
	};
}

// to add a font, put its woff2 files in public/fonts and add one line here.
// the popup list, previews and @font-face rules all read this list.
// check SETUP.md for the full steps
// font(name, kind, size adjust, weights it has)
export const FONTS: FontDef[] = [
	font("Geist Mono", "mono", 101),
	font("Google Sans Code", "mono", 100),
	font("Reddit Mono", "mono", 99),
	font("JetBrains Mono", "mono", 98),
	font("Fira Code", "mono", 102),
	font("Cascadia Code", "mono", 102),
	font("Source Code Pro", "mono", 109),
	font("IBM Plex Mono", "mono", 101),
	font("Commit Mono", "mono", 100),
	font("Monaspace Neon", "mono", 99),
	font("Victor Mono", "mono", 90),
	font("Inconsolata", "mono", 110),
	font("Roboto Mono", "mono", 100),
	font("DM Mono", "mono", 101, [400, 500]),
	font("Intel One Mono", "mono", 109),
	font("Martian Mono", "mono", 85),
	font("Maple Mono", "mono", 93),
	font("Hack", "mono", 94, [400, 700]),
	font("Space Mono", "mono", 104, [400, 700]),
	font("Anonymous Pro", "mono", 113, [400, 700]),
	font("Atkinson Mono", "mono", 104),
	font("Azeret Mono", "mono", 92),
	font("Kode Mono", "mono", 96),
	font("Inter", "sans", 99),
	font("Space Grotesk", "sans", 106),
	font("Geist", "sans", 101),
	font("IBM Plex Sans", "sans", 101),
	font("Manrope", "sans", 98),
	font("Instrument Sans", "sans", 100),
	font("Plus Jakarta Sans", "sans", 96),
];

export function fontById(id: string | null): FontDef | null {
	if (!id) return null;
	return FONTS.find((font) => font.id === id) ?? null;
}

// dm mono has no 700 file, so fall back to the closest weight it does have
export function pickFontFile(font: FontDef, weight: FontWeight): FontFile {
	return (
		font.files.find((file) => file.weight === weight) ??
		font.files.find((file) => file.weight === 500) ??
		font.files.find((file) => file.weight === 400) ??
		font.files[0]
	);
}
