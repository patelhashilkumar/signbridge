/**
 * A flat figure who signs, moved by the points of real recordings. Like an interpreter, it wears plain dark clothes, so
 * that the hands stand out. It has no face, because the recordings have no face points.
 */
import type { Spot } from "./clips.ts";
import { handAt, palmOf, spotAt } from "./clips.ts";
import { POINTS } from "./points.ts";

const SIGN_MS = 2100;
const SLOW = 2.6;
const PAUSE_MS = 450;
/** The hands start and end at rest, so only the middle of a recording is shown. */
const [FROM, TO] = [0.14, 0.86];
/** Where a sign stands still: in the middle, with the hands up. */
const REST_MS = SIGN_MS / 2;
// Places in the list of points: see BODY in points.ts.
const [NOSE, SHOULDERS, ELBOWS, WRISTS] = [42, [43, 44], [45, 46], [47, 48]] as const;
const FINGERS = [
	[17, 18, 19, 20],
	[13, 14, 15, 16],
	[9, 10, 11, 12],
	[5, 6, 7, 8],
	[1, 2, 3, 4],
];
const THICK = [0.19, 0.22, 0.235, 0.225, 0.25];
const PALM = [0, 1, 5, 9, 13, 17];
const LINE = 0.026;
/** The grid behind the figure: how far apart the dots are, and how they grow near a hand. */
const GRID = 30;
const DOT = 1.3;
const GROWN = 6.5;
const REACH = 0.62;
const FADE = 0.93;
const NEAR_HAND = [0, 4, 8, 12, 16, 20];
const DOT_LIMIT = 2;

const COLOURS = {
	clothes: "#0b1f2a",
	hair: "#0b1f2a",
	skin: "#f2a56e",
	shade: "#d98750",
	gap: "#12a06f",
	finger: "#0b1f2a",
};
const POINT = "#ff5a36";
const LINK = "#7fa2ae";

export type Board = {
	canvas: HTMLCanvasElement;
	/** "points" shows the same moment as the model gets it. */
	shows: "figure" | "points";
	/** Where in the canvas the figure stands. Without it, the figure fills the canvas. */
	place?: HTMLElement;
	hasGrid?: boolean;
	/** A board with its own word keeps it. The others show the picked one. */
	word?: number;
};

export type Signer = {
	play(index: number): Promise<void>;
	setSlow(isSlow: boolean): void;
	toggle(): void;
};

