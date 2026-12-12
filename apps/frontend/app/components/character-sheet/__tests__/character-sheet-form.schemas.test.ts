import { describe, expect, it } from 'vitest';
import { FIVE_E_STAT_SCHEMA } from '@constancia/systems';
import { createSheetFormSchema } from '../character-sheet-form.schemas';

const schema = createSheetFormSchema(FIVE_E_STAT_SCHEMA);
const base = { gameName: 'Mira', backstory: '', notes: '' };

describe('createSheetFormSchema', () => {
  it('accepts stats inside the Game System bounds', () => {
    expect(schema.safeParse({ ...base, stats: { level: 5, ac: 15 } }).success).toBe(true);
  });

  it('rejects an out-of-range stat even when no input touched it', () => {
    const result = schema.safeParse({ ...base, stats: { level: 25, ac: -1 } });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => [issue.path.join('.'), issue.message])).toEqual([
      ['stats.level', 'Level cannot go above 20.'],
      ['stats.ac', 'Armor Class cannot go below 0.'],
    ]);
  });
});
