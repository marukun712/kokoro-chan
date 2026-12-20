import { compile } from "mathjs/number";
import { z } from "zod";
import type { Ops, TransformExpr } from "./character";

const expr = z
	.union([z.string(), z.number()])
	.transform((value) => compile(String(value)));

const schema = z.object({
	psd: z.string(),
	rig: z.object({ parent: z.string(), children: z.array(z.string()) }),
	faces: z.object({ list: z.array(z.string()), default: z.string() }),
	inputs: z.array(z.string()),
	states: z.record(z.string(), expr),
	reactions: z.record(
		z.string(),
		z.object({
			poses: z.array(z.object({ rig: z.string(), tx: expr, ty: expr })),
			face: expr.optional(),
		}),
	),
});

export class State {
	readonly def: z.infer<typeof schema>;
	readonly kv = new Map<string, number>();
	private state = new Map<string, number>();

	constructor(source: unknown) {
		this.def = schema.parse(source);
		for (const name of this.def.inputs) this.kv.set(name, 0);
		for (const name of Object.keys(this.def.states)) this.state.set(name, 0);
	}

	eval(dt: number) {
		for (const [name, value] of this.kv) this.state.set(name, value);
		this.state.set("dt", dt);
		for (const [name, code] of Object.entries(this.def.states))
			this.state.set(name, Number(code.evaluate(this.state)));

		const ops: Ops[] = [];
		for (const r of Object.values(this.def.reactions)) {
			const poses: Record<string, TransformExpr> = {};

			for (const { rig, ...expr } of Object.values(r.poses)) {
				poses[rig] = expr;
			}

			ops.push({ poses, face: r.face || undefined });
		}
		return { ops, state: this.state };
	}
}
