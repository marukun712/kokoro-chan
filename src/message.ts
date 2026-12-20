import { z } from "zod";

export function createMessageSchema(parts: string[]) {
	return z.object({
		part: z.enum(parts),
		dur: z.number(),
	});
}

export type Message = z.infer<ReturnType<typeof createMessageSchema>>;
export type Part = Message["part"];
