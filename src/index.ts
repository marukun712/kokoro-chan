import { drawPSD, setupCanvas, walkPSD } from "@kokoro/rig";
import { Container } from "pixi.js";
import { type Message, messageSchema } from "../src/message.ts";
import { touch } from "../src/touch.ts";
import { kokoroChan } from "./character.ts";

const SIZE = 768;
const kv = { cheeks: 0 };
const socket = new WebSocket(`ws://${location.host}/ws`);
socket.addEventListener("message", (event) => {
	const result = messageSchema.safeParse(JSON.parse(event.data));
	if (!result.success) return;
	if (result.data.part !== "cheeks") return;
	kv.cheeks = result.data.dur;
});

const send = (message: Message) => {
	if (socket.readyState !== WebSocket.OPEN) return;
	socket.send(JSON.stringify(message));
};

const app = await setupCanvas(document.body);
const nodes = drawPSD(await walkPSD("./static/character.psd"), 100, 100);
const container = new Container();
for (const node of nodes) container.addChild(node.container);
app.stage.addChild(container);
const hit = (x: number, y: number) =>
	y > 470 && y < 600 && ((x > 190 && x < 320) || (x > 440 && x < 590));
touch("cheeks", container, hit, send);

const character = kokoroChan(nodes, kv);

app.ticker.add((ticker) => {
	const scale = Math.min(app.screen.width, app.screen.height) / SIZE;
	container.scale.set(scale);
	container.x = (app.screen.width - SIZE * scale) / 2;
	container.y = (app.screen.height - SIZE * scale) / 2;
	character.update(ticker);
});
