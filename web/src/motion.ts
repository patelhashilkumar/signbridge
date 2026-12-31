/** Everything on the page that moves besides the hands, made with Motion. Smooth scrolling is done by Lenis. */
import Lenis from "lenis";
import { animate, inView, scroll, stagger } from "motion";

const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Smooth scrolling. It uses the browser's own scroll, so links, keys and sticky parts keep working. */
export const lenis = isStill
	? undefined
	: new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, lerp: 0.09 });

const all = (query: string) => [...document.querySelectorAll<HTMLElement>(query)];

/** Puts each letter in its own box, so that it can move. The text itself stays the same. */
function split(element: Element) {
	const parts: HTMLElement[] = [];
	const pieces = [...(element.textContent ?? "")];
	element.replaceChildren(
		...pieces.map((piece) => {
			if (!piece.trim()) return piece;
			const box = document.createElement("span");
			box.className = "piece";
			box.textContent = piece;
			parts.push(box);
			return box;
		}),
	);
	return parts;
}

const [THIN, BOLD] = [200, 900];
const NEAR = 230;
const EASE = 0.16;

/** How bold a letter is for the distance to the pointer, in pixels. */
export function weightAt(distance: number, near = NEAR): number {
	const part = Math.max(0, 1 - distance / near);
	return Math.round(THIN + (BOLD - THIN) * part * part * (3 - 2 * part));
}

/** The words swell under the pointer, like a lens moving over them. */
function lens(list: HTMLElement) {
	const pointer = { x: -999, y: -999, isIn: false };
	const weights = new Map<HTMLElement, number>();
	let isAwake = false;
	const frame = () => {
		let isMoving = false;
		const boxes = [...list.querySelectorAll<HTMLElement>("button")].map((button) => {
			const box = button.getBoundingClientRect();
			const x = Math.max(box.left - pointer.x, 0, pointer.x - box.right);
			const y = Math.max(box.top - pointer.y, 0, pointer.y - box.bottom) * 1.7;
			return { button, goal: pointer.isIn ? weightAt(Math.hypot(x, y)) : THIN };
		});
		for (const { button, goal } of boxes) {
			const now = weights.get(button) ?? THIN;
			const next = now + (goal - now) * EASE;
			isMoving ||= Math.abs(goal - next) > 1;
			weights.set(button, next);
			button.style.setProperty("--weight", String(Math.round(next)));
		}
		if (isMoving || pointer.isIn) requestAnimationFrame(frame);
		else isAwake = false;
	};
	list.addEventListener("pointermove", (event) => {
		if (event.pointerType === "touch") return;
		Object.assign(pointer, { x: event.clientX, y: event.clientY, isIn: true });
		if (!isAwake) {
			isAwake = true;
			requestAnimationFrame(frame);
		}
	});
	list.addEventListener("pointerleave", () => (pointer.isIn = false));
}

/** A wave of weight runs through a line of type. */
function wave(title: HTMLElement, startDelay = 0) {
	const letters = split(title);
	const rest = Number(getComputedStyle(title).fontWeight);
	animate(
		letters,
		{ fontVariationSettings: [`"wght" 200`, `"wght" 900`, `"wght" ${rest}`], opacity: [0, 1, 1] },
		{ duration: 1.1, delay: stagger(0.032, { startDelay }) },
	);
}

export function startMotion() {
	if (isStill) return;
	const title = document.querySelector<HTMLElement>("h1");
	if (title) wave(title, 0.3);
	for (const heading of all(".know h2, .scores h2"))
		inView(heading, () => wave(heading), { amount: 0.5 });
	const list = document.querySelector<HTMLElement>("#words");
	if (list) lens(list);

	// A drop of pearl follows the pointer behind the words.
	const know = document.querySelector<HTMLElement>(".know");
	const drop = document.querySelector<HTMLElement>(".drop");
	know?.addEventListener("pointermove", (event) => {
		if (!drop || event.pointerType === "touch") return;
		const box = know.getBoundingClientRect();
		animate(
			drop,
			{ x: event.clientX - box.left, y: event.clientY - box.top },
			{ type: "spring", stiffness: 60, damping: 14 },
		);
	});
	// The camera opens like an eye.
	const picture = document.querySelector<HTMLElement>(".picture");
	if (picture)
		scroll(
			animate(
				picture,
				{ clipPath: ["inset(38% 24% round 12rem)", "inset(0% 0% round 2.4rem)"] },
				{ ease: "easeOut" },
			),
			{
				target: picture,
				offset: ["start end", "start 0.35"],
			},
		);
	for (const row of all("dl div")) {
		const number = row.querySelector("dt");
		const value = Number.parseInt(number?.textContent ?? "0", 10);
		scroll((part: number) => row.style.setProperty("--shift", part.toFixed(3)), {
			target: row,
			offset: ["start end", "end start"],
		});
		inView(
			row,
			() => {
				animate(0, value, {
					duration: 1.7,
					ease: [0.19, 1, 0.22, 1],
					onUpdate: (now) => {
						if (number) number.textContent = `${Math.round(now)}%`;
					},
				});
			},
			{ amount: 0.6 },
		);
	}
}
