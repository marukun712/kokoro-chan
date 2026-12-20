import { z } from "zod";

export const parts = ["headache", "sleepy", "pat"] as const;

export const messageSchema = z.object({
	part: z.enum(parts),
	dur: z.number(),
});

export type Message = z.infer<typeof messageSchema>;
export type Part = Message["part"];
