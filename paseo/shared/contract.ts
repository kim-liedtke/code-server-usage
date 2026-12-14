import { defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const usageSchema = z.object({
  ownBytes: z.number().nullable(),
  limitBytes: z.number().nullable(),
  ramPct: z.number(),
  swapPct: z.number(),
});

export const usageWatch = defineSubscription({
  name: "usage.watch",
  input: z.object({ attempt: z.number() }),
  event: usageSchema,
});
