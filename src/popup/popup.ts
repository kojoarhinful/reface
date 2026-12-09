import {
	FONTS,
	fontById,
	pickFontFile,
	type FontDef,
	type FontKind,
} from "../fonts/manifest";
import {
	DEFAULT_SETTINGS,
	SCALE_MAX,
	SCALE_MIN,
	codeFontOf,
	loadSettings,
	saveSettings,
	type Settings,
	type WeightChoice,
} from "../shared/settings";
import { initDropdowns } from "./ui";

const GITHUB_SANS =
	'-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif';

const PREVIEW_STYLE_ID = "ghf-preview";

const reduceMotion = window.matchMedia(
	"(prefers-reduced-motion: reduce)",
).matches;

type Tab = "text" | "code";

const HINTS: Record<Tab, string> = {
	text: "For GitHub's interface, comments and READMEs.",
	code: "For code blocks, diffs and inline code.",
};

const WEIGHT_NUMBER: Record<WeightChoice, number> = {
	regular: 400,
	medium: 500,
	bold: 700,
};

type FontRow = {
	id: string | null;
	kind: FontKind | null;
	search: string;
	button: HTMLButtonElement;
	chip: HTMLSpanElement;
	sub: HTMLSpanElement;
};

let settings: Settings = DEFAULT_SETTINGS;
let tab: Tab = "text";
let query = "";
let statusTimer: number | undefined;
let dragging = false;
let unsaved = false;
let activeTabId: number | undefined;
let triedInject = false;

const targetsEl = document.getElementById("targets") as HTMLDivElement;
const textNameEl = document.getElementById("textName") as HTMLSpanElement;
const codeNameEl = document.getElementById("codeName") as HTMLSpanElement;
const hintEl = document.getElementById("hint") as HTMLParagraphElement;
const fontsEl = document.getElementById("fonts") as HTMLDivElement;
const noneEl = document.getElementById("none") as HTMLParagraphElement;
const searchEl = document.getElementById("search") as HTMLInputElement;
const sizeBlockEl = document.getElementById("sizeBlock") as HTMLDivElement;
const sizeLabelEl = document.getElementById("sizeLabel") as HTMLSpanElement;
const sizeValueEl = document.getElementById("sizeValue") as HTMLOutputElement;
const sizeNoteEl = document.getElementById("sizeNote") as HTMLParagraphElement;
const scaleEl = document.getElementById("scale") as HTMLInputElement;
const weightEl = document.getElementById("weight") as HTMLDivElement;
const weightLabelEl = document.getElementById("weightLabel") as HTMLSpanElement;
const pillEl = document.getElementById("weightPill") as HTMLSpanElement;
const statusEl = document.getElementById("status") as HTMLSpanElement;
const resetEl = document.getElementById("reset") as HTMLButtonElement;
const liveEl = document.getElementById("live") as HTMLSpanElement;
const liveTextEl = document.getElementById("liveText") as HTMLSpanElement;

const rows: FontRow[] = [];
const sliderTweens = new WeakMap<HTMLInputElement, number>();

function familyFor(font: FontDef | null): string {
	return font ? `'pv-${font.id}', ${font.fallback}` : GITHUB_SANS;
}

function activeWeight(): WeightChoice {
	return tab === "text" ? settings.textWeight : settings.codeWeight;
}

function previewFaces(): string {
	return FONTS.map((font) =>
		([400, 500, 700] as const)
			.map((weight) => {
				const file = pickFontFile(font, weight).file;
				return `@font-face{font-family:'pv-${font.id}';src:url('fonts/${file}') format('woff2');font-weight:${weight};font-style:normal;font-display:swap;size-adjust:${font.sizeAdjust}%}`;
			})
			.join("\n"),
	).join("\n");
}

function preloadPreview(font: FontDef | null): void {
	if (!font) return;
	for (const weight of [400, 500, 700] as const) {
		document.fonts
			.load(`${weight} 14px "pv-${font.id}"`)
			.catch(() => undefined);
	}
}

function syncPreviewFaces(): void {
	let style = document.getElementById(
		PREVIEW_STYLE_ID,
	) as HTMLStyleElement | null;
	if (!style) {
		style = document.createElement("style");
		style.id = PREVIEW_STYLE_ID;
		document.head.appendChild(style);
	}
	const css = previewFaces();
	if (style.textContent !== css) style.textContent = css;
}

