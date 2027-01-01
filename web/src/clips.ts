/** Reads the recorded signs (public/model/replays.bin, made by scripts/make_replays.py). No drawing here. */
export const FRAMES = 24;
export const UNSEEN = -32_768;
const SCALE = 1000;
const HAND_POINTS = 21;
const KNUCKLE = 9;
export type Spot = [x: number, y: number];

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

/** The 21 points of one hand, or nothing when any of them is missing. 0 is the left hand, 1 the right. */
export function handAt(
	clips: Int16Array,
	points: number,
	word: number,
	hand: number,
	time: number,
): Spot[] | undefined {
	const spots = Array.from({ length: HAND_POINTS }, (_, i) =>
		spotAt(clips, points, word, hand * HAND_POINTS + i, time),
	);
	return spots.every((spot) => spot !== undefined) ? spots : undefined;
}

/** The size of a palm: the longest that it looks in the whole recording, when it is flat to the camera. */
export function palmOf(clips: Int16Array, points: number, word: number, hand: number): number {
	let most = 0;
	for (let frame = 0; frame < FRAMES; frame += 1) {
		const spots = handAt(clips, points, word, hand, frame / (FRAMES - 1));
		const [wrist, knuckle] = [spots?.[0], spots?.[KNUCKLE]];
		if (wrist && knuckle)
			most = Math.max(most, Math.hypot(wrist[0] - knuckle[0], wrist[1] - knuckle[1]));
	}
	return Math.min(0.5, Math.max(0.26, most));
}
