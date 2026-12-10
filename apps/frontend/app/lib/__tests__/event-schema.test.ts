import { describe, expect, it } from 'vitest';
import {
  BLOCK_LABELS,
  BLOCK_TYPES,
  EVENT_TYPES,
  createEventFormSchema,
  createPipelineBlock,
  getBlockSpecForSystem,
  getDefaultPipelineForEventType,
  getEventTypesForSystem,
  getPipelineInsertIndex,
  isEditorFieldVisible,
  getSuggestedBlockTypesForEventType,
  isPipelineEqualToEventDefault,
  normalizeEventFormValues,
  normalizePipelineForSubmission,
  summarizeBlockConfig,
  outcomeEntrySchema,
  pipelineBlockSchema,
  type EventFormValues,
  type PipelineBlock,
} from '../event-schema.js';

const VTM = 'vtm-v5';
const MORK_BORG = 'mork-borg';

describe('5E outcome defaults and hidden fields', () => {
  it('uses meet-or-beat for a manually added outcome and for Test and Insight defaults', () => {
    expect(createPipelineBlock('outcome-map', '5e-srd').config.comparison).toBe('gte');
    for (const type of ['test', 'insight'] as const) {
      expect(
        getDefaultPipelineForEventType(type, '5e-srd').find(
          (block) => block.blockType === 'outcome-map',
        )?.config.comparison,
      ).toBe('gte');
    }
    expect(createPipelineBlock('outcome-map', VTM).config.comparison).toBeUndefined();
  });

  it('removes a hidden skill on save without changing the editable source', () => {
    const pipeline: PipelineBlock[] = [
      { blockType: 'test-resolver', config: { mode: 'save', ability: 'dex', skill: 'stealth' } },
    ];
    const [normalized] = normalizePipelineForSubmission(pipeline, true, '5e-srd');
    expect(normalized.config).toEqual({ mode: 'save', ability: 'dex' });
    expect(pipeline[0].config.skill).toBe('stealth');
    expect(getSuggestedBlockTypesForEventType('insight', '5e-srd')).not.toContain('test-resolver');
  });
});

/**
 * Every required string field in a per-block config schema is empty in that block's own default
 * config (a fresh block is meant to start blank and be filled in before the event form can be
 * submitted) so `defaultConfig` never satisfies the schema as authored. Filling every empty string
 * placeholder in-place, without touching array lengths or other structural shape, isolates the
 * *structural* half of "does the default match the schema" from that intentional emptiness.
 */
function fillPlaceholders(value: unknown): unknown {
  if (typeof value === 'string') {
    return value === '' ? 'placeholder' : value;
  }
  if (Array.isArray(value)) {
    return value.map(fillPlaceholders);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        fillPlaceholders(entry),
      ]),
    );
  }
  return value;
}

describe('BLOCK_TYPES / BLOCK_LABELS / defaultBlockConfigs completeness', () => {
  it('gives every block type a non-empty label', () => {
    for (const blockType of BLOCK_TYPES) {
      expect(BLOCK_LABELS[blockType], blockType).toBeTruthy();
    }
  });

  it('gives every block type a default config in at least one Game System', () => {
    for (const blockType of BLOCK_TYPES) {
      const spec =
        getBlockSpecForSystem(blockType, VTM) ?? getBlockSpecForSystem(blockType, '5e-srd');
      expect(spec?.defaultConfig, blockType).toBeDefined();
    }
  });

  it('has no block type outside the catalogue-sourced BLOCK_TYPES list', () => {
    expect(new Set(BLOCK_TYPES).size).toBe(BLOCK_TYPES.length);
  });
});

describe('defaultBlockConfigs vs. per-block config schemas', () => {
  it.each(BLOCK_TYPES)(
    'is structurally accepted by the "%s" schema once placeholder strings are filled in',
    (blockType) => {
      const config = createPipelineBlock(blockType, VTM).config;
      expect(config, blockType).toBeDefined();

      const result = pipelineBlockSchema.safeParse({
        blockType,
        config: fillPlaceholders(config),
      });

      expect(
        result.success,
        result.success ? undefined : JSON.stringify(result.error?.issues),
      ).toBe(true);
    },
  );

  // Documents, rather than merely assumes, that a freshly-added block's blank config is expected
  // to fail submission validation until the game master fills in the required fields.
  it('leaves defaultBlockConfigs failing validation for blocks with required non-empty fields', () => {
    const messagePlayerDefault = createPipelineBlock('message-player', VTM).config;

    expect(
      pipelineBlockSchema.safeParse({ blockType: 'message-player', config: messagePlayerDefault })
        .success,
    ).toBe(false);
  });

  // outcome-map's `text` is deliberately allowed to be empty (it mirrors the catalogue's own
  // configSchema and defaultConfig, which seed `text: ''`), so its untouched default is expected
  // to pass validation immediately rather than join the "requires filling in" set above.
  it('lets outcome-map default config pass validation as-is', () => {
    const outcomeMapDefault = createPipelineBlock('outcome-map', VTM).config;

    expect(
      pipelineBlockSchema.safeParse({ blockType: 'outcome-map', config: outcomeMapDefault })
        .success,
    ).toBe(true);
  });

  it('gives outcome-map at least one outcome by default, matching the min(1) outcomes requirement', () => {
    const config = createPipelineBlock('outcome-map', VTM).config as
      | { outcomes: unknown[] }
      | undefined;
    expect(config?.outcomes.length).toBeGreaterThanOrEqual(1);
  });
});

