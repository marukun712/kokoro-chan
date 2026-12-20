import { z } from "zod";

export function createMessageSchema(parts: string[]) {
	return z.union([
		z.object({
			part: z.enum(parts),
			dur: z.number(),
		}),
		z.object({ voice: z.number().int() }),
		z.object({ text: z.string() }),
	]);
}

export type Message = z.infer<ReturnType<typeof createMessageSchema>>;
