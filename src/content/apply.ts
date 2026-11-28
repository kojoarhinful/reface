import {
	fontById,
	pickFontFile,
	type FontDef,
	type FontWeight,
} from "../fonts/manifest";
import {
	WEIGHT_SOURCE,
	codeFontOf,
	type Settings,
	type WeightChoice,
} from "../shared/settings";

const TEXT_FAMILY = "GH Font";
const CODE_FAMILY = "GH Font Code";
const RULES_ID = "ghfonts-style";
const VARS_ID = "ghfonts-vars";
const XHEIGHT_KEY = "ghfonts:xheight";

const WEIGHTS = [400, 500, 700] as const;
const MAX_CHAIN = 2;

const MONO_FALLBACK =
	'ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", Menlo, monospace';

const MONO_SELECTORS = [
	"code",
	"code *",
	"pre",
	"pre *",
	"kbd",
	"kbd *",
	"samp",
	"samp *",
	"tt",
	"tt *",
	".font-mono",
	".font-mono *",
	".blob-code",
	".blob-code *",
	".blob-num",
	".highlight",
	".highlight *",
	".react-code-text",
	".react-code-text *",
	".react-code-lines",
	".react-code-lines *",
	".react-line-number",
	'[class*="react-code"]',
	'[class*="react-code"] *',
	".diff-table",
	".diff-table *",
	".markdown-body pre",
	".markdown-body pre *",
	".cm-editor",
	".cm-editor *",
	".monaco-editor",
	".monaco-editor *",
	'[class*="CodeMirror"]',
	'[class*="CodeMirror"] *',
];

const ICON_FONTS = [
	".octicon",
	".codicon",
	".fa",
	".fas",
	".far",
	".fab",
	".fal",
	".fad",
	'[class*="fa-"]',
	".material-icons",
	".material-icons-outlined",
	".material-symbols-outlined",
	".material-symbols-rounded",
	".material-symbols-sharp",
	".bi",
	'[class*="bi-"]',
	".glyphicon",
	".devicon",
	".ti",
].join(", ");

// text GitHub hides on purpose, which must not be resized or it shows up
const HIDDEN_TEXT = [
	"thead",
	"caption",
	".sr-only",
	".visually-hidden",
	'[class*="sr-only"]',
	'[class*="visually-hidden"]',
	'[class*="VisuallyHidden"]',
].join(", ");

// the "html body" prefix makes these beat the catch-all text rule
const MONO_RULE = MONO_SELECTORS.map(
	(selector) => `html body ${selector}`,
).join(",\n");

type Role = "text" | "code";
type Entry = { family: string; id: string; fallback: string };
type Applied = { key: string; chain: Entry[]; fontId: string };

const applied: Record<Role, Applied | null> = { text: null, code: null };
const revisions: Record<Role, number> = { text: 0, code: 0 };
const styles = new Map<string, string>();
const preloaded = new Set<string>();
const xHeights = new Map<string, number>();
const measuring = new Set<string>();
let lastSettings: Settings | null = null;

function loadXHeights(): void {
	try {
		const saved = JSON.parse(localStorage.getItem(XHEIGHT_KEY) ?? "{}");
		for (const [id, value] of Object.entries(saved)) {
			if (typeof value === "number" && value > 0.2 && value < 0.9) {
				xHeights.set(id, value);
			}
		}
	} catch {
		// nothing saved yet
	}
}

function saveXHeights(): void {
	try {
		localStorage.setItem(
			XHEIGHT_KEY,
			JSON.stringify(Object.fromEntries(xHeights)),
		);
	} catch {
		// storage is blocked, it will be measured again next time
	}
}

loadXHeights();

