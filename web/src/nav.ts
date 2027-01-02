/** One joined bar. The link of the section on screen comes loose from it (see .bar in style.css). */

export function startNav() {
	const top = document.querySelector<HTMLElement>(".top");
	const menu = document.querySelector<HTMLElement>("#menu");
	const burger = document.querySelector<HTMLButtonElement>("#burger");
	if (!top || !menu || !burger) return;
	const links = [...menu.querySelectorAll("a")];
	const sections = links.map((link) => document.querySelector<HTMLElement>(link.hash));
	let current: HTMLAnchorElement | undefined;

	const update = () => {
		const line = innerHeight * 0.4;
		const at = sections.findLastIndex(
			(section) => section && section.getBoundingClientRect().top < line,
		);
		if (links[at] === current) return;
		current?.removeAttribute("aria-current");
		current = links[at];
		current?.setAttribute("aria-current", "true");
	};
	const open = (isOpen: boolean) => {
		top.classList.toggle("open", isOpen);
		burger.setAttribute("aria-expanded", String(isOpen));
	};
	addEventListener("scroll", update, { passive: true });
	burger.addEventListener("click", () => open(!top.classList.contains("open")));
	menu.addEventListener("click", () => open(false));
	addEventListener("keydown", ({ key }) => {
		if (key !== "Escape" || !top.classList.contains("open")) return;
		open(false);
		burger.focus();
	});
	document.addEventListener("pointerdown", (event) => {
		if (!event.composedPath().includes(top)) open(false);
	});
	update();
}