function showError(text: string, ms = 4000): void {
	statusEl.textContent = text;
	statusEl.classList.add("show");
	window.clearTimeout(statusTimer);
	statusTimer = window.setTimeout(() => {
		statusEl.classList.remove("show");
		statusEl.textContent = "";
	}, ms);
}

function buildFonts(): void {
	const items: Array<{
		id: string | null;
		name: string;
		kind: FontKind | null;
		font: FontDef | null;
	}> = [
		{ id: null, name: "GitHub default", kind: null, font: null },
		...FONTS.map((font) => ({
			id: font.id,
			name: font.name,
			kind: font.kind,
			font,
		})),
	];

	for (const item of items) {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "row";
		button.setAttribute("role", "option");
		button.setAttribute("aria-selected", "false");

		const label = document.createElement("span");
		label.className = "row-text";

		const name = document.createElement("span");
		name.className = "row-name";
		name.textContent = item.name;
		name.style.fontFamily = familyFor(item.font);

		const sub = document.createElement("span");
		sub.className = "row-sub";

		label.append(name, sub);

		const chip = document.createElement("span");
		chip.className = "row-kind";

		button.append(label, chip);
		button.addEventListener(
			"click",
			() =>
				void update(
					tab === "text" ? { fontId: item.id } : { codeFontId: item.id },
				),
		);
		fontsEl.appendChild(button);

		rows.push({
			id: item.id,
			kind: item.kind,
			search: `${item.name} ${item.kind ?? ""}`.toLowerCase(),
			button,
			chip,
			sub,
		});
	}
}

// the code tab only lists mono fonts
function inTab(row: FontRow): boolean {
	if (row.id === null) return true;
	return tab === "text" || row.kind === "mono";
}

function visibleRows(): FontRow[] {
	return rows.filter((row) => !row.button.hidden);
}

function applyFilter(): void {
	const term = query.trim().toLowerCase();
	let visible = 0;

	for (const row of rows) {
		const match = inTab(row) && (!term || row.search.includes(term));
		row.button.hidden = !match;
		if (match) visible++;
	}

	noneEl.hidden = visible > 0;
}

function syncFonts(): void {
	const current = tab === "text" ? settings.fontId : settings.codeFontId;

	for (const row of rows) {
		const active = current === row.id;
		row.button.classList.toggle("act", active);
		row.button.setAttribute("aria-selected", String(active));
		row.button.tabIndex = active ? 0 : -1;

		row.chip.textContent = tab === "text" && row.kind ? row.kind : "";

		row.sub.textContent =
			row.id === null
				? tab === "text"
					? "Keep GitHub's own font"
					: "Keep GitHub's own code font"
				: "";
	}
}

function renderTargets(): void {
	const text = fontById(settings.fontId);
	const code = codeFontOf(settings);

	textNameEl.textContent = text?.name ?? "GitHub default";
	textNameEl.style.fontFamily = familyFor(text);
	codeNameEl.textContent = code?.name ?? "GitHub default";
	codeNameEl.style.fontFamily = familyFor(code);

	preloadPreview(text);
	preloadPreview(code);

	const root = document.documentElement;
	root.style.setProperty(
		"--text-weight",
		String(WEIGHT_NUMBER[settings.textWeight]),
	);
	root.style.setProperty(
		"--code-weight",
		String(WEIGHT_NUMBER[settings.codeWeight]),
	);
	root.style.setProperty("--row-weight", String(WEIGHT_NUMBER[activeWeight()]));

	for (const button of targetsEl.querySelectorAll<HTMLButtonElement>(
		"button",
	)) {
		const on = button.dataset.tab === tab;
		button.classList.toggle("act", on);
		button.setAttribute("aria-pressed", String(on));
	}
	hintEl.textContent = HINTS[tab];
}

