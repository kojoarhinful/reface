import { cp, mkdir, rm } from "node:fs/promises";
import { watch } from "node:fs";
import * as esbuild from "esbuild";

const watchMode = process.argv.includes("--watch");

const STATIC_FILES = [
	["manifest.json", "manifest.json"],
	["src/popup/popup.html", "popup.html"],
	["src/popup/popup.css", "popup.css"],
];

async function copyStatic() {
	await Promise.all(
		STATIC_FILES.map(([source, target]) => cp(source, `dist/${target}`)),
	);
}

const copyStaticPlugin = {
	name: "copy-static",
	setup(build) {
		build.onEnd(async (result) => {
			if (result.errors.length === 0) await copyStatic();
		});
	},
};

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("public/fonts", "dist/fonts", { recursive: true });
await cp("public/icons", "dist/icons", { recursive: true });

const buildOptions = {
	entryPoints: {
		popup: "src/popup/popup.ts",
		content: "src/content/inject.ts",
	},
	outdir: "dist",
	bundle: true,
	format: "iife",
	target: "chrome110",
	logLevel: "info",
	sourcemap: false,
	plugins: [copyStaticPlugin],
};

if (watchMode) {
	const ctx = await esbuild.context(buildOptions);
	await ctx.watch();

	const copyChanged = () => {
		void copyStatic().catch((error) => console.error(error));
	};

	// editors replace files, and a watch on the old inode stops firing, so
	// watch the folders instead.
	watch("src/popup", (_event, file) => {
		if (file === "popup.html" || file === "popup.css") copyChanged();
	});
	watch(".", (_event, file) => {
		if (file === "manifest.json") copyChanged();
	});

	console.log("watching src/ and static files ...");
} else {
	await esbuild.build(buildOptions);
}
