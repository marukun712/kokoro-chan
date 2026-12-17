import {
	drawPSD,
	lerpPose,
	type Pose,
	Rig,
	Switcher,
	setupCanvas,
	walkPSD,
	withParent,
} from "@kokoro/rig";
import { Container } from "pixi.js";

const SIZE = 768;
const kv: Record<string, number> = {};
const send = (part: string, dur: number) => {
	kv[part] = dur;
};

function touch(
	part: string,
	node: Container,
	hit: (x: number, y: number) => boolean,
) {
	let timer: NodeJS.Timeout | undefined;

	node.eventMode = "static";
	node.on("pointerdown", (e) => {
		const { x, y } = e.getLocalPosition(node);
		if (!hit(x, y)) return;
		const start = performance.now();
		clearInterval(timer);
		timer = setInterval(
			() => send(part, (performance.now() - start) / 1000),
			50,
		);
	});

	const release = () => {
		if (timer === undefined) return;
		clearInterval(timer);
		timer = undefined;
		send(part, 0);
	};
	for (const type of ["pointerup", "pointercancel", "blur"])
		addEventListener(type, release);
}

const bump = (u: number, v: number, cu: number, cv: number, r: number) =>
	Math.exp(-((u - cu) ** 2 + (v - cv) ** 2) / r ** 2);
const neutral: Pose = () => ({ tx: 0, ty: 0 });
const pullCheeks: Pose = (u, v) => {
	const left = bump(u, v, 0.1, 0.8, 0.2);
	const right = bump(u, v, 0.9, 0.8, 0.2);
	return { tx: 90 * (right - left), ty: 10 * (left + right) };
};

function spring(stiffness: number, damping: number) {
	let x = 0;
	let v = 0;
	return (target: number, dt: number) => {
		v += (stiffness * (target - x) - damping * v) * dt;
		x += v * dt;
		return x;
	};
}

const app = await setupCanvas(document.body);
const nodes = drawPSD(await walkPSD("./static/character.psd"), 50, 50);
const character = new Container();
for (const node of nodes) character.addChild(node.container);
app.stage.addChild(character);

const face = new Rig(nodes.filter((node) => node.name === "face"));
const ears = new Rig(nodes.filter((node) => node.name === "ears"));
const looks = ["default", "sad", "angry"];
const expression = new Switcher(nodes, looks);
const cheeks = spring(400, 14);

touch(
	"cheeks",
	character,
	(x, y) =>
		y > 470 && y < 600 && ((x > 190 && x < 320) || (x > 440 && x < 590)),
);

app.ticker.add((ticker) => {
	const scale = Math.min(app.screen.width, app.screen.height) / SIZE;
	character.scale.set(scale);
	character.x = (app.screen.width - SIZE * scale) / 2;
	character.y = (app.screen.height - SIZE * scale) / 2;

	const dur = kv.cheeks ?? 0;
	const amount = cheeks(
		1 - Math.exp(-dur),
		Math.min(ticker.deltaMS / 1000, 1 / 30),
	);
	const poses = [lerpPose(neutral, pullCheeks, amount)];
	face.apply(poses);
	withParent(face, poses)(ears, []);

	const look = dur >= 2 ? "angry" : dur > 0 ? "sad" : "default";
	expression.apply(
		Object.fromEntries(looks.map((name) => [name, name === look])),
	);
});