// font-size-adjust needs the font's x-height, so measure it once from the file
function measureXHeight(font: FontDef): void {
	if (xHeights.has(font.id) || measuring.has(font.id)) return;
	measuring.add(font.id);

	const spec = `400 1000px "${TEXT_FAMILY} Preload ${font.id}"`;
	document.fonts
		.load(spec, "x")
		.then(() => {
			const context = document.createElement("canvas").getContext("2d");
			if (!context) return;
			context.font = spec;
			const ratio = context.measureText("x").actualBoundingBoxAscent / 1000;
			if (ratio < 0.2 || ratio > 0.9) return;
			xHeights.set(font.id, ratio);
			saveXHeights();
			if (lastSettings) applySettings(lastSettings);
		})
		.catch(() => undefined)
		.finally(() => measuring.delete(font.id));
}

function sizeAdjustOf(font: FontDef, percent: number): string {
	const xHeight = xHeights.get(font.id);
	if (!xHeight) return "none";
	return String(
		Number(((xHeight * font.sizeAdjust * percent) / 10000).toFixed(4)),
	);
}

function fontFace(
	font: FontDef,
	family: string,
	weight: FontWeight,
	source: FontWeight,
): string {
	const file = pickFontFile(font, source).file;
	const url = chrome.runtime.getURL(`fonts/${file}`);
	return `@font-face{font-family:'${family}';src:url('${url}') format('woff2');font-weight:${weight};font-style:normal;font-display:swap}`;
}

function facesCss(font: FontDef, family: string, weight: WeightChoice): string {
	const source = WEIGHT_SOURCE[weight];
	return WEIGHTS.map((w) => fontFace(font, family, w, source[w])).join("\n");
}

function writeStyle(id: string, css: string): void {
	if (css) styles.set(id, css);
	else styles.delete(id);

	// GitHub's page cache can bring back old copies of our tags, and an old
	// copy sitting later in the page wins, so only one tag per id may exist
	const found = document.querySelectorAll<HTMLStyleElement>(
		`style[id="${id}"]`,
	);
	for (let i = css ? 1 : 0; i < found.length; i++) found[i].remove();
	if (!css) return;

	let style: HTMLStyleElement | null = found.length ? found[0] : null;
	if (!style) {
		const parent = document.head ?? document.documentElement;
		if (!parent) return;
		style = document.createElement("style");
		style.id = id;
		parent.appendChild(style);
	}
	if (style.textContent !== css) style.textContent = css;
}

function loadWeights(family: string, size: number): void {
	for (const weight of WEIGHTS) {
		document.fonts
			.load(`${weight} ${size}px "${family}"`)
			.catch(() => undefined);
	}
}

// keeps every weight of the font loaded so weight changes show right away
function preloadFont(font: FontDef): void {
	if (preloaded.has(font.id)) return;
	preloaded.add(font.id);

	const family = `${TEXT_FAMILY} Preload ${font.id}`;
	const css = font.files
		.map((file) => {
			const url = chrome.runtime.getURL(`fonts/${file.file}`);
			return `@font-face{font-family:'${family}';src:url('${url}') format('woff2');font-weight:${file.weight};font-style:normal;font-display:swap}`;
		})
		.join("\n");
	writeStyle(`ghfonts-preload-${font.id}`, css);
	loadWeights(family, 16);
}

// A new font or weight gets a new family name, and the previous one stays
// behind it in the stack until the new one has loaded.
function syncFaces(
	role: Role,
	font: FontDef | null,
	baseName: string,
	weight: WeightChoice,
): void {
	const current = applied[role];

	if (!font) {
		current?.chain.forEach((entry) => writeStyle(entry.id, ""));
		applied[role] = null;
		return;
	}

	const key = `${font.id}|${weight}`;
	if (current?.key === key) return;

	const revision = ++revisions[role];
	const entry: Entry = {
		family: `${baseName} ${revision}`,
		id: `ghfonts-${role}-${revision}`,
		fallback: font.fallback,
	};
	writeStyle(entry.id, facesCss(font, entry.family, weight));
	loadWeights(entry.family, 16);

	const chain = [entry, ...(current?.chain ?? [])];
	chain.slice(MAX_CHAIN).forEach((old) => writeStyle(old.id, ""));
	applied[role] = { key, chain: chain.slice(0, MAX_CHAIN), fontId: font.id };
}

