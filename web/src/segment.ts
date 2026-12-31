/** Finds where one sign starts and ends, from which frames have a hand and how much it moves. */
import type { Frame } from "./points.ts";
import { hasHand } from "./points.ts";

const START_FRAMES = 3;
const NO_HAND_MS = 350;
const STILL_MS = 700;
const KEEP_BEFORE = 3; // still frames kept from before the hands move
const LONGEST_MS = 4000;
const SHORTEST_MS = 400;
const STILL_STEP = 0.006; // of the picture's width, between two frames
const WRISTS = [0, 21];

export class Segmenter {
	private frames: Array<{ frame: Frame; time: number }> = [];
	private last: Frame | undefined;
	private lastHand = 0;
	private lastMove = 0;
	private hasMoved = false;

	get isSigning(): boolean {
		return this.hasMoved && this.frames.length >= START_FRAMES;
	}

	private moved(frame: Frame): boolean {
		const before = this.last;
		if (!before) return false;
		return WRISTS.some((wrist) => {
			if (!frame.seen[wrist] || !before.seen[wrist])
				return Boolean(frame.seen[wrist]) !== Boolean(before.seen[wrist]);
			const dx = (frame.xy[wrist * 2] ?? 0) - (before.xy[wrist * 2] ?? 0);
			const dy = (frame.xy[wrist * 2 + 1] ?? 0) - (before.xy[wrist * 2 + 1] ?? 0);
			return Math.hypot(dx, dy) > STILL_STEP;
		});
	}

	/** The frames of a finished sign, or null. `time` is in milliseconds. */
	push(frame: Frame, time: number): Frame[] | null {
		const isMoving = hasHand(frame) && this.moved(frame);
		this.last = frame;
		if (hasHand(frame)) this.lastHand = time;
		else if (this.frames.length === 0) return null;
		if (isMoving) {
			this.lastMove = time;
			this.hasMoved = true;
		}
		this.frames.push({ frame, time });
		// Hands that rest before a sign, or after the last one, are not part of it.
		if (!this.hasMoved) this.frames = this.frames.slice(-KEEP_BEFORE);

		const start = this.frames[0]?.time ?? time;
		const isGone = time - this.lastHand >= NO_HAND_MS;
		const isStill = this.hasMoved && time - this.lastMove >= STILL_MS;
		if (!isGone && !isStill && time - start < LONGEST_MS) return null;

		const sign = this.frames.filter(
			({ time: at }) => at <= Math.min(this.lastHand, isStill ? this.lastMove : time),
		);
		const isLongEnough = (sign.at(-1)?.time ?? 0) - start >= SHORTEST_MS && this.hasMoved;
		this.frames = [];
		this.hasMoved = false;
		return isLongEnough && sign.length >= 5 ? sign.map(({ frame: one }) => one) : null;
	}
}
