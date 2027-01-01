import { expect, test } from "@playwright/test";

test("finds a camera, starts the models and sends nothing out", async ({ page, baseURL }) => {
	const sent: string[] = [];
	page.on("request", (request) => {
		const url = new URL(request.url());
		const isOwn =
			url.origin === new URL(baseURL ?? "").origin || ["blob:", "data:"].includes(url.protocol);
		if (!isOwn || request.method() !== "GET" || request.postData() !== null)
			sent.push(`${request.method()} ${request.url()}`);
	});
	page.on("websocket", (socket) => sent.push(`socket ${socket.url()}`));
	await page.goto("/");
	await expect(page.getByText("Your video stays on this device.")).toBeVisible();
	await expect(page.locator("#words li")).toHaveCount(50);
	await page.getByRole("button", { name: "Start the camera" }).click();
	await expect(page.locator("#speed")).toContainText("pictures a second", { timeout: 90_000 });
	const after: string[] = [];
	page.on("request", (request) => after.push(request.url()));
	await page.waitForTimeout(3000);
	expect(sent).toEqual([]);
	expect(after).toEqual([]); // once it runs, it does not even load anything
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
	);
	expect(overflow).toBe(0);
	await page.getByRole("button", { name: "Stop" }).click();
	await expect(page.getByRole("status")).toContainText("Camera off");
});

test("the page is not allowed to contact other sites", async ({ page }) => {
	await page.goto("/");
	const result = await page.evaluate(() =>
		fetch("https://example.com/", { method: "POST", body: "x", mode: "no-cors" }).then(
			() => "sent",
			() => "blocked",
		),
	);
	expect(result).toBe("blocked");
});

test("the page may load its own fonts", async ({ page }) => {
	await page.goto("/");
	const isLoaded = () =>
		page.evaluate(() => [...document.fonts].some((font) => font.status === "loaded"));
	await expect.poll(isLoaded, { timeout: 15_000 }).toBe(true);
});

test("explains what to do without a camera", async ({ browser, baseURL }) => {
	const context = await browser.newContext({ permissions: [] });
	const page = await context.newPage();
	await page.addInitScript(() => {
		navigator.mediaDevices.getUserMedia = () =>
			Promise.reject(new DOMException("no", "NotAllowedError"));
	});
	await page.goto(baseURL ?? "/");
	await page.getByRole("button", { name: "Start the camera" }).click();
	await expect(page.getByRole("status")).toContainText("Allow it");
	await context.close();
});

test("the security rules block nothing that the page needs", async ({ page }) => {
	const blocked: string[] = [];
	page.on("console", (message) => {
		if (/Content.Security.Policy/i.test(message.text())) blocked.push(message.text());
	});
	await page.goto("/");
	await page.waitForTimeout(2000);
	expect(blocked).toEqual([]);
});

test("every heading can be read after scrolling to it, and nothing breaks on the way", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/");
	const headings = page.locator("main h2:visible");
	for (let i = 0; i < (await headings.count()); i += 1) {
		const heading = headings.nth(i);
		await heading.evaluate((box) => box.scrollIntoView({ block: "center", behavior: "instant" }));
		const faintest = () =>
			heading.evaluate((box) => {
				let least = 1;
				for (const part of [box, ...box.querySelectorAll("*")]) {
					const { opacity, scale, transform } = getComputedStyle(part);
					least = Math.min(least, Number(opacity));
					if (scale === "0" || transform.startsWith("matrix(0, 0, 0, 0")) least = 0;
				}
				return least;
			});
		await expect.poll(faintest, { timeout: 6000 }).toBeGreaterThan(0.95);
	}
	expect(errors).toEqual([]);
});

test("a picked word is signed and named", async ({ page }) => {
	await page.goto("/");
	await expect(page.locator("#playing")).toHaveText("Hello", { timeout: 15_000 });
	await page.getByRole("button", { name: "Thank you", exact: true }).click();
	await expect(page.locator("#playing")).toHaveText("Thank you");
	await page.getByRole("button", { name: "The next word" }).click();
	await expect(page.locator("#playing")).toHaveText("Time");
	const isDrawn = () =>
		page.locator("#signer").evaluate((canvas: HTMLCanvasElement) => {
			const pixels = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
			return pixels?.some((value) => value > 0) ?? false;
		});
	await expect.poll(isDrawn).toBe(true);
});

test("with less motion, a sign plays only when it is asked for", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	const play = page.locator("#play");
	await expect(play).toHaveText("Play", { timeout: 15_000 });
	await page.getByRole("button", { name: "Bird", exact: true }).click();
	await expect(play).toHaveText("Pause");
	await expect(play).toHaveText("Play", { timeout: 8000 });
});
