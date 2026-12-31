/** Turns the flat points of a recorded hand into round bones that can be drawn in 3D. No drawing here. */
export const FRAMES = 24;
export const UNSEEN = -32_768;
const SCALE = 1000;
/** Both hands together: 24 bones each, of which the last is the forearm. Each bone is two ends of x, y, z and size. */
export const BONES = 24;
/** Start, end, length and the sizes of both ends. Lengths and sizes are shares of the palm (wrist to middle knuckle). */
const HAND: Array<[number, number, number, number, number]> = [
	[0, 1, 0.42, 0.2, 0.17],
	[1, 2, 0.38, 0.17, 0.14],
	[2, 3, 0.32, 0.135, 0.12],
	[3, 4, 0.28, 0.12, 0.1],
	[0, 5, 0.95, 0.19, 0.16],
	[5, 6, 0.45, 0.14, 0.12],
	[6, 7, 0.28, 0.12, 0.108],
	[7, 8, 0.22, 0.108, 0.09],
	[0, 9, 1, 0.2, 0.17],
	[9, 10, 0.5, 0.145, 0.122],
	[10, 11, 0.32, 0.122, 0.11],
	[11, 12, 0.23, 0.11, 0.092],
	[0, 13, 0.93, 0.19, 0.155],
	[13, 14, 0.46, 0.138, 0.117],
	[14, 15, 0.3, 0.117, 0.105],
	[15, 16, 0.23, 0.105, 0.088],
	[0, 17, 0.86, 0.18, 0.14],
	[17, 18, 0.36, 0.122, 0.102],
	[18, 19, 0.22, 0.102, 0.092],
	[19, 20, 0.2, 0.092, 0.078],
	[5, 9, 0, 0.155, 0.16],
	[9, 13, 0, 0.16, 0.15],
	[13, 17, 0, 0.15, 0.135],
];
const [KNUCKLE, WRISTS, ELBOWS] = [9, [47, 48], [45, 46]];
/** A finger that looks short points towards the viewer or away. Only part of that depth is used: the points shake. */
const DEPTH = 0.6;
type Spot = [x: number, y: number];

/** Where a point is at a time from 0 to 1, or nothing when the recording did not see it. */
export function spotAt(
	clips: Int16Array,
	points: number,
	word: number,
	point: number,
	time: number,
): Spot | undefined {
	const at = Math.max(0, Math.min(1, time)) * (FRAMES - 1);
	const before = Math.min(FRAMES - 2, Math.floor(at));
	const index = ((word * FRAMES + before) * points + point) * 2;
	const next = index + points * 2;
	const [ax, ay] = [clips[index] ?? UNSEEN, clips[index + 1] ?? UNSEEN];
	const [bx, by] = [clips[next] ?? UNSEEN, clips[next + 1] ?? UNSEEN];
	const part = at - before;
	if (ax === UNSEEN) return bx === UNSEEN ? undefined : [bx / SCALE, by / SCALE];
	if (bx === UNSEEN) return [ax / SCALE, ay / SCALE];
	return [(ax + (bx - ax) * part) / SCALE, (ay + (by - ay) * part) / SCALE];
}

/** The size of a palm: the longest that it looks in the whole recording, when it is flat to the camera. */
export function palmOf(clips: Int16Array, points: number, word: number, hand: number): number {
	let most = 0;
	for (let frame = 0; frame < FRAMES; frame += 1) {
		const time = frame / (FRAMES - 1);
		const [wrist, knuckle] = [hand * 21, hand * 21 + KNUCKLE].map((point) =>
			spotAt(clips, points, word, point, time),
		);
		if (wrist && knuckle)
			most = Math.max(most, Math.hypot(wrist[0] - knuckle[0], wrist[1] - knuckle[1]));
	}
	return Math.min(0.62, Math.max(0.3, most));
}

/**
 * The bones of one hand, written into `out` (8 numbers for each bone). Returns false when the hand is not seen.
 * y points down, as in the recordings, and z points towards the viewer.
 */
export function boneHand(
	find: (point: number) => Spot | undefined,
	hand: number,
	palm: number,
	out: Float32Array,
): boolean {
	const flat = Array.from({ length: 21 }, (_, point) => find(hand * 21 + point));
	const wrist = flat[0];
	if (!wrist || flat.some((one) => !one)) return false;
	const deep = Array.from({ length: 21 }, () => 0);
	const near = hand ? 0.1 : -0.1; // hands that cross do not melt into one
	for (const [i, [from, to, long, thick, thin]] of HAND.entries()) {
		const [a, b] = [flat[from] ?? wrist, flat[to] ?? wrist];
		if (long > 0) {
			const missing = (long * palm) ** 2 - (a[0] - b[0]) ** 2 - (a[1] - b[1]) ** 2;
			deep[to] = (deep[from] ?? 0) + (from === 0 ? 0 : DEPTH * Math.sqrt(Math.max(0, missing)));
		}
		out.set(
			[
				a[0],
				a[1],
				(deep[from] ?? 0) + near,
				thick * palm,
				b[0],
				b[1],
				(deep[to] ?? 0) + near,
				thin * palm,
			],
			i * 8,
		);
	}
	const elbow = find(ELBOWS[hand] ?? 0) ?? find(WRISTS[hand] ?? 0) ?? wrist;
	out.set(
		[wrist[0], wrist[1], near, palm * 0.2, elbow[0], elbow[1], near - 0.25, palm * 0.3],
		(BONES - 1) * 8,
	);
	return true;
}
