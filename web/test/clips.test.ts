import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { FRAMES, handAt, palmOf, spotAt, UNSEEN } from "../src/clips.ts";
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

test("there is a recording for every word, with a whole hand in the part that is shown", () => {
	expect(clips.length).toBe(words.length * FRAMES * POINTS * 2);
	for (const [word, name] of words.entries()) {
		const isSeen = [0.3, 0.4, 0.5, 0.6, 0.7].some((time) =>
			[0, 1].some((hand) => handAt(clips, POINTS, word, hand, time) !== undefined),
		);
		expect(isSeen, name).toBe(true);
	}
});

test("a palm has a likely size in every recording", () => {
	for (const word of words.keys())
		for (const hand of [0, 1]) {
			const palm = palmOf(clips, POINTS, word, hand);
			expect(palm).toBeGreaterThanOrEqual(0.26);
			expect(palm).toBeLessThanOrEqual(0.5);
		}
});
