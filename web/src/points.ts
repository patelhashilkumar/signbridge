/** Which MediaPipe points are used. The same lists, in the same order, as train/points.py. */
export const BODY = [0, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24, 7];
export const FACE = [
	61, 291, 0, 17, 13, 14, 78, 308, 70, 105, 107, 336, 334, 300, 33, 133, 362, 263, 1, 152,
];
export const HANDS = 42;
export const POINTS = HANDS + BODY.length + FACE.length;
export const LEFT_SHOULDER = HANDS + 1;
export const RIGHT_SHOULDER = HANDS + 2;
const LEFT_WRIST = 15;
const RIGHT_WRIST = 16;

export type Mark = { x: number; y: number };
export type Found = {
	hands: Mark[][];
	labels: string[];
	body: Mark[] | undefined;
};
/** x, y for each point, and whether it was seen. */
export type Frame = { xy: Float64Array; seen: Uint8Array };

const far = (a: Mark, b: Mark) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** Which slot (0 left, 1 right) each found hand belongs to, or null to drop it. Same rule as Python. */
export function handSlots(
	wrists: Mark[],
	left: Mark | undefined,
	right: Mark | undefined,
	labels: string[],
): Array<number | null> {
	if (!left || !right) {
		const guess = labels.map((label) => (label === "Left" ? 0 : 1));
		return guess.map((slot, i) => (guess.indexOf(slot) === i ? slot : null));
	}
	const [first, second] = wrists;
	if (first && !second) return [far(first, left) <= far(first, right) ? 0 : 1];
	if (first && second) {
		const straight = far(first, left) + far(second, right);
		const crossed = far(first, right) + far(second, left);
		return straight <= crossed ? [0, 1] : [1, 0];
	}
	return [];
}

/**
 * The places for face points stay empty. The training videos are filmed from too far away for the face finder, so the
 * model has never seen a face, and gets most signs wrong when it is given one (results/face-points.json).
 */
export function toFrame({ hands, labels, body }: Found): Frame {
	const frame: Frame = { xy: new Float64Array(POINTS * 2), seen: new Uint8Array(POINTS) };
	const put = (at: number, marks: Mark[], keep: number[]) => {
		for (const [n, k] of keep.entries()) {
			const mark = marks[k];
			if (!mark) continue;
			frame.xy[(at + n) * 2] = mark.x;
			frame.xy[(at + n) * 2 + 1] = mark.y;
			frame.seen[at + n] = 1;
		}
	};
	const all = Array.from({ length: 21 }, (_, i) => i);
	const wrists = hands.flatMap((hand) => hand.slice(0, 1));
	for (const [i, slot] of handSlots(
		wrists,
		body?.[LEFT_WRIST],
		body?.[RIGHT_WRIST],
		labels,
	).entries()) {
		const hand = hands[i];
		if (slot !== null && hand) put(slot * 21, hand, all);
	}
	if (body) put(HANDS, body, BODY);
	return frame;
}

export const hasHand = (frame: Frame) => frame.seen.subarray(0, HANDS).includes(1);
