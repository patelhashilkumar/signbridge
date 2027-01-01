/** The movement of the page, made with Motion. Smooth scrolling is done by Lenis. */
import Lenis from "lenis";
import { animate, inView, stagger } from "motion";

const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OUT = [0.22, 1, 0.36, 1] as const;

export const lenis = isStill
	? undefined
	: new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, lerp: 0.17 });

/** The word under the drawing changes with a small lift. */
export function changeWord(box: HTMLElement, text: string) {
	box.textContent = text;
	if (!isStill) animate(box, { opacity: [0, 1], y: [16, 0] }, { duration: 0.35, ease: OUT });
}

export function startMotion() {
	if (isStill) return;
	for (const block of document.querySelectorAll<HTMLElement>("[data-rise]")) {
		if (block.getBoundingClientRect().top < innerHeight) continue;
		const parts = [...block.children];
		animate(parts, { opacity: 0 }, { duration: 0 });
		inView(
			block,
			() =>
				void animate(
					parts,
					{ opacity: [0, 1], y: [22, 0] },
					{ duration: 0.7, ease: OUT, delay: stagger(0.07) },
				),
			{ margin: "0px 0px -12% 0px" },
		);
	}
	for (const bar of document.querySelectorAll<HTMLElement>(".bars i")) {
		animate(bar, { scaleX: 0 }, { duration: 0 });
		inView(bar, () => void animate(bar, { scaleX: 1 }, { duration: 1, ease: OUT }), {
			margin: "0px 0px -10% 0px",
		});
	}
}
