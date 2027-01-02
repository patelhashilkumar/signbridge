/** The list of words, bent like the edge of a dial. It can be scrolled, dragged, or used with the keyboard. */
const BEND = 74;
const DIMMEST = 0.28;

export function openDial(list: HTMLElement) {
	const items = [...list.querySelectorAll<HTMLElement>("li")];
	const bend = () => {
		const isRow = list.scrollWidth > list.clientWidth;
		const half = list.clientHeight / 2;
		const middle = list.scrollTop + half;
		for (const item of items) {
			const away = Math.min(1, Math.abs(item.offsetTop + item.offsetHeight / 2 - middle) / half);
			item.style.translate = isRow ? "" : `${away ** 2 * BEND}px`;
			item.style.opacity = isRow ? "" : String(1 - (1 - DIMMEST) * away ** 1.5);
		}
	};
	list.addEventListener("scroll", bend, { passive: true });
	new ResizeObserver(bend).observe(list);
}