function stackOf(entry: Applied): string {
	const families = entry.chain.map((item) => `'${item.family}'`).join(", ");
	const preload = `'${TEXT_FAMILY} Preload ${entry.fontId}'`;
	return `${families}, ${preload}, ${entry.chain[0].fallback}`;
}

function updateVars(
	settings: Settings,
	textFont: FontDef | null,
	codeFont: FontDef | null,
): void {
	const text = applied.text;
	const code = applied.code;
	const vars: string[] = [];

	if (code && codeFont) {
		vars.push(
			`--ghf-mono:${stackOf(code)};`,
			"--fontStack-monospace:var(--ghf-mono) !important;",
			`--ghf-mono-size:${sizeAdjustOf(codeFont, settings.codeScale)};`,
		);
	} else {
		vars.push(
			`--ghf-mono:var(--fontStack-monospace, ${MONO_FALLBACK});`,
			"--ghf-mono-size:none;",
		);
	}

	if (text && textFont) {
		vars.push(
			`--ghf:${stackOf(text)};`,
			`--ghf-size:${sizeAdjustOf(textFont, settings.uiScale)};`,
			"--fontStack-system:var(--ghf) !important;",
			"--fontStack-sansSerif:var(--ghf) !important;",
			"--fontStack-sansSerifDisplay:var(--ghf) !important;",
		);
	}

	writeStyle(VARS_ID, `:root{\n  ${vars.join("\n  ")}\n}\n`);
}

function buildRules(hasText: boolean): string {
	const rules: string[] = [];

	if (hasText) {
		rules.push(
			`html body,\nhtml body *:not(:where(${ICON_FONTS})){\n  font-family:var(--ghf) !important;\n}`,
			"html body{\n  font-size-adjust:var(--ghf-size) !important;\n}",
			`html body :where(${ICON_FONTS}, ${HIDDEN_TEXT}){\n  font-size-adjust:none !important;\n}`,
			"html body .markdown-body thead{\n  font-size-adjust:var(--ghf-size) !important;\n}",
		);
	}

	rules.push(
		`${MONO_RULE}{\n  font-family:var(--ghf-mono) !important;\n  font-size-adjust:var(--ghf-mono-size, none) !important;\n}`,
	);
	return rules.join("\n") + "\n";
}

function clearAll(): void {
	for (const role of ["text", "code"] as const) {
		applied[role]?.chain.forEach((entry) => writeStyle(entry.id, ""));
		applied[role] = null;
	}
	writeStyle(VARS_ID, "");
	writeStyle(RULES_ID, "");
}

export function applySettings(settings: Settings): void {
	lastSettings = settings;

	const text = fontById(settings.fontId);
	const code = codeFontOf(settings);
	if (!text && !code) {
		clearAll();
		return;
	}

	for (const font of [text, code]) {
		if (!font) continue;
		preloadFont(font);
		measureXHeight(font);
	}

	syncFaces("text", text, TEXT_FAMILY, settings.textWeight);
	syncFaces("code", code, CODE_FAMILY, settings.codeWeight);
	updateVars(settings, text, code);
	writeStyle(RULES_ID, buildRules(!!text));
	ensureInjected();
}

export function ensureInjected(): void {
	for (const [id, css] of styles) writeStyle(id, css);
}

const watcher = new MutationObserver(() => {
	watch();
	ensureInjected();
});

function watch(): void {
	watcher.disconnect();
	watcher.observe(document, { childList: true });
	if (document.documentElement) {
		watcher.observe(document.documentElement, { childList: true });
	}
	if (document.head) watcher.observe(document.head, { childList: true });
}

// GitHub swaps parts of the page when you move between pages without a
// reload, which can remove our style tags. Put them back when that happens.
export function watchStyles(): void {
	watch();
}
