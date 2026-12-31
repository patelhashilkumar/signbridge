/** Draws a person signing, from the points of real recordings (public/model/replays.bin, see scripts/make_replays.py). */
import { POINTS } from "./points.ts";

const FRAMES = 24;
const UNSEEN = -32_768;
const SCALE = 1000;
const SIGN_MS = 2100;
const PAUSE_MS = 650;
const TRAIL = 8;
const FIRST = ["Hello", "Thank you", "Happy", "House", "Teacher", "Bird"];
const STILL_AT = 0.5;
const COLOURS = {
	shirt: "#ff6a4d",
	sleeve: "#ff8468",
	skin: "#8a4b2f",
	face: "#2a120a",
	hand: "#ffd23f",
	joint: "#fff6d6",
};
const FINGERS = [
	[0, 1, 2, 3, 4],
	[0, 5, 6, 7, 8],
	[5, 9, 10, 11, 12],
	[9, 13, 14, 15, 16],
	[13, 17, 18, 19, 20],
	[0, 17],
];
const TIPS = [8, 29];
// Places in the list of points: see BODY in points.ts.
const [NOSE, LEFT, RIGHT, LEFT_ELBOW, RIGHT_ELBOW, LEFT_WRIST, RIGHT_WRIST] = [
	42, 43, 44, 45, 46, 47, 48,
];
type Spot = [x: number, y: number];