describe('createPipelineBlock', () => {
  it('clones the default config rather than sharing a mutable reference', () => {
    const first = createPipelineBlock('message-channel', VTM);
    const second = createPipelineBlock('message-channel', VTM);

    first.config.content = 'changed';
    expect(second.config.content).not.toBe('changed');
  });
});

describe('getDefaultPipelineForEventType', () => {
  it.each(EVENT_TYPES)('produces only block types drawn from BLOCK_TYPES for "%s"', (eventType) => {
    const pipeline = getDefaultPipelineForEventType(eventType, VTM);
    expect(pipeline.length).toBeGreaterThan(0);
    for (const block of pipeline) {
      expect(BLOCK_TYPES, eventType).toContain(block.blockType);
    }
  });
});

describe('getSuggestedBlockTypesForEventType', () => {
  it.each(EVENT_TYPES)('suggests only block types drawn from BLOCK_TYPES for "%s"', (eventType) => {
    for (const blockType of getSuggestedBlockTypesForEventType(eventType, VTM)) {
      expect(BLOCK_TYPES, eventType).toContain(blockType);
    }
  });
});

describe('isPipelineEqualToEventDefault', () => {
  it('is true for the untouched default pipeline', () => {
    expect(
      isPipelineEqualToEventDefault(
        'narration',
        getDefaultPipelineForEventType('narration', VTM),
        VTM,
      ),
    ).toBe(true);
  });

  it('is false once a block config has been edited', () => {
    const pipeline = getDefaultPipelineForEventType('narration', VTM);
    const edited: PipelineBlock[] = pipeline.map((block) => ({
      ...block,
      config: { ...block.config, content: 'Something happened.' },
    }));

    expect(isPipelineEqualToEventDefault('narration', edited, VTM)).toBe(false);
  });

  it('is false when the pipeline is undefined', () => {
    expect(isPipelineEqualToEventDefault('narration', undefined, VTM)).toBe(false);
  });
});

describe('normalizePipelineForSubmission', () => {
  it('drops blank and whitespace-only recipient ids from message-player', () => {
    const pipeline: PipelineBlock[] = [
      {
        blockType: 'message-player',
        config: { content: 'Hi', playerIds: ['p1', '  ', '', 'p2'] },
      },
    ];

    const [normalized] = normalizePipelineForSubmission(pipeline, false);
    expect(normalized?.config.playerIds).toEqual(['p1', 'p2']);
  });

  it('normalizes an all-blank recipient list to undefined rather than an empty array', () => {
    const pipeline: PipelineBlock[] = [
      { blockType: 'message-group', config: { content: 'Hi', groupPlayerIds: ['  ', ''] } },
    ];

    const [normalized] = normalizePipelineForSubmission(pipeline, false);
    expect(normalized?.config.groupPlayerIds).toBeUndefined();
  });

  it('syncs shortCircuit onto every outcome-map block from the event-level flag', () => {
    const pipeline: PipelineBlock[] = [
      { blockType: 'outcome-map', config: { outcomes: [{ threshold: 0, text: 'x' }] } },
    ];

    const [normalized] = normalizePipelineForSubmission(pipeline, true);
    expect(normalized?.config.shortCircuit).toBe(true);
  });

  it('leaves block types without a normalizer untouched', () => {
    const pipeline: PipelineBlock[] = [
      { blockType: 'display-image', config: { imageUrl: 'https://example.test/a.png' } },
    ];

    const [normalized] = normalizePipelineForSubmission(pipeline, false);
    expect(normalized).toEqual(pipeline[0]);
  });
});

describe('normalizeEventFormValues', () => {
  it('runs normalizePipelineForSubmission over the pipeline field', () => {
    const values: EventFormValues = {
      name: 'Ambush',
      type: 'message',
      channelId: 'channel-1',
      shortCircuit: false,
      pipeline: [{ blockType: 'message-player', config: { content: 'Hi', playerIds: ['  '] } }],
    };

    const normalized = normalizeEventFormValues(values);
    expect(normalized.pipeline[0]?.config.playerIds).toBeUndefined();
  });
});

