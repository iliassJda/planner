"use client";

import { useEffect } from "react";

// Reveals every [data-reveal] element once, as it scrolls into view.
// Content is only hidden after this runs (the `lp-js` class), so the page
// stays fully visible without JavaScript or with reduced motion.
export default function LandingReveal() {
	useEffect(() => {
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

		const items = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (!e.isIntersecting) continue;
					// also show anything above it, so a jump (anchor link, fast
					// scroll) never leaves hidden sections behind
					const upTo = items.indexOf(e.target as HTMLElement);
					for (const el of items.slice(0, upTo + 1)) {
						el.setAttribute("data-shown", "");
						io.unobserve(el);
					}
				}
			},
			{ threshold: 0.1 }
		);

		// anything already on screen shows immediately, the rest waits
		items.forEach((el) => {
			if (el.getBoundingClientRect().top < window.innerHeight * 0.88) el.setAttribute("data-shown", "");
			else io.observe(el);
		});
		document.documentElement.classList.add("lp-js");

		return () => {
			io.disconnect();
			document.documentElement.classList.remove("lp-js");
		};
	}, []);

	return null;
}