export function openSigner(
	canvas: HTMLCanvasElement,
	words: string[],
	onWord: (index: number) => void,
) {
	const pen = canvas.getContext("2d");
	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	const data = fetch("/model/replays.bin").then(
		async (answer) => new Int16Array(await answer.arrayBuffer()),
	);
	let clips: Int16Array | undefined;
	let word = 0;
	let isChosen = false;
	let start = 0;
	let round = 0;

	/** Where a point is at a time from 0 to 1, or nothing when the recording did not see it. */
	const spot = (point: number, time: number): Spot | undefined => {
		if (!clips) return undefined;
		const at = Math.max(0, Math.min(1, time)) * (FRAMES - 1);
		const before = Math.min(FRAMES - 2, Math.floor(at));
		const index = ((word * FRAMES + before) * POINTS + point) * 2;
		const [ax, ay] = [clips[index] ?? UNSEEN, clips[index + 1] ?? UNSEEN];
		const next = index + POINTS * 2;
		const [bx, by] = [clips[next] ?? UNSEEN, clips[next + 1] ?? UNSEEN];
		const part = at - before;
		if (ax === UNSEEN) return bx === UNSEEN ? undefined : [bx / SCALE, by / SCALE];
		if (bx === UNSEEN) return [ax / SCALE, ay / SCALE];
		return [(ax + (bx - ax) * part) / SCALE, (ay + (by - ay) * part) / SCALE];
	};

	function line(points: number[], time: number, width: number, colour: string) {
		if (!pen) return;
		const spots = points.map((point) => spot(point, time)).filter((one) => one !== undefined);
		if (spots.length < 2) return;
		pen.beginPath();
		for (const [x, y] of spots) pen.lineTo(x, y);
		pen.lineWidth = width;
		pen.strokeStyle = colour;
		pen.stroke();
	}

	function dot([x, y]: Spot, size: number, colour: string) {
		if (!pen) return;
		pen.beginPath();
		pen.arc(x, y, size, 0, Math.PI * 2);
		pen.fillStyle = colour;
		pen.fill();
	}

	function drawBody(time: number) {
		const [left, right, nose] = [spot(LEFT, time), spot(RIGHT, time), spot(NOSE, time)];
		if (!pen || !left || !right || !nose) return;
		const chin: Spot = [nose[0], nose[1] + 0.3];
		const middle: Spot = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
		pen.beginPath();
		pen.moveTo(chin[0], chin[1] - 0.1);
		pen.lineTo(middle[0], middle[1] + 0.05);
		pen.lineWidth = 0.3;
		pen.strokeStyle = COLOURS.skin;
		pen.stroke();
		pen.beginPath();
		pen.moveTo(middle[0], middle[1] + 0.02);
		pen.lineTo(left[0], left[1] + 0.06);
		pen.lineTo(left[0] - 0.08, 4);
		pen.lineTo(right[0] + 0.08, 4);
		pen.lineTo(right[0], right[1] + 0.06);
		pen.closePath();
		pen.lineWidth = 0.34;
		pen.strokeStyle = pen.fillStyle = COLOURS.shirt;
		pen.stroke();
		pen.fill();
		const tall = 0.44;
		pen.beginPath();
		pen.ellipse(nose[0], chin[1] - tall * 1.02, tall * 0.76, tall, 0, 0, Math.PI * 2);
		pen.fillStyle = COLOURS.skin;
		pen.fill();
		// The recordings have no face points, so this face is plain and always the same.
		for (const side of [-1, 1]) dot([nose[0] + side * 0.13, nose[1] - 0.1], 0.036, COLOURS.face);
		pen.beginPath();
		pen.arc(nose[0], nose[1] + 0.07, 0.1, 0.25 * Math.PI, 0.75 * Math.PI);
		pen.lineWidth = 0.034;
		pen.strokeStyle = COLOURS.face;
		pen.stroke();
	}

	function drawHands(time: number) {
		line([LEFT, LEFT_ELBOW, LEFT_WRIST], time, 0.27, COLOURS.sleeve);
		line([RIGHT, RIGHT_ELBOW, RIGHT_WRIST], time, 0.27, COLOURS.sleeve);
		if (!pen) return;
		for (const tip of TIPS) {
			for (let back = TRAIL; back > 0; back -= 1) {
				const [from, to] = [spot(tip, time - back * 0.022), spot(tip, time - (back - 1) * 0.022)];
				if (!from || !to || time - back * 0.022 < 0) continue;
				pen.beginPath();
				pen.moveTo(...from);
				pen.lineTo(...to);
				pen.lineWidth = 0.1 * (1 - back / (TRAIL + 1));
				pen.strokeStyle = `rgb(255 210 63 / ${0.6 * (1 - back / (TRAIL + 1))})`;
				pen.stroke();
			}
		}
		for (const hand of [0, 21]) {
			for (const finger of FINGERS)
				line(
					finger.map((point) => point + hand),
					time,
					0.092,
					COLOURS.hand,
				);
			for (let point = 0; point < 21; point += 1) {
				const at = spot(hand + point, time);
				if (at) dot(at, 0.024, COLOURS.joint);
			}
		}
	}

	function paint(time: number) {
		if (!pen) return;
		const { width, height } = canvas;
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.clearRect(0, 0, width, height);
		const size = Math.min(width / 3.5, height / 3.6);
		pen.setTransform(size, 0, 0, size, width / 2, height * 0.44);
		pen.lineCap = pen.lineJoin = "round";
		drawBody(time);
		drawHands(time);
	}

	function choose(index: number) {
		word = index;
		start = performance.now();
		onWord(index);
		if (isStill) paint(STILL_AT);
	}

	function frame(now: number) {
		requestAnimationFrame(frame);
		if (scrollY > innerHeight * 1.2) return;
		const passed = now - start;
		paint(Math.max(0, passed) / SIGN_MS);
		if (passed < SIGN_MS + PAUSE_MS) return;
		round += 1;
		if (isChosen) start = now;
		else choose(Math.max(0, words.indexOf(FIRST[round % FIRST.length] ?? "")));
	}

	new ResizeObserver(() => {
		const dots = Math.min(2, devicePixelRatio);
		canvas.width = canvas.clientWidth * dots;
		canvas.height = canvas.clientHeight * dots;
		if (isStill) paint(STILL_AT);
	}).observe(canvas);
	void data.then((bytes) => {
		clips = bytes;
		choose(Math.max(0, words.indexOf(FIRST[0] ?? "")));
		if (!isStill) requestAnimationFrame(frame);
	});
	return {
		/** Repeats one word until another is picked. */
		async play(index: number) {
			await data;
			isChosen = true;
			choose(index);
		},
	};
}