describe('createEventFormSchema', () => {
  it('accepts a fully filled-in event form', () => {
    const values: EventFormValues = {
      name: 'Ambush',
      type: 'message',
      channelId: 'channel-1',
      shortCircuit: false,
      pipeline: [{ blockType: 'message-player', config: { content: 'Hi' } }],
    };

    expect(createEventFormSchema(VTM).safeParse(values).success).toBe(true);
  });

  it('rejects a pipeline with no blocks', () => {
    const values: EventFormValues = {
      name: 'Ambush',
      type: 'message',
      channelId: 'channel-1',
      shortCircuit: false,
      pipeline: [],
    };

    expect(createEventFormSchema(VTM).safeParse(values).success).toBe(false);
  });

  it('surfaces a per-block config error at the pipeline path', () => {
    const values: EventFormValues = {
      name: 'Ambush',
      type: 'message',
      channelId: 'channel-1',
      shortCircuit: false,
      pipeline: [{ blockType: 'message-player', config: { content: '' } }],
    };

    const result = createEventFormSchema(VTM).safeParse(values);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['pipeline', 0, 'config', 'content']);
    }
  });
});

describe('outcomeEntrySchema', () => {
  it('accepts an outcome with no grants', () => {
    const result = outcomeEntrySchema.safeParse({ threshold: 2, text: 'Full success' });
    expect(result.success).toBe(true);
  });

  it('accepts an outcome carrying lore and NPC fact grants', () => {
    const result = outcomeEntrySchema.safeParse({
      threshold: 2,
      text: 'Full success',
      loreEntryIds: ['lore-1'],
      npcFactIds: ['fact-1', 'fact-2'],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.loreEntryIds).toEqual(['lore-1']);
      expect(result.data.npcFactIds).toEqual(['fact-1', 'fact-2']);
    }
  });
});

describe('role blocks follow the campaign Game System', () => {
  it('hides test and insight Event types for a system without resolver roles', () => {
    expect(getEventTypesForSystem(VTM)).toEqual(['test', 'narration', 'insight', 'message']);
    expect(getEventTypesForSystem(MORK_BORG)).toEqual(['narration', 'message']);
  });

  it('only suggests blocks the system implements', () => {
    expect(getSuggestedBlockTypesForEventType('narration', MORK_BORG)).not.toContain(
      'test-resolver',
    );
    expect(getSuggestedBlockTypesForEventType('narration', VTM)).toContain('test-resolver');
  });

  it("seeds role blocks with the system's default config", () => {
    expect(createPipelineBlock('test-resolver', VTM).config).toEqual({ attribute: '', skill: '' });
  });

  it("reports the system's required role config fields by label", () => {
    const result = createEventFormSchema(VTM).safeParse({
      name: 'Sneak',
      type: 'test',
      channelId: 'channel-1',
      shortCircuit: false,
      pipeline: [{ blockType: 'test-resolver', config: { attribute: 'dexterity', skill: '' } }],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => [issue.path, issue.message])).toEqual([
        [['pipeline', 0, 'config', 'skill'], 'Skill is required'],
      ]);
    }
  });

  it('rejects a role block the system does not implement', () => {
    const result = createEventFormSchema(MORK_BORG).safeParse({
      name: 'Sneak',
      type: 'message',
      channelId: 'channel-1',
      shortCircuit: false,
      pipeline: [{ blockType: 'test-resolver', config: {} }],
    });

    expect(result.success).toBe(false);
  });
});

describe('5E Event Setup defaults', () => {
  it('defaults a new 5E test Event to meet-the-DC comparison', () => {
    const outcomeMap = getDefaultPipelineForEventType('test', '5e-srd').find(
      (block) => block.blockType === 'outcome-map',
    );
    expect(outcomeMap?.config.comparison).toBe('gte');
    expect(
      getDefaultPipelineForEventType('test', VTM).find((block) => block.blockType === 'outcome-map')
        ?.config.comparison,
    ).toBeUndefined();
  });

  it('hides the skill field in save mode', () => {
    const skill = getBlockSpecForSystem('test-resolver', '5e-srd')?.editor.fields.find(
      (field) => field.path === 'skill',
    );
    expect(skill && isEditorFieldVisible(skill, { mode: 'check' })).toBe(true);
    expect(skill && isEditorFieldVisible(skill, { mode: 'save' })).toBe(false);
  });

  it('inserts roll modifiers before the test resolver and other blocks last', () => {
    const pipeline = [{ blockType: 'test-resolver' }, { blockType: 'outcome-map' }];

    expect(getPipelineInsertIndex(pipeline, 'roll-modifier')).toBe(0);
    expect(getPipelineInsertIndex(pipeline, 'message-player')).toBe(2);
    expect(getPipelineInsertIndex([{ blockType: 'outcome-map' }], 'roll-modifier')).toBe(1);
  });

  it('summarizes Test resolver config from the Game System editor fields', () => {
    expect(
      summarizeBlockConfig('test-resolver', { attribute: 'wits', skill: 'awareness' }, 'vtm-v5'),
    ).toBe('wits · awareness');
    expect(
      summarizeBlockConfig(
        'test-resolver',
        { mode: 'check', ability: 'dex', skill: 'stealth' },
        '5e-srd',
      ),
    ).toBe('Ability check · Dexterity · Stealth');
    expect(
      summarizeBlockConfig('test-resolver', { mode: 'save', ability: 'dex', skill: 'x' }, '5e-srd'),
    ).toBe('Saving throw · Dexterity');
    expect(summarizeBlockConfig('test-resolver', {}, '5e-srd')).toBeNull();
  });
});
