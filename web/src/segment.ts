/** Finds where one sign starts and ends, from which frames have a hand and how much it moves. */
import type { Frame } from "./points.ts";
import { hasHand } from "./points.ts";

const START_FRAMES = 3;
const NO_HAND_MS = 350;
const STILL_MS = 700;
const LONGEST_MS = 4000;
const SHORTEST_MS = 400;
const STILL_STEP = 0.006; // of the picture's width, between two frames
const WRISTS = [0, 21];

export class Segmenter {
	private frames: Array<{ frame: Frame; time: number }> = [];
	private lastHand = 0;
	private lastMove = 0;
	private hasMoved = false;
	/** After a sign that ended with the hands held still, wait for them to move again. */
	private isWaiting = false;

	get isSigning(): boolean {
		return this.frames.length >= START_FRAMES;
	}

	private moved(frame: Frame): boolean {
		const before = this.frames.at(-1)?.frame;
		return WRISTS.some((wrist) => {
			if (!frame.seen[wrist] || !before?.seen[wrist])
				return Boolean(frame.seen[wrist]) !== Boolean(before?.seen[wrist]);
			const dx = (frame.xy[wrist * 2] ?? 0) - (before.xy[wrist * 2] ?? 0);
			const dy = (frame.xy[wrist * 2 + 1] ?? 0) - (before.xy[wrist * 2 + 1] ?? 0);
			return Math.hypot(dx, dy) > STILL_STEP;
		});
	}

	/** The frames of a finished sign, or null. `time` is in milliseconds. */
	push(frame: Frame, time: number): Frame[] | null {
		if (hasHand(frame)) {
			this.lastHand = time;
			const isMoving = this.moved(frame);
			if (this.isWaiting) {
				if (!isMoving) {
					this.frames = [{ frame, time }];
					return null;
				}
				this.isWaiting = false;
			}
			if (this.frames.length === 0 || isMoving) {
				this.lastMove = time;
				this.hasMoved ||= this.frames.length > 0;
			}
			this.frames.push({ frame, time });
		} else {
			this.isWaiting = false;
			if (this.frames.length === 0) return null;
			this.frames.push({ frame, time });
		}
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
		this.isWaiting = !isGone;
		return isLongEnough && sign.length >= 5 ? sign.map(({ frame: one }) => one) : null;
	}
}
