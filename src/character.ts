import {
	getMeshPosition,
	type Pose,
	psdGroup,
	Rig,
	type SpriteNode,
	Switcher,
	withParent,
} from "@kokoro/rig";
import type { EvalFunction } from "mathjs";

export type TransformExpr = { tx: EvalFunction; ty: EvalFunction };
export type Ops = { poses: Record<string, TransformExpr>; face?: EvalFunction };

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

	apply(ops: Ops[], state: Map<string, number>) {
		const poses = (name: string, rig: Rig) =>
			ops
				.flatMap((op) => {
					const pose = op.poses[name];
					if (!pose) return null;
					return relative(state, rig, pose);
				})
				.filter((pose) => pose !== null);

		const parentPoses = poses(this.def.rig.parent, this.parent);

		const op = ops.find((op) => op.face);
		const look = op?.face
			? String(op.face.evaluate(state))
			: this.def.faces.default;
		const follow = withParent(this.parent, parentPoses);

		this.parent.apply(parentPoses);
		for (const [name, child] of this.children)
			follow(child, poses(name, child));
		const expression = this.expressions.get(look);
		if (expression) follow(expression, []);

		const visible: Record<string, boolean> = {};
		for (const name of this.def.faces.list) visible[name] = name === look;
		this.switcher.apply(visible);
	}
}

export function relative(
	state: Map<string, number>,
	rig: Rig,
	transform: TransformExpr,
): Pose {
	const scope = new Map<string, number | boolean>(state);
	return (u, v) => {
		const params = getMeshPosition(u, v);
		for (const [key, value] of Object.entries(params)) scope.set(key, value);
		const t = {
			tx: Number(transform.tx.evaluate(scope)),
			ty: Number(transform.ty.evaluate(scope)),
		};
		return { tx: t.tx * rig.w, ty: t.ty * rig.h };
	};
}
