import {
	curve,
	drawPSD,
	getMeshPosition,
	type Pose,
	setupCanvas,
	walkPSD,
} from "@kokoro/rig";
import { Container } from "pixi.js";
import { Viewport } from "pixi-viewport";
import { Body, Character, clamp, easeOut, spring } from "./character.ts";
import { hold } from "./hold.ts";
import { type Message, messageSchema, type Part, parts } from "./message.ts";

const squash =
	(y: number): Pose =>
	(u, v) => {
		const { fromCenterX, fromTop } = getMeshPosition(u, v);
		return { tx: fromCenterX * y, ty: fromTop * y };
	};
const tilt =
	(x: number): Pose =>
	(u, v) => ({ tx: x * getMeshPosition(u, v).fromTop, ty: 0 });
const sway =
	(x: number): Pose =>
	(u, v) => ({
		tx: x * curve.power2(getMeshPosition(u, v).fromBottom),
		ty: 0,
	});

const kv: Record<Part, number> = { headache: 0, sleepy: 0, pat: 0 };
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

for (const part of parts) {
	const button = document.querySelector(`button[data-part="${part}"]`);
	if (button instanceof HTMLElement) hold(part, button, send);
}

const app = await setupCanvas(document.body);
const nodes = drawPSD(await walkPSD("./static/character.psd"), 100, 100);
const container = new Container();
for (const node of nodes) container.addChild(node.container);
app.stage.addChild(container);
const viewport = new Viewport({
	screenWidth: window.innerWidth,
	screenHeight: window.innerHeight,
	worldWidth: 1000,
	worldHeight: 1000,
	events: app.renderer.events,
});

app.stage.addChild(viewport);
viewport.drag().pinch().wheel();
viewport.addChild(container);

const body = new Body(nodes, {
	rig: { parent: "face", children: ["ears", "front_hair", "back_hair"] },
	faces: {
		list: ["default", "sad", "angry", "tired", "wink"],
		default: "default",
	},
});
const character = new Character(kv, (reactions) => body.render(reactions));

const patAmount = spring(300, 16);
const headacheAmount = spring(400, 18);
const sleepyAmount = spring(60, 14);
let patPhase = 0;
let sleepyLevel = 0;

character.on("headache", (dur, dt) => {
	const amount = headacheAmount(easeOut(dur), dt);
	return {
		poses: { face: [squash(amount * 20)] },
		face: dur >= 2 ? "angry" : dur > 0 ? "sad" : undefined,
	};
});

character.on("sleepy", (dur, dt) => {
	sleepyLevel = clamp(sleepyLevel + (dur > 0 ? 0.5 : -0.05) * dt);
	const amount = sleepyAmount(sleepyLevel, dt);
	return {
		poses: {
			face: [tilt(amount * -30), squash(amount * 10)],
			ears: [squash(amount * 28)],
		},
		face: sleepyLevel > 0.4 ? "tired" : undefined,
	};
});

character.on("pat", (dur, dt) => {
	patPhase += dt;
	const amount = patAmount(easeOut(dur), dt);
	const swing = Math.sin(patPhase * 7) * amount;
	return {
		poses: {
			face: [squash(amount * 18), tilt(swing * 14)],
			ears: [squash(amount * 24)],
			front_hair: [sway(swing * -8)],
			back_hair: [sway(swing * -14)],
		},
		face: dur > 0 ? "wink" : undefined,
	};
});

app.ticker.add((ticker) => {
	character.update(ticker);
});
