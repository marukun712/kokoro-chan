import { z } from "zod";
import { createMessageSchema, type Message } from "./src/message.ts";
import index from "./static/index.html";

const TOPIC = "send";

const pack = process.argv[2];
if (!pack) throw new Error("usage: bun server.ts <pack path>");

const source = Bun.YAML.parse(await Bun.file(`${pack}/pack.yaml`).text());
const { psd, inputs } = z
	.object({ psd: z.string(), inputs: z.array(z.string()) })
	.parse(source);
const messageSchema = createMessageSchema(inputs);
const voices = Array.from(new Bun.Glob("*").scanSync(`${pack}/voices`)).sort();

const server = Bun.serve({
	routes: {
		"/": index,
		"/pack.json": Response.json(source),
		"/pack.psd": new Response(Bun.file(`${pack}/${psd}`)),
		"/voices": Response.json(voices),
		"/voices/:index": (req) => {
			const name = voices[Number(req.params.index)];
			if (!name) return new Response("Not Found", { status: 404 });
			return new Response(Bun.file(`${pack}/voices/${name}`));
		},
	},
	fetch(req) {
		if (new URL(req.url).pathname !== "/ws") {
			return new Response("Not Found", { status: 404 });
		}
		if (server.upgrade(req)) return;
		return new Response("Upgrade failed", { status: 400 });
	},
	websocket: {
		open(ws) {
			ws.subscribe(TOPIC);
		},
		message(_ws, raw) {
			const text = raw.toString();
			let message: Message;
			try {
				message = messageSchema.parse(JSON.parse(text));
			} catch {
				console.log("invalid message", text);
				return;
			}
			server.publish(TOPIC, JSON.stringify(message));
		},
	},
});

console.log(`listening on ${server.url}`);
