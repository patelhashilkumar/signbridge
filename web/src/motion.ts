/** The movement of the page, made with Motion. Smooth scrolling is done by Lenis. */
import Lenis from "lenis";
import { animate, inView } from "motion";

const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OUT = [0.22, 1, 0.36, 1] as const;

export const lenis = isStill
	? undefined
	: new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, lerp: 0.17 });

/** The two halves of a word, left and right of the signer: at the space, or else in the middle. */
export function halves(text: string): [string, string] {
	const space = text.indexOf(" ");
	const at = space > 0 && !text.includes("/") ? space + 1 : Math.ceil(text.length / 2);
	return [text.slice(0, at), text.slice(at)];
}

/** Makes the halves as large as the space beside the signer allows. In a narrow window they stand together. */
export function fitWord(word: HTMLElement) {
	const parts = [...word.children].filter((part) => part instanceof HTMLElement);
	const fit = () => {
		const isSplit = getComputedStyle(word).justifyContent === "space-between";
		for (const part of parts) part.style.fontSize = "100px";
		const widths = parts.map((part) => part.offsetWidth);
		const room = isSplit ? (word.clientWidth - word.clientHeight * 0.86) / 2 : word.clientWidth;
		const wide = isSplit ? Math.max(...widths) : widths.reduce((sum, one) => sum + one, 0);
		const size = Math.min((room / Math.max(1, wide)) * 100, word.clientHeight / 0.78);
		for (const part of parts) part.style.fontSize = `${size}px`;
	};
	new ResizeObserver(fit).observe(word);
	void document.fonts.ready.then(fit);
	return fit;
}

/** The halves slide out from behind the signer. */
export function changeWord(word: HTMLElement, text: string) {
	const split = halves(text);
	for (const [i, part] of [...word.children].entries()) {
		part.textContent = split[i] ?? "";
		if (isStill) continue;
		animate(
			part,
			{ x: [i === 0 ? "45%" : "-45%", "0%"], opacity: [0, 1] },
			{ duration: 0.55, ease: OUT },
		);
	}
}

export function startMotion() {
	if (isStill) return;
	for (const bar of document.querySelectorAll<HTMLElement>(".towers i")) {
		animate(bar, { scaleY: 0 }, { duration: 0 });
		inView(bar, () => void animate(bar, { scaleY: 1 }, { duration: 1.1, ease: OUT }), {
			amount: 0.2,
		});
	}
}
