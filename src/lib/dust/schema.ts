import { z } from "zod";

import { DUST_ITEM_LEVEL_RANGE } from "./calculation";

export const ItemSchema = z.strictObject({
  name: z.string().trim().min(1),
  baseType: z.string().trim().min(1),
  dustValIlvl84: z.number().positive(),
  dustValIlvl84Q20: z.number().positive(),
  goldCost: z.number().positive(),
  slots: z.int().positive(),
  itemLevelCap: z
    .int()
    .min(DUST_ITEM_LEVEL_RANGE.min)
    .max(DUST_ITEM_LEVEL_RANGE.max)
    .optional(),
});

export const ItemDataSchema = z.array(ItemSchema);

export type Item = z.infer<typeof ItemSchema>;
export type ItemData = z.infer<typeof ItemDataSchema>;
