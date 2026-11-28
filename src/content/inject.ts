import { applySettings, ensureInjected, watchStyles } from "./apply";
import {
	CACHE_KEY,
	STORAGE_KEY,
	loadSettings,
	normalize,
	type Settings,
} from "../shared/settings";

function readCache(): Settings | null {
	try {
		const raw = localStorage.getItem(CACHE_KEY);
		return raw ? normalize(JSON.parse(raw)) : null;
	} catch {
		return null;
	}
}

function writeCache(settings: Settings): void {
	try {
		localStorage.setItem(CACHE_KEY, JSON.stringify(settings));
	} catch {
		// storage is blocked, the font will flash on load
	}
}

// apply the cached settings before the first paint
const cached = readCache();
if (cached) applySettings(cached);

watchStyles();
for (const name of ["turbo:load", "turbo:render", "pjax:end", "soft-nav:end"]) {
	document.addEventListener(name, ensureInjected);
}
window.addEventListener("pageshow", ensureInjected);
window.addEventListener("popstate", ensureInjected);

loadSettings()
	.then((settings) => {
		applySettings(settings);
		writeCache(settings);
	})
	.catch(() => undefined);

// live values from the popup while the size slider is dragged
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	if (message?.type === "ghf:preview") {
		applySettings(normalize(message.settings));
	}
	sendResponse(true);
});

chrome.storage.onChanged.addListener((changes, area) => {
	if (area !== "local" || !changes[STORAGE_KEY]) return;
	const settings = normalize(changes[STORAGE_KEY].newValue);
	applySettings(settings);
	writeCache(settings);
});