function renderWeight(): void {
	const current = activeWeight();
	weightLabelEl.textContent = tab === "text" ? "Text weight" : "Code weight";
	let active: HTMLButtonElement | null = null;
	for (const button of weightEl.querySelectorAll<HTMLButtonElement>("button")) {
		const on = button.dataset.weight === current;
		button.classList.toggle("act", on);
		button.setAttribute("aria-pressed", String(on));
		if (on) active = button;
	}
	if (active) {
		pillEl.style.width = `${active.offsetWidth}px`;
		pillEl.style.transform = `translateX(${active.offsetLeft}px)`;
	}
}

function ratioOf(value: number): number {
	return (value - SCALE_MIN) / (SCALE_MAX - SCALE_MIN);
}

function setSlider(value: number, animate: boolean): void {
	const track = scaleEl.parentElement as HTMLElement;
	const paint = (v: number) => {
		scaleEl.value = String(Math.round(v));
		sizeValueEl.textContent = `${scaleEl.value}%`;
		const ratio = ratioOf(Number(scaleEl.value));
		scaleEl.style.setProperty("--pct", `${ratio * 100}%`);
		track.style.setProperty("--ratio", String(ratio));
	};

	cancelAnimationFrame(sliderTweens.get(scaleEl) ?? 0);
	const from = Number(scaleEl.value);
	if (!animate || reduceMotion || Math.abs(from - value) < 1) {
		paint(value);
		return;
	}

	const start = performance.now();
	const step = (now: number) => {
		const t = Math.min(1, (now - start) / 240);
		paint(from + (value - from) * (1 - Math.pow(1 - t, 3)));
		if (t < 1) sliderTweens.set(scaleEl, requestAnimationFrame(step));
	};
	sliderTweens.set(scaleEl, requestAnimationFrame(step));
}

function renderSizes(animate = false): void {
	const font =
		tab === "text" ? fontById(settings.fontId) : codeFontOf(settings);
	const value = tab === "text" ? settings.uiScale : settings.codeScale;

	sizeLabelEl.textContent = tab === "text" ? "Text size" : "Code size";
	setSlider(value, animate);
	scaleEl.disabled = !font;
	sizeBlockEl.classList.toggle("off", !font);
	sizeNoteEl.textContent = font
		? "100% is the font's normal size."
		: "Pick a font above to resize it.";
}

// Sends a message to the page. If the page's script is not there (GitHub
// sometimes loads pages in a way that skips it), load it once and try again.
async function reachPage(tabId: number, message: object): Promise<boolean> {
	try {
		await chrome.tabs.sendMessage(tabId, message);
		return true;
	} catch {
		if (triedInject) return false;
		triedInject = true;
	}

	try {
		await chrome.scripting.executeScript({
			target: { tabId },
			files: ["content.js"],
		});
		await chrome.tabs.sendMessage(tabId, message);
		return true;
	} catch {
		return false;
	}
}

function showLive(text: string, on: boolean, title: string): void {
	liveEl.classList.toggle("off", !on);
	liveTextEl.textContent = text;
	liveEl.title = title;
}

async function syncLive(): Promise<void> {
	try {
		const [active] = await chrome.tabs.query({
			active: true,
			currentWindow: true,
		});
		activeTabId = active?.id;
		const onGithub =
			!!active?.url && /^https:\/\/(gist\.)?github\.com\//.test(active.url);

		if (!onGithub || active?.id === undefined) {
			showLive("Not a GitHub page", false, "Open github.com to see the font");
			return;
		}

		const reachable = await reachPage(active.id, { type: "ghf:ping" });
		if (reachable) {
			showLive("Active on this tab", true, "Changes apply instantly on GitHub");
		} else {
			showLive(
				"Reload this page",
				false,
				"The extension can't reach this page, reload it once",
			);
		}
	} catch {
		showLive("Not a GitHub page", false, "Open github.com to see the font");
	}
}

function atDefaults(value: Settings): boolean {
	return (
		value.fontId === DEFAULT_SETTINGS.fontId &&
		value.codeFontId === DEFAULT_SETTINGS.codeFontId &&
		value.textWeight === DEFAULT_SETTINGS.textWeight &&
		value.codeWeight === DEFAULT_SETTINGS.codeWeight &&
		value.uiScale === DEFAULT_SETTINGS.uiScale &&
		value.codeScale === DEFAULT_SETTINGS.codeScale
	);
}

