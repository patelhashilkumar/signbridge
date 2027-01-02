/**
 * Fetches the two Fontshare typefaces into public/fonts, where the site serves them from.
 * Their licence allows that, but not putting the files in a public repository, so they are never committed.
 * https://www.fontshare.com/licenses/itf-ffl
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";

const FONTS = {
	"tanker-400": "tanker@400",
	"general-sans-400": "general-sans@400",
	"general-sans-500": "general-sans@500",
	"general-sans-600": "general-sans@600",
};
const FOLDER = "public/fonts";
const TRIES = 4;

async function get(url) {
	for (let left = TRIES; ; left -= 1) {
		try {
			const response = await fetch(url);
			if (response.ok) return response;
			throw new Error(`${response.status} from ${url}`);
		} catch (error) {
			if (left === 1) throw error;
			await setTimeout(1000);
		}
	}
}

mkdirSync(FOLDER, { recursive: true });
await Promise.all(
	Object.entries(FONTS).map(async ([name, font]) => {
		const file = `${FOLDER}/${name}.woff2`;
		if (existsSync(file)) return;
		const css = await (await get(`https://api.fontshare.com/v2/css?f[]=${font}`)).text();
		const path = /\/\/cdn\.fontshare\.com\/[^']+\.woff2/.exec(css)?.[0];
		if (!path) throw new Error(`Fontshare has no woff2 for ${font}`);
		const bytes = new Uint8Array(await (await get(`https:${path}`)).arrayBuffer());
		if (new TextDecoder().decode(bytes.subarray(0, 4)) !== "wOF2")
			throw new Error(`${name} is not a font`);
		writeFileSync(file, bytes);
	}),
);
