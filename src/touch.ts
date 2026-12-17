import type { Container } from "pixi.js";
import type { Message } from "./message.ts";

export function touch(
	part: string,
	node: Container,
	hit: (x: number, y: number) => boolean,
	send: (message: Message) => void,
) {
	let timer: NodeJS.Timeout | undefined;

	node.eventMode = "static";
	node.on("pointerdown", (e) => {
		const { x, y } = e.getLocalPosition(node);
		if (!hit(x, y)) return;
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
