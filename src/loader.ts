import { compile } from "mathjs/number";
import { z } from "zod";
import type { Ops, TransformExpr } from "./character";

const expr = z
	.union([z.string(), z.number()])
	.transform((value) => compile(String(value)));

const state = z.union([
	expr.transform((code) => ({ code, rate: false })),
	z.object({ rate: expr }).transform((s) => ({ code: s.rate, rate: true })),
	z
		.object({ when: z.string(), rise: z.number(), fall: z.number() })
		.transform((s) => ({
			code: compile(`(${s.when}) ? ${s.rise} : -(${s.fall})`),
			rate: true,
		})),
]);

const schema = z
	.object({
		psd: z.string(),
		rig: z.object({ parent: z.string(), children: z.array(z.string()) }),
		faces: z.object({ list: z.array(z.string()), default: z.string() }),
		inputs: z.array(z.string()),
		states: z.record(z.string(), state),
		reactions: z.record(
			z.string(),
			z.object({
				poses: z.array(z.object({ rig: z.string(), tx: expr, ty: expr })),
			}),
		),
		face: z.array(z.record(z.string(), expr)),
	})
	.refine(
		(def) =>
			def.face.every((item) =>
				Object.keys(item).every((name) => def.faces.list.includes(name)),
			),
		"face に faces.list にない表情があります",
	);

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
		const next = new Map<string, number>();
		for (const [name, s] of Object.entries(this.def.states)) {
			const value = Number(s.code.evaluate(this.state));
			if (s.rate) {
				const prev = this.state.get(name) ?? 0;
				next.set(name, Math.min(1, Math.max(0, prev + value * dt)));
			} else {
				next.set(name, value);
			}
		}
		for (const [name, value] of next) this.state.set(name, value);

		const ops: Ops[] = [];
		for (const r of Object.values(this.def.reactions)) {
			const poses: Record<string, TransformExpr> = {};

			for (const { rig, ...expr } of Object.values(r.poses)) {
				poses[rig] = expr;
			}

			ops.push({ poses });
		}
		return { ops, state: this.state, face: this.pickFace() };
	}

	private pickFace() {
		for (const item of this.def.face)
			for (const [name, code] of Object.entries(item))
				if (code.evaluate(this.state)) return name;
		return this.def.faces.default;
	}
}
