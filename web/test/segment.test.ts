import { expect, it } from "vite-plus/test";
import type { Frame } from "../src/points.ts";
import { POINTS } from "../src/points.ts";
import { Segmenter } from "../src/segment.ts";

const STEP = 40; // 25 frames a second

function frame(x: number | null): Frame {
	const one = { xy: new Float64Array(POINTS * 2), seen: new Uint8Array(POINTS) };
	if (x !== null) {
		one.xy[0] = x;
		one.seen[0] = 1;
	}
	return one;
}

function play(places: Array<number | null>) {
	const segmenter = new Segmenter();
	return places.flatMap((place, i) => {
		const sign = segmenter.push(frame(place), i * STEP);
		return sign ? [sign.length] : [];
	});
}
const moving = (count: number) => Array.from({ length: count }, (_, i) => 0.3 + 0.02 * (i % 10));
const none = (count: number) => Array.from({ length: count }, () => null);
const still = (count: number) => Array.from({ length: count }, () => 0.5);

it("finds one sign between two moments without hands", () => {
	expect(play([...none(10), ...moving(30), ...none(20)])).toEqual([30]);
});

it("finds two signs, and lets a hand vanish for a moment", () => {
	expect(
		play([...moving(15), ...none(4), ...moving(15), ...none(12), ...moving(20), ...none(12)]),
	).toEqual([34, 20]);
});

it("ends a sign when the hands are held still, and waits until they move", () => {
	expect(play([...moving(25), ...still(100)])).toHaveLength(1);
	expect(play([...moving(25), ...still(60), ...moving(25), ...none(12)])).toHaveLength(2);
});

it("ignores hands that never move, and very short movements", () => {
	expect(play(still(120))).toEqual([]);
	expect(play([...none(5), ...moving(6), ...none(20)])).toEqual([]);
});

it("cuts endless movement into pieces of four seconds", () => {
	expect(play(moving(250))).toHaveLength(2);
});

it("leaves out hands that rest between two signs, however long", () => {
	const lengths = play([...moving(25), ...still(120), ...moving(25), ...none(12)]);
	expect(lengths).toHaveLength(2);
	for (const length of lengths) expect(length).toBeLessThan(35);
});
