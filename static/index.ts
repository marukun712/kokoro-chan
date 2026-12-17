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
import { type Message, messageSchema } from "../src/message.ts";
import { touch } from "../src/touch.ts";

const SIZE = 768;
const kv: Record<string, number> = {};

const socket = new WebSocket(`ws://${location.host}/ws`);
socket.addEventListener("message", (event) => {
	const result = messageSchema.safeParse(JSON.parse(event.data));
	if (!result.success) return;
	kv[result.data.part] = result.data.dur;
});

const send = (message: Message) => {
	if (socket.readyState !== WebSocket.OPEN) return;
	socket.send(JSON.stringify(message));
};

const app = await setupCanvas(document.body);
const nodes = drawPSD(await walkPSD("./static/character.psd"), 100, 100);
const character = new Container();
for (const node of nodes) character.addChild(node.container);
app.stage.addChild(character);

// キャラクター定義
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

const face = new Rig(nodes.filter((node) => node.name === "face"));
const ears = new Rig(nodes.filter((node) => node.name === "ears"));
const looks = ["default", "sad", "angry"];
const expression = new Switcher(nodes, looks);
const cheeks = spring(400, 14);
// キャラクター定義

const hit = (x: number, y: number) =>
	y > 470 && y < 600 && ((x > 190 && x < 320) || (x > 440 && x < 590));
touch("cheeks", character, hit, send);

app.ticker.add((ticker) => {
	const scale = Math.min(app.screen.width, app.screen.height) / SIZE;
	character.scale.set(scale);
	character.x = (app.screen.width - SIZE * scale) / 2;
	character.y = (app.screen.height - SIZE * scale) / 2;

	//キャラクター定義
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
	//キャラクター定義
});
