import { expect, it } from "vite-plus/test";
import { BODY, HANDS, POINTS, toFrame } from "../src/points.ts";

it("never passes on a face, because the model has never seen one", () => {
	// The body finder also gives points on the face. Only the ones in BODY may be used.
	const marks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
	const found = { hands: [], labels: [], body: marks.slice(0, 33), face: marks };
	const { seen } = toFrame(found);
	expect(seen.subarray(HANDS, HANDS + BODY.length).every(Boolean)).toBe(true);
	expect(seen.subarray(HANDS + BODY.length, POINTS).some(Boolean)).toBe(false);
});
