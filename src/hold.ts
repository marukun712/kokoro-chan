import type { Message, Part } from "./message.ts";

export function hold(
	part: Part,
	button: HTMLElement,
	send: (message: Message) => void,
) {
	let timer: NodeJS.Timeout | undefined;

	button.addEventListener("pointerdown", () => {
		const start = performance.now();
		clearInterval(timer);
		timer = setInterval(
			() => send({ part, dur: (performance.now() - start) / 1000 }),
			50,
		);
	});

	const release = () => {
		if (timer === undefined) return;
		clearInterval(timer);
		timer = undefined;
		send({ part, dur: 0 });
	};
	for (const type of ["pointerup", "pointercancel", "blur"])
		addEventListener(type, release);
}
