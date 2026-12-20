import { drawPSD, type Pose, setupCanvas, walkPSD } from "@kokoro/rig";
import { Container } from "pixi.js";
import {
	Body,
	Character,
	clamp,
	easeOut,
	gaussian,
	spring,
} from "./character.ts";
import { hold } from "./hold.ts";
import { type Message, messageSchema, type Part, parts } from "./message.ts";

const SIZE = 768;

const pat = { band: 0.45, sink: 18, sway: 14, speed: 7 };
const patPose =
	(amount: number, phase: number): Pose =>
	(_u, v) => {
		const atTop = gaussian(v, pat.band);
		return {
			tx: Math.sin(phase * pat.speed) * pat.sway * amount * atTop,
			ty: pat.sink * amount * atTop,
		};
	};

const headache = { spread: 50, speed: 9, angry: 2 };
const headachePose =
	(amount: number): Pose =>
	(u, v) => ({
		tx: (u - 0.5) * headache.spread * amount,
		ty: (v - 0.5) * headache.spread * amount,
	});

const sleepy = { rise: 0.5, fall: 0.05, lean: 30, sink: 22, tired: 0.4 };
const sleepyPose =
	(amount: number): Pose =>
	(_u, v) => ({
		tx: -sleepy.lean * amount * (1 - v),
		ty: sleepy.sink * amount,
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
let headachePhase = 0;
let sleepyLevel = 0;

character.on("headache", (dur, dt) => {
	headachePhase += dt;
	const amount = headacheAmount(easeOut(dur), dt);
	const throb = amount * (0.5 + 0.5 * Math.sin(headachePhase * headache.speed));
	return {
		poses: [headachePose(throb)],
		face: dur >= headache.angry ? "angry" : dur > 0 ? "sad" : undefined,
	};
});

character.on("sleepy", (dur, dt) => {
	sleepyLevel = clamp(
		sleepyLevel + (dur > 0 ? sleepy.rise : -sleepy.fall) * dt,
	);
	const amount = sleepyAmount(sleepyLevel, dt);
	return {
		poses: [sleepyPose(amount)],
		face: sleepyLevel > sleepy.tired ? "tired" : undefined,
	};
});

character.on("pat", (dur, dt) => {
	patPhase += dt;
	const amount = patAmount(easeOut(dur), dt);
	return {
		poses: [patPose(amount, patPhase)],
		face: dur > 0 ? "wink" : undefined,
	};
});

app.ticker.add((ticker) => {
	const scale = Math.min(app.screen.width, app.screen.height) / SIZE;
	container.scale.set(scale);
	container.x = (app.screen.width - SIZE * scale) / 2;
	container.y = (app.screen.height - SIZE * scale) / 2;
	character.update(ticker);
});
