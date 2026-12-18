import { Rig, type SpriteNode, Switcher, withParent } from "@kokoro/rig";
import type { Ticker } from "pixi.js";

type KV = Record<string, number>;
type Handler<K extends KV, P extends keyof K, C> = (
	value: K[P],
	ctx: C,
	dt: number,
) => void;
type Deform = (u: number, v: number) => { tx: number; ty: number };

export class Character<K extends KV, C> {
	private handlers: { [P in keyof K]?: Handler<K, P, C>[] } = {};

	constructor(
		public kv: K,
		private ctx: C,
	) {}

	on<P extends keyof K>(key: P, handler: Handler<K, P, C>) {
		const list: Handler<K, P, C>[] = this.handlers[key] ?? [];
		list.push(handler);
		this.handlers[key] = list;
		return this;
	}

	update(ticker: Ticker) {
		const dt = Math.min(ticker.deltaMS / 1000, 1 / 30);
		for (const key in this.handlers)
			for (const handler of this.handlers[key] ?? [])
				handler(this.kv[key], this.ctx, dt);
	}
}

const easeOut = (t: number) => 1 - Math.exp(-t);
function spring(stiffness: number, damping: number) {
	let x = 0;
	let v = 0;
	return (target: number, dt: number) => {
		v += (stiffness * (target - x) - damping * v) * dt;
		x += v * dt;
		return x;
	};
}
const scale =
	(deform: Deform, k: number): Deform =>
	(u, v) => {
		const { tx, ty } = deform(u, v);
		return { tx: tx * k, ty: ty * k };
	};
const gaussian = (d: number, width: number) => Math.exp(-((d / width) ** 2));
const cheek = { y: 0.8, band: 0.2, stretch: 90, sag: 10 };
const cheekPull: Deform = (u, v) => {
	const side = 2 * u - 1;
	const atCheek = gaussian(v - cheek.y, cheek.band);
	const outward = cheek.stretch * side;
	const down = cheek.sag * Math.abs(side);
	return { tx: outward * atCheek, ty: down * atCheek };
};

export const kokoroChan = (nodes: SpriteNode[], kv: { cheeks: number }) => {
	const rig = (name: string) =>
		new Rig(nodes.filter((node) => node.name === name));
	const cheeks = spring(400, 14);
	const faces = ["default", "sad", "angry"];

	const character = new Character(kv, {
		face: rig("face"),
		ears: rig("ears"),
		switcher: new Switcher(nodes, faces),
	});

	character.on("cheeks", (dur, { face, ears, switcher }, dt) => {
		const amount = cheeks(easeOut(dur), dt);
		const poses = [scale(cheekPull, amount)];
		face.apply(poses);
		withParent(face, poses)(ears, []);
		const look = dur >= 2 ? "angry" : dur > 0 ? "sad" : "default";
		switcher.apply(
			Object.fromEntries(faces.map((name) => [name, name === look])),
		);
	});

	return character;
};
