import { type Message, messageSchema } from "./src/message.ts";
import index from "./static/index.html";

const TOPIC = "send";

const server = Bun.serve({
	routes: {
		"/": index,
		"/static/character.psd": new Response(Bun.file("./static/character.psd")),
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
