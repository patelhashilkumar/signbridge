import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { FRAMES, normalise } from "../src/normalise.ts";
import type { Frame } from "../src/points.ts";
import { handSlots, POINTS } from "../src/points.ts";

type Pair = { aspect: number; xy: number[][][]; seen: number[][]; clean: number[][][] };
const pairs = JSON.parse(readFileSync("web/test/pairs.json", "utf8")) as Pair[];

it("gives the same numbers as Python on 20 real videos", () => {
	expect(pairs).toHaveLength(20);
	for (const { aspect, xy, seen, clean } of pairs) {
		const frames: Frame[] = xy.map((points, i) => ({
			xy: Float64Array.from(points.flat()),
			seen: Uint8Array.from(seen[i] ?? []),
		}));
		const mine = normalise(frames, aspect);
		expect(mine).toHaveLength(FRAMES * POINTS * 3);
		const theirs = clean.flat(2);
		const worst = theirs.reduce(
			(most, value, i) => Math.max(most, Math.abs(value - (mine?.[i] ?? Number.NaN))),
			0,
		);
		expect(worst).toBeLessThan(0.0001);
	}
});

it("gives null when there is nothing to use", () => {
	const empty = { xy: new Float64Array(POINTS * 2), seen: new Uint8Array(POINTS) };
	expect(normalise([], 1)).toBeNull();
	expect(normalise([empty], 1)).toBeNull();
});

it("puts hands in the same slots as Python", () => {
	const [left, right] = [
		{ x: 0.8, y: 0.5 },
		{ x: 0.2, y: 0.5 },
	];
	expect(handSlots([{ x: 0.9, y: 0.5 }], left, right, ["Left"])).toEqual([0]);
	expect(
		handSlots(
			[
				{ x: 0.1, y: 0.5 },
				{ x: 0.9, y: 0.5 },
			],
			left,
			right,
			["Left", "Left"],
		),
	).toEqual([1, 0]);
	expect(
		handSlots(
			[
				{ x: 0, y: 0 },
				{ x: 1, y: 1 },
			],
			undefined,
			undefined,
			["Left", "Left"],
		),
	).toEqual([0, null]);
});