function render(animate = false): void {
	applyFilter();
	syncFonts();
	syncPreviewFaces();
	renderTargets();
	renderWeight();
	renderSizes(animate);
	resetEl.disabled = atDefaults(settings);
}

async function update(
	patch: Partial<Settings>,
	animate = false,
): Promise<void> {
	const previous = settings;
	settings = { ...settings, ...patch };
	unsaved = false;
	render(animate);
	try {
		await saveSettings(settings);
	} catch {
		settings = previous;
		render();
		showError("Could not save");
	}
}

// sends the size straight to the page, without going through storage
function previewOnPage(): void {
	if (activeTabId === undefined) return;
	void reachPage(activeTabId, { type: "ghf:preview", settings });
}

function updateScale(value: number): void {
	settings = {
		...settings,
		...(tab === "text" ? { uiScale: value } : { codeScale: value }),
	};
	unsaved = true;
	renderSizes();
	resetEl.disabled = atDefaults(settings);
	previewOnPage();
}

function saveScale(): void {
	if (!unsaved) return;
	unsaved = false;
	saveSettings(settings).catch(() => showError("Could not save"));
}

// dragging near 100% sticks to it, arrow keys are left alone
function snap(value: number): number {
	return dragging && Math.abs(value - 100) <= 2 ? 100 : value;
}

function focusRow(index: number): void {
	visibleRows()[index]?.button.focus();
}

targetsEl.addEventListener("click", (event) => {
	const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
		"button",
	);
	const next = button?.dataset.tab as Tab | undefined;
	if (!next || next === tab) return;
	tab = next;
	query = "";
	searchEl.value = "";
	fontsEl.scrollTop = 0;
	render(true);
	searchEl.focus();
});

searchEl.addEventListener("input", () => {
	query = searchEl.value;
	applyFilter();
	fontsEl.scrollTop = 0;
});

searchEl.addEventListener("keydown", (event) => {
	if (event.key === "ArrowDown") {
		event.preventDefault();
		focusRow(0);
	} else if (event.key === "Enter") {
		event.preventDefault();
		visibleRows()[0]?.button.click();
	} else if (event.key === "Escape" && query) {
		event.preventDefault();
		query = "";
		searchEl.value = "";
		applyFilter();
	}
});

fontsEl.addEventListener("keydown", (event) => {
	const list = visibleRows();
	const current = list.findIndex(
		(row) => row.button === document.activeElement,
	);
	if (current < 0) return;

	let next = current;
	if (event.key === "ArrowDown" || event.key === "ArrowRight") {
		next = Math.min(current + 1, list.length - 1);
	} else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
		next = Math.max(current - 1, 0);
	} else if (event.key === "Home") {
		next = 0;
	} else if (event.key === "End") {
		next = list.length - 1;
	} else if (event.key === "Escape") {
		event.preventDefault();
		searchEl.focus();
		return;
	} else {
		return;
	}

	event.preventDefault();
	list[next]?.button.focus();
});

weightEl.addEventListener("click", (event) => {
	const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
		"button",
	);
	const weight = button?.dataset.weight as WeightChoice | undefined;
	if (!weight) return;
	void update(tab === "text" ? { textWeight: weight } : { codeWeight: weight });
});

scaleEl.min = String(SCALE_MIN);
scaleEl.max = String(SCALE_MAX);
scaleEl.step = "1";
scaleEl.addEventListener("pointerdown", () => {
	dragging = true;
});
window.addEventListener("pointerup", () => {
	dragging = false;
});
scaleEl.addEventListener("input", () => {
	const value = snap(Number(scaleEl.value));
	scaleEl.value = String(value);
	updateScale(value);
});
scaleEl.addEventListener("change", saveScale);
window.addEventListener("pagehide", saveScale);

resetEl.addEventListener("click", () => {
	void update({ ...DEFAULT_SETTINGS }, true);
});

document.documentElement.style.setProperty("--tick", String(ratioOf(100)));

buildFonts();
render();
requestAnimationFrame(() => weightEl.classList.add("ready"));
searchEl.focus();
void syncLive();
loadSettings()
	.then((loaded) => {
		settings = loaded;
		render();
	})
	.catch(() => showError("Could not load settings"));
initDropdowns();
