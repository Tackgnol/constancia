import { describe, expect, it } from 'vitest';
import { PipelineRunner } from '@constancia/core';
import { buildBlockRegistry } from '../blocks.js';

describe('campaign outcome comparison defaults', () => {
  it.each([
    ['5e-srd', undefined, 1],
    ['5e-srd', 'gt', 0],
    ['vtm-v5', undefined, 0],
    ['vtm-v5', 'gte', 1],
  ] as const)(
    '%s with comparison %s resolves a score exactly at threshold',
    async (system, comparison, count) => {
      const result = await new PipelineRunner(buildBlockRegistry(system)).run(
        [
          {
            blockType: 'outcome-map',
            config: {
              outcomes: [{ threshold: 15, text: 'You find it.' }],
              ...(comparison ? { comparison } : {}),
            },
          },
        ],
        { campaignId: 'c1', channelId: 'ch1', playerId: 'p1', playerScore: 15, characterData: {} },
      );
      expect(result.messages).toHaveLength(count);
    },
  );
});
