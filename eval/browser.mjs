// Plays real sign videos into the page's camera in Chrome and writes down what it shows.
// python eval/browser_clips.py, then: node eval/browser.mjs [site]
import { readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const site = process.argv[2] ?? "https://signbridge.your-people.workers.dev";
const films = readdirSync("eval/clips").filter((name) => name.endsWith(".mjpeg"));
const rows = [];
for (const film of films) {
	const browser = await chromium.launch({
		channel: "chrome",
		args: [
			"--use-fake-ui-for-media-stream",
			"--use-fake-device-for-media-stream",
			`--use-file-for-fake-video-capture=${resolve("eval/clips", film)}`,
			"--ignore-gpu-blocklist",
		],
	});
	const page = await (await browser.newContext({ permissions: ["camera"] })).newPage();
	await page.goto(site);
	await page.evaluate(() => {
		window.said = [];
		new MutationObserver(() =>
			window.said.push({
				word: document.getElementById("word").textContent,
				top: document.querySelector("#top li")?.textContent,
			}),
		).observe(document.getElementById("top"), { childList: true });
	});
	await page.getByRole("button", { name: "Start the camera" }).click();
	await page
		.waitForFunction(() => window.said.length >= 3, null, { timeout: 45_000 })
		.catch(() => {});
	const said = await page.evaluate(() => window.said);
	const speed = await page.locator("#speed").innerText();
	rows.push({ sign: film.replace(".mjpeg", "").replaceAll("_", " "), said, speed });
	console.log(JSON.stringify(rows.at(-1)));
	await browser.close();
}
writeFileSync(
	"results/browser.json",
	`${JSON.stringify({ what: "Videos from the dataset, played in a loop into the page's camera. The shipped model has seen them in training, so this checks the browser code and not the model.", rows }, null, 1)}\n`,
);
