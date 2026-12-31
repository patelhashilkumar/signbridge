/** The same cleaning step as train/normalise.py. web/test/normalise.test.ts compares the two. */
import type { Frame } from "./points.ts";
import { hasHand, LEFT_SHOULDER, POINTS, RIGHT_SHOULDER } from "./points.ts";

export const FRAMES = 48;

/** 48 x 74 x (x, y, seen), in shoulder widths from the middle of the shoulders. Null without a hand or shoulders. */
export function normalise(all: Frame[], aspect: number): Float32Array | null {
	const first = all.findIndex(hasHand);
	if (first < 0) return null;
	const frames = all.slice(first, all.findLastIndex(hasHand) + 1);
	const at = (frame: Frame, point: number, axis: 0 | 1) =>
		(frame.xy[point * 2 + axis] ?? 0) * (axis === 0 ? aspect : 1);

	let [centreX, centreY, width, count] = [0, 0, 0, 0];
	for (const frame of frames) {
		if (!frame.seen[LEFT_SHOULDER] || !frame.seen[RIGHT_SHOULDER]) continue;
		const [lx, ly] = [at(frame, LEFT_SHOULDER, 0), at(frame, LEFT_SHOULDER, 1)];
		const [rx, ry] = [at(frame, RIGHT_SHOULDER, 0), at(frame, RIGHT_SHOULDER, 1)];
		centreX += (lx + rx) / 2;
		centreY += (ly + ry) / 2;
		width += Math.hypot(lx - rx, ly - ry);
		count += 1;
	}
	if (count === 0 || width / count < 1e-6) return null;
	const middle = [centreX / count, centreY / count] as const;
	width /= count;

	const out = new Float32Array(FRAMES * POINTS * 3);
	const last = frames.length - 1;
	for (let i = 0; i < FRAMES; i += 1) {
		const time = (i * last) / (FRAMES - 1);
		const before = Math.min(Math.floor(time), last);
		const a = frames[before] as Frame;
		const b = frames[Math.min(before + 1, last)] as Frame;
		const part = time - before;
		for (let point = 0; point < POINTS; point += 1) {
			const [inA, inB] = [a.seen[point], b.seen[point]];
			let share: number;
			if (inA && inB) share = part;
			else if (inA && part < 0.5) share = 0;
			else if (inB && part >= 0.5) share = 1;
			else continue;
			const to = (i * POINTS + point) * 3;
			for (const axis of [0, 1] as const) {
				const value = at(a, point, axis) * (1 - share) + at(b, point, axis) * share;
				out[to + axis] = (value - middle[axis]) / width;
			}
			out[to + 2] = 1;
		}
	}
	return out;
}
