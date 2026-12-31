import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { BONES, boneHand, FRAMES, palmOf, spotAt, UNSEEN } from "../src/hands.ts";
import { POINTS } from "../src/points.ts";

const bytes = readFileSync("public/model/replays.bin");
const clips = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
const { words } = JSON.parse(readFileSync("public/model/info.json", "utf8")) as { words: string[] };

test("a point between two pictures lies between them, and an unseen one is not made up", () => {
	const two = new Int16Array(FRAMES * 2).fill(UNSEEN);
	two.set([0, 0, 1000, 2000], 0);
	expect(spotAt(two, 1, 0, 0, 0.5 / (FRAMES - 1))).toEqual([0.5, 1]);
	expect(spotAt(two, 1, 0, 0, 1)).toBeUndefined();
});

test("every word shows at least one whole hand in the part that is replayed", () => {
	for (const [word, name] of words.entries()) {
		const out = new Float32Array(BONES * 8);
		const seen = [0.3, 0.4, 0.5, 0.6, 0.7].some((time) =>
			[0, 1].some((hand) =>
				boneHand(
					(point) => spotAt(clips, POINTS, word, point, time),
					hand,
					palmOf(clips, POINTS, word, hand),
					out,
				),
			),
		);
		expect(seen, name).toBe(true);
		expect(out.every(Number.isFinite), name).toBe(true);
	}
});

test("bones have a size, and none is thicker than half a palm", () => {
	const out = new Float32Array(BONES * 8);
	const palm = palmOf(clips, POINTS, 0, 0);
	const find = (point: number) => [point * 0.01, point * 0.02] as [number, number];
	expect(boneHand(find, 0, palm, out)).toBe(true);
	for (let i = 3; i < out.length; i += 4) {
		expect(out[i]).toBeGreaterThan(0);
		expect(out[i]).toBeLessThan(palm / 2);
	}
});
