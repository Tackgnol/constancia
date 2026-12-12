import type { StatSchema } from '@constancia/contracts';
import { z } from 'zod';

export const GAME_NAME_MAX = 80;
export const LONGFORM_MAX = 4000;

/** The sheet form schema; numeric stats are checked against the Game System's min/max, edited or not. */
export function createSheetFormSchema(statSchema: StatSchema) {
  const numberFields = statSchema.groups.flatMap((group) =>
    group.fields.filter((field) => field.type === 'number'),
  );
  return z.object({
    gameName: z.string().trim().max(GAME_NAME_MAX, 'Keep the in-game name concise.'),
    backstory: z
      .string()
      .trim()
      .max(LONGFORM_MAX, `Keep the backstory under ${LONGFORM_MAX} characters.`),
    notes: z.string().trim().max(LONGFORM_MAX, `Keep the notes under ${LONGFORM_MAX} characters.`),
    stats: z
      .record(z.string(), z.union([z.number(), z.string(), z.boolean()]))
      .superRefine((stats, ctx) => {
        for (const field of numberFields) {
          const value = stats[field.key];
          if (typeof value !== 'number') continue;
          if (field.min !== undefined && value < field.min) {
            ctx.addIssue({
              code: 'custom',
              path: [field.key],
              message: `${field.label} cannot go below ${field.min}.`,
            });
          } else if (field.max !== undefined && value > field.max) {
            ctx.addIssue({
              code: 'custom',
              path: [field.key],
              message: `${field.label} cannot go above ${field.max}.`,
            });
          }
        }
      }),
  });
}

export type CharacterSheetFormValues = z.infer<ReturnType<typeof createSheetFormSchema>>;
