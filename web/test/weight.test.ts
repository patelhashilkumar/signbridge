import { expect, test } from "vitest";

test("a letter is boldest under the pointer and thin far away", async () => {
	Object.assign(globalThis, { matchMedia: () => ({ matches: true }) });
	const { weightAt } = await import("../src/motion.ts");
	expect(weightAt(0)).toBe(900);
	expect(weightAt(500)).toBe(200);
	const line = [0, 40, 80, 120, 160, 200, 240].map((far) => weightAt(far));
	expect(line).toEqual(line.toSorted((a, b) => b - a));
});
