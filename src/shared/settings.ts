import {
	FONTS,
	fontById,
	type FontDef,
	type FontWeight,
} from "../fonts/manifest";

export type WeightChoice = "regular" | "medium" | "bold";

export type Settings = {
	// null means keep GitHub's font
	fontId: string | null;
	// null means keep GitHub's code font
	codeFontId: string | null;
	textWeight: WeightChoice;
	codeWeight: WeightChoice;
	// percent, 100 is normal size
	uiScale: number;
	codeScale: number;
};

export const SCALE_MIN = 65;
export const SCALE_MAX = 110;

// do nothing until a font is picked
export const DEFAULT_SETTINGS: Settings = {
	fontId: null,
	codeFontId: null,
	textWeight: "regular",
	codeWeight: "regular",
	uiScale: 100,
	codeScale: 100,
};

// GitHub asks for 400, 500 and 700. this says which weight to actually load for each choice
export const WEIGHT_SOURCE: Record<
	WeightChoice,
	Record<FontWeight, FontWeight>
> = {
	regular: { 400: 400, 500: 500, 700: 700 },
	medium: { 400: 500, 500: 500, 700: 700 },
	bold: { 400: 700, 500: 700, 700: 700 },
};

export const STORAGE_KEY = "ghfonts:settings";

// read at document_start so the font shows up before the first paint
export const CACHE_KEY = "ghfonts:cache";

const WEIGHT_CHOICES: WeightChoice[] = ["regular", "medium", "bold"];

function weightOf(value: unknown, fallback: WeightChoice): WeightChoice {
	return WEIGHT_CHOICES.includes(value as WeightChoice)
		? (value as WeightChoice)
		: fallback;
}

function clampScale(value: unknown, fallback: number): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
	return Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round(value)));
}

export function normalize(value: unknown): Settings {
	const raw = (value ?? {}) as Partial<Settings> & { weight?: unknown };

	const fontId =
		raw.fontId === null
			? null
			: FONTS.some((font) => font.id === raw.fontId)
				? (raw.fontId as string)
				: DEFAULT_SETTINGS.fontId;

	let codeFontId: string | null;
	if (raw.codeFontId === null) {
		codeFontId = null;
	} else if (
		FONTS.some((font) => font.id === raw.codeFontId && font.kind === "mono")
	) {
		codeFontId = raw.codeFontId as string;
	} else {
		// old versions made code follow the text font if it was mono
		const text = fontById(fontId);
		const followed = raw.codeFontId === "text" || raw.codeFontId === undefined;
		codeFontId =
			followed && text && text.kind === "mono"
				? text.id
				: DEFAULT_SETTINGS.codeFontId;
	}

	// old versions had a single weight for everything, so use it for both
	const legacyWeight = weightOf(raw.weight, DEFAULT_SETTINGS.textWeight);

	return {
		fontId,
		codeFontId,
		textWeight: weightOf(raw.textWeight, legacyWeight),
		codeWeight: weightOf(raw.codeWeight, legacyWeight),
		uiScale: clampScale(raw.uiScale, DEFAULT_SETTINGS.uiScale),
		codeScale: clampScale(raw.codeScale, DEFAULT_SETTINGS.codeScale),
	};
}

// the font used for code, or null for GitHub's own
export function codeFontOf(settings: Settings): FontDef | null {
	return fontById(settings.codeFontId);
}

// throws if storage isn't available
export async function loadSettings(): Promise<Settings> {
	const result = await chrome.storage.local.get(STORAGE_KEY);
	return normalize(result[STORAGE_KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
	await chrome.storage.local.set({ [STORAGE_KEY]: settings });
}
