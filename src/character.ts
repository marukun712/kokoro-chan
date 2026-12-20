import {
	type Pose,
	psdGroup,
	Rig,
	type SpriteNode,
	Switcher,
	withParent,
} from "@kokoro/rig";
import type { Ticker } from "pixi.js";

type KV = Record<string, number>;
export type Reaction = { poses: Record<string, Pose[]>; face?: string };
type Handler<K extends KV, P extends keyof K> = (
	value: K[P],
	dt: number,
) => Reaction;

export class Character<K extends KV> {
	private handlers: { [P in keyof K]?: Handler<K, P>[] } = {};

	constructor(
		public kv: K,
		private render: (reactions: Reaction[]) => void,
	) {}

	on<P extends keyof K>(key: P, handler: Handler<K, P>) {
		const list: Handler<K, P>[] = this.handlers[key] ?? [];
		list.push(handler);
		this.handlers[key] = list;
		return this;
	}

	update(ticker: Ticker) {
		const dt = Math.min(ticker.deltaMS / 1000, 1 / 30);
		const reactions: Reaction[] = [];
		for (const key in this.handlers)
			for (const handler of this.handlers[key] ?? [])
				reactions.push(handler(this.kv[key], dt));
		this.render(reactions);
	}
}

export type BodyDef = {
	rig: { parent: string; children: string[] };
	faces: { list: string[]; default: string };
};

export class Body {
	private parent: Rig;
	private children: Map<string, Rig>;
	private expressions: Map<string, Rig>;
	private switcher: Switcher;

	constructor(
		nodes: SpriteNode[],
		private def: BodyDef,
	) {
		const rig = (name: string) => new Rig(nodes.filter(psdGroup(name)));
		this.parent = rig(def.rig.parent);
		this.children = new Map(def.rig.children.map((name) => [name, rig(name)]));
		this.expressions = new Map(def.faces.list.map((name) => [name, rig(name)]));
		this.switcher = new Switcher(nodes, def.faces.list);
	}

	render(reactions: Reaction[]) {
		const poses = (name: string) =>
			reactions.flatMap((reaction) => reaction.poses[name] ?? []);
		const parentPoses = poses(this.def.rig.parent);
		const look =
			reactions.find((reaction) => reaction.face)?.face ??
			this.def.faces.default;
		// https://jsr.io/@kokoro/rig (README: 親子リグ - withParent / follow)
		const follow = withParent(this.parent, parentPoses);

		this.parent.apply(parentPoses);
		for (const [name, child] of this.children) follow(child, poses(name));
		const expression = this.expressions.get(look);
		if (expression) follow(expression, []);

		this.switcher.apply(
			Object.fromEntries(
				this.def.faces.list.map((name) => [name, name === look]),
			),
		);
	}
}

export const easeOut = (t: number) => 1 - Math.exp(-t);
export const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

export function spring(stiffness: number, damping: number) {
	let x = 0;
	let v = 0;
	return (target: number, dt: number) => {
		v += (stiffness * (target - x) - damping * v) * dt;
		x += v * dt;
		return x;
	};
}
