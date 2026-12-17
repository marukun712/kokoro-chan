import { z } from "zod";

export const messageSchema = z.object({
	part: z.string(),
	dur: z.number(),
});

export type Message = z.infer<typeof messageSchema>;
