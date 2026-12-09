const CARD_GAP = 6;
const CARD_BOTTOM_MARGIN = 10;
const PICKER_MIN_HEIGHT = 140;
const PICKER_MAX_HEIGHT = 260;

type Tab = "text" | "code";

const $ = <T extends HTMLElement>(selector: string) =>
	document.querySelector<T>(selector);

export function initDropdowns(): void {
	const popup = $<HTMLElement>(".popup");
	const picker = $<HTMLDivElement>("#picker");
	const fonts = $<HTMLDivElement>("#fonts");
	const search = $<HTMLInputElement>("#search");
	const fontBtn = $<HTMLButtonElement>("#fontBtn");
	const fontName = $<HTMLSpanElement>("#fontName");
	const weightMenu = $<HTMLDivElement>("#weight");
	const weightBtn = $<HTMLButtonElement>("#weightBtn");
	const weightName = $<HTMLSpanElement>("#weightName");
	const targets = $<HTMLDivElement>("#targets");
	const names: Record<Tab, HTMLElement | null> = {
		text: $("#textName"),
		code: $("#codeName"),
	};

	if (
		!popup ||
		!picker ||
		!fonts ||
		!search ||
		!fontBtn ||
		!fontName ||
		!weightMenu ||
		!weightBtn ||
		!weightName
	) {
		console.warn("[reface] dropdown elements not found, check popup.html");
		return;
	}

	const dropdowns = [
		{ menu: picker, button: fontBtn },
		{ menu: weightMenu, button: weightBtn },
	];

	const currentTab = (): Tab =>
		$<HTMLElement>(".target.act")?.dataset.tab === "code" ? "code" : "text";

	const setText = (el: HTMLElement, value: string | null | undefined) => {
		if (value && el.textContent !== value) el.textContent = value;
	};

	const syncFont = () => setText(fontName, names[currentTab()]?.textContent);
	const syncWeight = () =>
		setText(
			weightName,
			weightMenu.querySelector("button.act")?.textContent?.trim(),
		);

	const setOpen = (menu: HTMLElement, button: HTMLElement, open: boolean) => {
		menu.classList.toggle("open", open);
		button.setAttribute("aria-expanded", String(open));
	};

	const closeAll = () =>
		dropdowns.forEach(({ menu, button }) => setOpen(menu, button, false));

	const toggle = (menu: HTMLElement, button: HTMLElement) => {
		const willOpen = !menu.classList.contains("open");
		closeAll();
		setOpen(menu, button, willOpen);
		return willOpen;
	};

	const fitPickerToCard = () => {
		const room =
			popup.getBoundingClientRect().bottom -
			fontBtn.getBoundingClientRect().bottom;
		const height = room - CARD_GAP - CARD_BOTTOM_MARGIN;
		picker.style.height = `${Math.max(PICKER_MIN_HEIGHT, Math.min(height, PICKER_MAX_HEIGHT))}px`;
	};

	fontBtn.addEventListener("click", (event) => {
		event.stopPropagation();
		if (!toggle(picker, fontBtn)) return;
		fitPickerToCard();
		fonts.querySelector(".row.act")?.scrollIntoView({ block: "center" });
		search.focus({ preventScroll: true });
	});

	weightBtn.addEventListener("click", (event) => {
		event.stopPropagation();
		toggle(weightMenu, weightBtn);
	});

	fonts.addEventListener("click", (event) => {
		if ((event.target as HTMLElement).closest(".row")) closeAll();
	});

	weightMenu.addEventListener("click", (event) => {
		if ((event.target as HTMLElement).closest("button")) closeAll();
	});

	picker.addEventListener("click", (event) => event.stopPropagation());
	document.addEventListener("click", closeAll);

	document.addEventListener("keydown", (event) => {
		if (event.key !== "Escape") return;
		const open = dropdowns.find(({ menu }) => menu.classList.contains("open"));
		closeAll();
		open?.button.focus();
	});

	const fontObserver = new MutationObserver(syncFont);
	for (const el of Object.values(names)) {
		if (el)
			fontObserver.observe(el, {
				childList: true,
				characterData: true,
				subtree: true,
			});
	}
	if (targets)
		fontObserver.observe(targets, {
			attributes: true,
			attributeFilter: ["class"],
			subtree: true,
		});

	new MutationObserver(syncWeight).observe(weightMenu, {
		attributes: true,
		attributeFilter: ["class"],
		subtree: true,
	});

	syncFont();
	syncWeight();
}