export function openSigner(
	boards: Board[],
	onWord: (index: number) => void,
	first: number,
	onPlaying: (isPlaying: boolean) => void,
): Signer {
	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	const data = fetch("/model/replays.bin").then(async (answer) => {
		if (!answer.ok) throw new Error("no recordings");
		return new Int16Array(await answer.arrayBuffer());
	});
	let clips: Int16Array | undefined;
	let [word, passed, last, slow] = [first, isStill ? REST_MS : 0, 0, 1];
	/** How often the sign is still to be played. With less motion, nothing plays until it is asked for. */
	let left = isStill ? 0 : Number.POSITIVE_INFINITY;
	const isCameraOn = () => document.body.classList.contains("on");
	const palms = new Map<number, number[]>();
	const grids = new Map<Board, Float32Array>();
	const seen = new Set<Element>();
	/** The word of the board that is being drawn. */
	let shown = first;

	const spot = (point: number, time: number) =>
		clips ? spotAt(clips, POINTS, shown, point, time) : undefined;
	const hand = (which: number, time: number) =>
		clips ? handAt(clips, POINTS, shown, which, time) : undefined;

	function stroke(
		pen: CanvasRenderingContext2D,
		spots: Spot[],
		width: number,
		colour: string,
		isClosed = false,
	) {
		pen.beginPath();
		for (const [x, y] of spots) pen.lineTo(x, y);
		if (isClosed) pen.closePath();
		pen.lineWidth = width;
		pen.strokeStyle = pen.fillStyle = colour;
		if (isClosed) pen.fill();
		pen.stroke();
	}
	/** A shape with an even gap around it, as if cut from paper. */
	function outlined(
		pen: CanvasRenderingContext2D,
		spots: Spot[],
		width: number,
		colour: string,
		isClosed = false,
	) {
		stroke(pen, spots, width + LINE * 2, COLOURS.gap, isClosed);
		stroke(pen, spots, width, colour, isClosed);
	}

	function drawBody(pen: CanvasRenderingContext2D, time: number) {
		const [left, right] = SHOULDERS.map((point) => spot(point, time));
		const nose = spot(NOSE, time);
		if (!left || !right || !nose) return;
		const way = Math.sign(left[0] - right[0]) || 1;
		const middle: Spot = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
		const head: Spot = [nose[0], nose[1] - 0.07];
		// Hair behind the head, then the neck with the shadow of the chin.
		pen.fillStyle = COLOURS.hair;
		pen.beginPath();
		pen.ellipse(head[0], head[1] - 0.02, 0.32, 0.4, 0, 0, Math.PI * 2);
		pen.roundRect(head[0] - 0.32, head[1] - 0.02, 0.64, 0.46, [0, 0, 0.16, 0.16]);
		pen.fill();
		const neck: Spot[] = [
			[head[0], head[1] + 0.25],
			[middle[0], middle[1] + 0.06],
		];
		stroke(pen, neck, 0.21, COLOURS.shade);
		stroke(
			pen,
			[
				[middle[0] + way * 0.16, middle[1] - 0.02],
				[left[0] - way * 0.02, left[1] + 0.1],
				[left[0] - way * 0.07, 4],
				[right[0] + way * 0.07, 4],
				[right[0] + way * 0.02, right[1] + 0.1],
				[middle[0] - way * 0.16, middle[1] - 0.02],
			],
			0.22,
			COLOURS.clothes,
			true,
		);
		// An open collar.
		pen.beginPath();
		pen.moveTo(middle[0] - 0.15, middle[1] - 0.13);
		pen.lineTo(middle[0] + 0.15, middle[1] - 0.13);
		pen.lineTo(middle[0], middle[1] + 0.2);
		pen.closePath();
		pen.fillStyle = COLOURS.shade;
		pen.fill();
		pen.beginPath();
		pen.ellipse(head[0], head[1] + 0.03, 0.235, 0.315, 0, 0, Math.PI * 2);
		pen.fillStyle = COLOURS.skin;
		pen.fill();
		// A fringe, parted to one side.
		pen.beginPath();
		pen.moveTo(head[0] - 0.26, head[1] + 0.1);
		pen.quadraticCurveTo(head[0] - 0.2, head[1] - 0.14, head[0] + 0.07, head[1] - 0.22);
		pen.quadraticCurveTo(head[0] + 0.2, head[1] - 0.12, head[0] + 0.26, head[1] + 0.1);
		pen.lineTo(head[0] + 0.26, head[1] - 0.2);
		pen.quadraticCurveTo(head[0], head[1] - 0.52, head[0] - 0.26, head[1] - 0.2);
		pen.closePath();
		pen.fillStyle = COLOURS.hair;
		pen.fill();
	}

	function drawArm(pen: CanvasRenderingContext2D, which: number, time: number) {
		const [shoulder, elbow, end] = [SHOULDERS, ELBOWS, WRISTS].map((list) =>
			spot(list[which] ?? 0, time),
		);
		const spots = hand(which, time);
		const wrist = spots?.[0] ?? end;
		if (!shoulder || !elbow || !wrist) return;
		const palm = palms.get(shown)?.[which] ?? 0.3;
		const cuff: Spot = [
			wrist[0] + (elbow[0] - wrist[0]) * 0.24,
			wrist[1] + (elbow[1] - wrist[1]) * 0.24,
		];
		outlined(pen, [cuff, wrist], palm * 0.48, COLOURS.skin);
		outlined(pen, [[shoulder[0], shoulder[1] + 0.09], elbow, cuff], 0.215, COLOURS.clothes);
		if (!spots) {
			outlined(pen, [wrist, wrist], palm * 0.7, COLOURS.skin);
			return;
		}
		const pick = (list: number[]) => list.flatMap((i) => (spots[i] ? [spots[i]] : []));
		// The whole hand gets one outline, and every finger a thinner one, so that crossed fingers can be told apart.
		stroke(pen, pick(PALM), palm * 0.24 + LINE * 2, COLOURS.finger, true);
		for (const [i, finger] of FINGERS.entries())
			stroke(pen, pick(finger), palm * (THICK[i] ?? 0.2) + LINE * 2, COLOURS.finger);
		for (const [i, finger] of FINGERS.entries()) {
			const width = palm * (THICK[i] ?? 0.2);
			stroke(pen, pick(finger.slice(1)), width + LINE * 1.5, COLOURS.finger);
			stroke(pen, pick(finger), width, COLOURS.skin);
		}
		stroke(pen, pick(PALM), palm * 0.2, COLOURS.skin, true);
		stroke(pen, pick([0, 9]), palm * 0.34, COLOURS.skin);
	}

	/** The same moment as the model gets it: 54 points, and no picture. */
	function drawPoints(pen: CanvasRenderingContext2D, time: number) {
		const link = (list: number[]) => {
			const spots = list.flatMap((point) => {
				const at = spot(point, time);
				return at ? [at] : [];
			});
			if (spots.length > 1) stroke(pen, spots, 0.014, LINK);
		};
		link([WRISTS[0], ELBOWS[0], SHOULDERS[0], SHOULDERS[1], ELBOWS[1], WRISTS[1]]);
		for (const from of [0, 21]) {
			for (const finger of FINGERS) link([from, ...finger.map((i) => i + from)]);
			link([5, 9, 13, 17].map((i) => i + from));
		}
		pen.fillStyle = POINT;
		for (let point = 0; point < 54; point += 1) {
			const at = spot(point, time);
			if (!at) continue;
			pen.beginPath();
			pen.arc(at[0], at[1], point < 42 ? 0.022 : 0.034, 0, Math.PI * 2);
			pen.fill();
		}
	}

	/** Dots that swell where the hands are, and shrink again slowly, so that a movement leaves a trail. */
	function drawGrid(
		pen: CanvasRenderingContext2D,
		board: Board,
		box: { width: number; height: number; size: number; x: number; y: number },
		time: number,
	) {
		const { width, height, size, x, y } = box;
		const columns = Math.ceil(width / GRID) + 1;
		const rows = Math.ceil(height / GRID) + 1;
		let grid = grids.get(board);
		if (grid?.length !== columns * rows) {
			grid = new Float32Array(columns * rows);
			grids.set(board, grid);
		}
		const near = [0, 1].flatMap((which) =>
			NEAR_HAND.flatMap((i) => {
				const at = spot(which * 21 + i, time);
				return at ? [[x + at[0] * size, y + at[1] * size] as const] : [];
			}),
		);
		const reach = (REACH * size) ** 2;
		const quiet = new Path2D();
		const loud = new Path2D();
		for (let i = 0; i < grid.length; i += 1) {
			const [dx, dy] = [(i % columns) * GRID, Math.floor(i / columns) * GRID];
			let most = 0;
			for (const [hx, hy] of near)
				most = Math.max(most, 1 - ((hx - dx) ** 2 + (hy - dy) ** 2) / reach);
			const level = Math.max((grid[i] ?? 0) * FADE, most ** 2);
			grid[i] = level;
			const path = level > 0.04 ? loud : quiet;
			const radius = DOT + level * GROWN;
			path.moveTo(dx + radius, dy);
			path.arc(dx, dy, radius, 0, Math.PI * 2);
		}
		pen.fillStyle = "#ffffff4d";
		pen.fill(quiet);
		pen.fillStyle = "#c9f5d6a6";
		pen.fill(loud);
	}

	function paint(board: Board, time: number) {
		const { canvas, shows, place, hasGrid } = board;
		const pen = canvas.getContext("2d");
		if (!pen || !clips) return;
		shown = board.word ?? word;
		if (!palms.has(shown)) {
			const [bytes, index] = [clips, shown];
			palms.set(
				shown,
				[0, 1].map((which) => palmOf(bytes, POINTS, index, which)),
			);
		}
		const dots = canvas.width / Math.max(1, canvas.clientWidth);
		const { clientWidth: width, clientHeight: height } = canvas;
		const box = place
			? {
					left: place.offsetLeft,
					top: place.offsetTop,
					width: place.offsetWidth,
					height: place.offsetHeight,
				}
			: { left: 0, top: 0, width, height };
		const size = Math.min(box.width / 2.3, box.height / 2.55);
		const [x, y] = [box.left + box.width / 2, box.top + size * 1.04];
		pen.setTransform(dots, 0, 0, dots, 0, 0);
		pen.clearRect(0, 0, width, height);
		if (hasGrid) drawGrid(pen, board, { width, height, size, x, y }, time);
		pen.setTransform(size * dots, 0, 0, size * dots, x * dots, y * dots);
		pen.lineCap = pen.lineJoin = "round";
		if (shows === "points") {
			drawPoints(pen, time);
			return;
		}
		drawBody(pen, time);
		drawArm(pen, 0, time);
		drawArm(pen, 1, time);
	}
	const paintAll = () => {
		const time = FROM + (TO - FROM) * Math.min(1, passed / SIGN_MS);
		for (const board of boards) if (seen.has(board.canvas)) paint(board, time);
	};

	function setLeft(times: number) {
		left = times;
		onPlaying(left > 0);
	}
	function choose(index: number) {
		word = index;
		onWord(index);
		paintAll();
	}
	function frame(now: number) {
		requestAnimationFrame(frame);
		const step = Math.min(50, now - last);
		last = now;
		// While the camera works the drawing does not loop, so that the camera gets the whole computer.
		if (seen.size === 0 || left === 0 || (isCameraOn() && left > 1)) return;
		passed += step / slow;
		if (passed > SIGN_MS + PAUSE_MS) {
			setLeft(left - 1);
			passed = left > 0 ? 0 : REST_MS;
		}
		paintAll();
	}
	const fit = new ResizeObserver(() => {
		const dots = Math.min(DOT_LIMIT, devicePixelRatio);
		for (const { canvas } of boards) {
			canvas.width = Math.round(canvas.clientWidth * dots);
			canvas.height = Math.round(canvas.clientHeight * dots);
		}
		paintAll();
	});
	const watch = new IntersectionObserver((entries) => {
		for (const { target, isIntersecting } of entries)
			if (isIntersecting) seen.add(target);
			else seen.delete(target);
		paintAll();
	});
	for (const { canvas } of boards) watch.observe(canvas);
	data.catch(() => onWord(-1));
	void data.then((bytes) => {
		clips = bytes;
		choose(word);
		for (const { canvas } of boards) fit.observe(canvas);
		onPlaying(left > 0);
		requestAnimationFrame(frame);
	});
	return {
		async play(index: number) {
			await data;
			passed = 0;
			// A picked word is always shown once, also when the drawing is paused or the camera is on.
			if (left === 0 || isCameraOn()) setLeft(1);
			choose(index);
		},
		toggle() {
			if (left > 0) setLeft(0);
			else setLeft(isCameraOn() ? 1 : Number.POSITIVE_INFINITY);
		},
		setSlow(isSlow: boolean) {
			slow = isSlow ? SLOW : 1;
		},
	};
}
