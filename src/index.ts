import { drawPSD, setupCanvas, walkPSD } from "@kokoro/rig";
import { Container } from "pixi.js";
import { Viewport } from "pixi-viewport";
import { Body } from "./character.ts";
import { createGauges } from "./gauge.ts";
import { hold } from "./hold.ts";
import { State } from "./loader.ts";
import { createMessageSchema, type Message } from "./message.ts";

const response = await fetch("/pack.json");
const source = await response.json();
const state = new State(source);
const parts = state.def.inputs;

const messageSchema = createMessageSchema(parts);
const socket = new WebSocket(`ws://${location.host}/ws`);
socket.addEventListener("message", (event) => {
	const result = messageSchema.safeParse(JSON.parse(event.data));
	if (!result.success) return;
	state.kv.set(result.data.part, result.data.dur);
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
const nodes = drawPSD(await walkPSD("/pack.psd"), 20, 20);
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

const body = new Body(nodes, state.def);

const rateStates = Object.entries(state.def.states)
	.filter(([, s]) => s.rate)
	.map(([name]) => name);
const inputRoot = document.getElementById("inputs");
const stateRoot = document.getElementById("states");
if (!inputRoot || !stateRoot) throw new Error("gauge root not found");
const updateInputs = createGauges(inputRoot, parts, 5);
const updateStates = createGauges(stateRoot, rateStates, 1);

app.ticker.add((ticker) => {
	const dt = Math.min(ticker.deltaMS / 1000, 1 / 30);
	const s = state.eval(dt);
	body.apply(s.ops, s.state, s.face);
	updateInputs(state.kv);
	updateStates(s.state);
});
