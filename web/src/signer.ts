/** A flat drawing of a person who signs, moved by the points of real recordings. */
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
const LINE = 0.021;
const COLOURS = {
	ink: "#0e1a4a",
	skin: "#c98a62",
	shirt: "#2f5bff",
	sleeve: "#4a72ff",
	hair: "#0e1a4a",
	point: "#2f5bff",
	link: "#9db4ff",
};

export type Signer = {
	play(index: number): Promise<void>;
	setSlow(isSlow: boolean): void;
	toggle(): void;
};

export function openSigner(
	canvas: HTMLCanvasElement,
	dotted: HTMLCanvasElement,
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
	let palms = [0.3, 0.3];
	const seen = new Set<Element>();

	const spot = (point: number, time: number) =>
		clips ? spotAt(clips, POINTS, word, point, time) : undefined;
	const hand = (which: number, time: number) =>
		clips ? handAt(clips, POINTS, word, which, time) : undefined;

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
	/** A shape with an even ink line around it. */
	function outlined(
		pen: CanvasRenderingContext2D,
		spots: Spot[],
		width: number,
		colour: string,
		isClosed = false,
	) {
		stroke(pen, spots, width + LINE * 2, COLOURS.ink, isClosed);
		stroke(pen, spots, width, colour, isClosed);
	}

	function drawBody(pen: CanvasRenderingContext2D, time: number) {
		const [left, right] = SHOULDERS.map((point) => spot(point, time));
		const nose = spot(NOSE, time);
		if (!left || !right || !nose) return;
		const way = Math.sign(left[0] - right[0]) || 1;
		const middle: Spot = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
		const head: Spot = [nose[0], nose[1] - 0.1];
		// Hair behind the head, then neck, shirt and head.
		pen.fillStyle = COLOURS.hair;
		pen.beginPath();
		pen.ellipse(head[0], head[1] - 0.06, 0.345, 0.43, 0, 0, Math.PI * 2);
		pen.fill();
		outlined(
			pen,
			[
				[head[0], head[1] + 0.2],
				[middle[0], middle[1] + 0.02],
			],
			0.24,
			COLOURS.skin,
		);
		outlined(
			pen,
			[
				[middle[0] + way * 0.1, middle[1] - 0.06],
				[left[0] - way * 0.04, left[1] + 0.09],
				[left[0] - way * 0.1, 3],
				[right[0] + way * 0.1, 3],
				[right[0] + way * 0.04, right[1] + 0.09],
				[middle[0] - way * 0.1, middle[1] - 0.06],
			],
			0.2,
			COLOURS.shirt,
			true,
		);
		pen.beginPath();
		pen.ellipse(middle[0], middle[1] - 0.14, 0.15, 0.13, 0, 0, Math.PI);
		pen.fillStyle = COLOURS.skin;
		pen.fill();
		pen.lineWidth = LINE;
		pen.strokeStyle = COLOURS.ink;
		pen.stroke();
		pen.beginPath();
		pen.ellipse(head[0], head[1] + 0.03, 0.27, 0.36, 0, 0, Math.PI * 2);
		pen.fillStyle = COLOURS.skin;
		pen.fill();
		pen.stroke();
		// A calm face. The recordings have no face points, so it never changes.
		for (const side of [-1, 1]) {
			pen.beginPath();
			pen.ellipse(head[0] + side * 0.1, head[1] + 0.05, 0.019, 0.026, 0, 0, Math.PI * 2);
			pen.fillStyle = COLOURS.ink;
			pen.fill();
		}
		pen.beginPath();
		pen.arc(head[0], head[1] + 0.17, 0.075, Math.PI * 0.2, Math.PI * 0.8);
		pen.stroke();
		// A parting, so that the hair frames the face.
		pen.beginPath();
		pen.moveTo(head[0] - 0.285, head[1] - 0.02);
		pen.quadraticCurveTo(head[0] - 0.16, head[1] - 0.16, head[0] + 0.05, head[1] - 0.24);
		pen.quadraticCurveTo(head[0] + 0.2, head[1] - 0.17, head[0] + 0.285, head[1] - 0.02);
		pen.quadraticCurveTo(head[0] + 0.33, head[1] - 0.46, head[0], head[1] - 0.48);
		pen.quadraticCurveTo(head[0] - 0.33, head[1] - 0.46, head[0] - 0.285, head[1] - 0.02);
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
		const palm = palms[which] ?? 0.3;
		const cuff: Spot = [
			wrist[0] + (elbow[0] - wrist[0]) * 0.24,
			wrist[1] + (elbow[1] - wrist[1]) * 0.24,
		];
		outlined(pen, [cuff, wrist], palm * 0.48, COLOURS.skin);
		outlined(pen, [[shoulder[0], shoulder[1] + 0.09], elbow, cuff], 0.215, COLOURS.sleeve);
		if (!spots) {
			outlined(pen, [wrist, wrist], palm * 0.7, COLOURS.skin);
			return;
		}
		const pick = (list: number[]) => list.flatMap((i) => (spots[i] ? [spots[i]] : []));
		// The whole hand gets one outline, and every finger a thinner one, so that crossed fingers can be told apart.
		stroke(pen, pick(PALM), palm * 0.24 + LINE * 2, COLOURS.ink, true);
		for (const [i, finger] of FINGERS.entries())
			stroke(pen, pick(finger), palm * (THICK[i] ?? 0.2) + LINE * 2, COLOURS.ink);
		for (const [i, finger] of FINGERS.entries()) {
			const width = palm * (THICK[i] ?? 0.2);
			stroke(pen, pick(finger.slice(1)), width + LINE * 1.5, COLOURS.ink);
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
			if (spots.length > 1) stroke(pen, spots, 0.016, COLOURS.link);
		};
		link([WRISTS[0], ELBOWS[0], SHOULDERS[0], SHOULDERS[1], ELBOWS[1], WRISTS[1]]);
		for (const from of [0, 21]) {
			for (const finger of FINGERS) link([from, ...finger.map((i) => i + from)]);
			link([5, 9, 13, 17].map((i) => i + from));
		}
		pen.fillStyle = COLOURS.point;
		for (let point = 0; point < 54; point += 1) {
			const at = spot(point, time);
			if (!at) continue;
			pen.beginPath();
			pen.arc(at[0], at[1], point < 42 ? 0.022 : 0.034, 0, Math.PI * 2);
			pen.fill();
		}
	}

	function paint(board: HTMLCanvasElement, time: number) {
		const pen = board.getContext("2d");
		if (!pen || !clips) return;
		const { width, height } = board;
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.clearRect(0, 0, width, height);
		const size = Math.min(width / 2.5, height / 2.75);
		pen.setTransform(size, 0, 0, size, width / 2, height * 0.49);
		pen.lineCap = pen.lineJoin = "round";
		if (board === dotted) {
			drawPoints(pen, time);
			return;
		}
		drawBody(pen, time);
		drawArm(pen, 0, time);
		drawArm(pen, 1, time);
	}
	const paintAll = () => {
		const time = FROM + (TO - FROM) * Math.min(1, passed / SIGN_MS);
		for (const board of [canvas, dotted]) if (seen.has(board)) paint(board, time);
	};

	function setLeft(times: number) {
		left = times;
		onPlaying(left > 0);
	}
	function choose(index: number) {
		word = index;
		if (clips) {
			const bytes = clips;
			palms = [0, 1].map((which) => palmOf(bytes, POINTS, word, which));
		}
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
		const dots = Math.min(2, devicePixelRatio);
		for (const board of [canvas, dotted]) {
			board.width = Math.round(board.clientWidth * dots);
			board.height = Math.round(board.clientHeight * dots);
		}
		paintAll();
	});
	const watch = new IntersectionObserver((entries) => {
		for (const { target, isIntersecting } of entries)
			if (isIntersecting) seen.add(target);
			else seen.delete(target);
		paintAll();
	});
	for (const board of [canvas, dotted]) watch.observe(board);
	data.catch(() => onWord(-1));
	void data.then((bytes) => {
		clips = bytes;
		choose(word);
		for (const board of [canvas, dotted]) fit.observe(board);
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
