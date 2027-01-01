import "@fontsource-variable/figtree";
import "./style.css";
import { openCamera, openFinder } from "./camera.ts";
import type { Answer, Info } from "./model.ts";
import { openModel, useLocalEngine } from "./model.ts";
import { changeWord, lenis, startMotion } from "./motion.ts";
import { normalise } from "./normalise.ts";
import type { Frame } from "./points.ts";
import { HANDS } from "./points.ts";
import { Segmenter } from "./segment.ts";
import { openSigner } from "./signer.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>("video");
const drawing = $<HTMLCanvasElement>("drawing");
const start = $<HTMLButtonElement>("start");
const state = $("state");
const word = $("word");
const LINKS = [
	0, 1, 2, 3, 4, 0, 5, 6, 7, 8, 5, 9, 10, 11, 12, 9, 13, 14, 15, 16, 13, 17, 18, 19, 20, 17, 0,
];

startMotion();
const FIRST = "Hello";
let stop: (() => void) | undefined;
let run = 0;

async function loadInfo(): Promise<Info> {
	return (await (await fetch("/model/info.json")).json()) as Info;
}
const info = loadInfo();
info.catch(() => {
	$("playing").textContent = "The words could not be loaded. Please reload the page.";
});
void info.then(({ words }) => {
	const buttons = words.map((one) =>
		Object.assign(document.createElement("button"), { type: "button", textContent: one }),
	);
	$("words").replaceChildren(
		...buttons.map((button) => {
			const item = document.createElement("li");
			item.append(button);
			return item;
		}),
	);
	$("count").textContent = String(words.length);
	const first = Math.max(0, words.indexOf(FIRST));
	let current = first;
	const signer = openSigner(
		$<HTMLCanvasElement>("signer"),
		$<HTMLCanvasElement>("dots"),
		(index) => {
			current = index;
			const name = words[index] ?? "The signs could not be loaded";
			changeWord($("playing"), name);
			$("signer").setAttribute("aria-label", `A drawn person signing “${name}”`);
			for (const [i, button] of buttons.entries())
				button.setAttribute("aria-pressed", String(i === index));
			const list = $("words");
			const button = buttons[index];
			// Keeps the picked word in sight, without moving the page.
			if (button)
				list.scrollTo({
					top: button.offsetTop - list.clientHeight / 2,
					left: button.offsetLeft - list.clientWidth / 2,
					behavior: lenis ? "smooth" : "auto",
				});
		},
		first,
		(isPlaying) => {
			$("play").textContent = isPlaying ? "Pause" : "Play";
		},
	);
	$("play").addEventListener("click", () => signer.toggle());
	for (const [i, button] of buttons.entries())
		button.addEventListener("click", () => void signer.play(i));
	const go = (step: number) => void signer.play((current + step + words.length) % words.length);
	$("before").addEventListener("click", () => go(-1));
	$("after").addEventListener("click", () => go(1));
	$("slow").addEventListener("click", () => {
		const isSlow = $("slow").getAttribute("aria-pressed") !== "true";
		$("slow").setAttribute("aria-pressed", String(isSlow));
		signer.setSlow(isSlow);
	});
});

function draw(frame: Frame) {
	const pen = drawing.getContext("2d");
	if (!pen) return;
	const { width, height } = drawing;
	pen.clearRect(0, 0, width, height);
	pen.lineWidth = 3;
	pen.lineCap = "round";
	pen.strokeStyle = "#8fb0ff";
	for (const hand of [0, 21]) {
		if (!frame.seen[hand]) continue;
		pen.beginPath();
		for (const [n, k] of LINKS.entries()) {
			const at = (hand + k) * 2;
			pen[n === 0 ? "moveTo" : "lineTo"](
				(frame.xy[at] ?? 0) * width,
				(frame.xy[at + 1] ?? 0) * height,
			);
		}
		pen.stroke();
	}
	pen.fillStyle = "#ffffffb0";
	for (let point = HANDS; point < frame.seen.length; point += 1) {
		if (frame.seen[point])
			pen.fillRect(
				(frame.xy[point * 2] ?? 0) * width - 2,
				(frame.xy[point * 2 + 1] ?? 0) * height - 2,
				4,
				4,
			);
	}
}

function show({ word: found, top }: Answer) {
	word.textContent = found ?? "Not sure";
	word.classList.toggle("unsure", !found);
	$("top").replaceChildren(
		...top.map((guess) => {
			const row = document.createElement("li");
			row.textContent = `${guess.word} ${Math.round(guess.p * 100)}%`;
			row.style.setProperty("--p", String(guess.p));
			return row;
		}),
	);
	if (found) {
		const item = Object.assign(document.createElement("li"), { textContent: found });
		$("history").prepend(item);
		while ($("history").children.length > 12) $("history").lastElementChild?.remove();
	}
}

function end(message: string) {
	run += 1;
	stop?.();
	stop = undefined;
	start.textContent = "Start the camera";
	state.textContent = message;
	document.body.classList.remove("on");
}

async function begin() {
	run += 1;
	const mine = run;
	start.textContent = "Stop";
	document.body.classList.add("on");
	state.textContent = "Asking for the camera…";
	try {
		const close = await openCamera(video);
		if (mine !== run) {
			close();
			return;
		}
		stop = close;
	} catch {
		if (mine === run)
			end("The camera is not available. Allow it in the browser's address bar, then try again.");
		return;
	}
	state.textContent = "Loading the models, about 30 MB the first time…";
	try {
		useLocalEngine();
		const [bytes, facts, find] = await Promise.all([
			fetch("/model/signs.onnx").then((answer) => answer.arrayBuffer()),
			info,
			openFinder(),
		]);
		const predict = await openModel(bytes, facts);
		if (mine !== run) return;
		drawing.width = video.videoWidth;
		drawing.height = video.videoHeight;
		watch(mine, find, predict);
	} catch (error) {
		console.error(error);
		if (mine === run)
			end("The models could not start on this device. Please try Chrome or Edge on a computer.");
	}
}

function watch(
	mine: number,
	find: Awaited<ReturnType<typeof openFinder>>,
	predict: Awaited<ReturnType<typeof openModel>>,
) {
	const segmenter = new Segmenter();
	const times: number[] = [];
	let lastPicture = -1;
	const step = () => {
		if (mine !== run) return;
		requestAnimationFrame(step);
		if (video.currentTime === lastPicture || video.readyState < 2) return;
		lastPicture = video.currentTime;
		const now = performance.now();
		const frame = find(video, now);
		draw(frame);
		const sign = segmenter.push(frame, now);
		const says = segmenter.isSigning
			? "Watching your sign…"
			: "Ready. Show a sign, then lower your hands.";
		// Written only when it changes, because a screen reader says it every time.
		if (state.textContent !== says) state.textContent = says;
		times.push(now);
		while ((times[0] ?? now) < now - 2000) times.shift();
		$("speed").textContent = `${Math.round(times.length / 2)} pictures a second`;
		if (!sign) return;
		const clean = normalise(sign, video.videoWidth / video.videoHeight);
		if (clean) void predict(clean).then((answer) => mine === run && show(answer));
	};
	step();
}

$<HTMLInputElement>("points").addEventListener("change", (event) => {
	video.style.visibility = (event.target as HTMLInputElement).checked ? "hidden" : "visible";
});
start.addEventListener("click", () =>
	stop || document.body.classList.contains("on") ? end("Camera off.") : void begin(),
);
