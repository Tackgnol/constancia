import { expect, type Page } from '@playwright/test';
import { createBdd, test as base } from 'playwright-bdd';
import type { BlockInstance } from '@constancia/contracts';
import { findPipelineError } from '../../apps/backend/src/blocks.js';
import { createPrismaEventExecutionPlanner } from '../../apps/backend/src/services/event-execution-planner.js';
import type { PlannedEventExecution } from '../../apps/backend/src/services/event-execution.js';
import { normalizePipelineForSubmission } from '../../apps/frontend/app/lib/event-schema.js';

class FiveEWorld {
  constructor(readonly page: Page) {}
  kind = 'test';
  pipeline: BlockInstance[] = [];
  plan: PlannedEventExecution | null = null;
  error: string | null = null;

  planner() {
    const event = {
      id: 'five-e-event',
      name: 'Find the hidden door',
      type: this.kind,
      status: 'ready',
      campaignId: 'ember-vale',
      channelId: 'road',
      pipeline: this.pipeline,
      channel: { discordChannelId: 'discord-road' },
      campaign: { gameSystemId: '5e-srd', disabledAt: null, disabledPublicReason: null },
    };
    const character = { systemData: { abilities: { wis: 20 } } };
    return createPrismaEventExecutionPlanner({
      event: { findFirst: async () => event },
      testInstance: { findUnique: async () => ({ status: 'open', submissions: [], event }) },
      character: {
        findUnique: async () => character,
        findMany: async () =>
          ['p1', 'p2'].map((discordUserId) => ({ ...character, discordUserId })),
      },
    } as never);
  }

  async fireInsight() {
    this.plan = await this.planner().planFire({
      kind: 'fire',
      idempotencyKey: 'fire-insight',
      campaignId: 'ember-vale',
      eventId: 'five-e-event',
    });
  }
}

export const test = base.extend<{ world: FiveEWorld }>({
  world: async ({ page }, use) => {
    await use(new FiveEWorld(page));
  },
});
const { Given, When, Then } = createBdd(test, { worldFixture: 'world' });

Given(
  'a 5E {word} Event with an outcome at 15 and no explicit comparison',
  function (kind: string) {
    this.kind = kind;
    this.pipeline = [
      kind === 'test'
        ? { blockType: 'test-resolver', config: { mode: 'check', ability: 'wis' } }
        : { blockType: 'insight-resolver', config: { ability: 'wis' } },
      {
        blockType: 'outcome-map',
        config: { outcomes: [{ threshold: 15, text: 'You find the door.' }] },
      },
    ];
  },
);

When('the Event resolves a player score of 15', async function () {
  if (this.kind === 'insight') return this.fireInsight();
  this.plan = await this.planner().planTestResult({
    kind: 'test-result',
    instanceId: 'instance',
    discordUserId: 'p1',
    discordChannelId: 'discord-road',
    idempotencyKey: 'score-15',
    playerScore: 15,
  });
});

Then('the player receives the outcome', function () {
  expect(this.plan?.messages).toContainEqual({
    target: 'player',
    targetId: 'p1',
    content: 'You find the door.',
  });
});

Given('a 5E skill check prepared with Dexterity and Stealth', function () {
  this.pipeline = [
    { blockType: 'test-resolver', config: { mode: 'check', ability: 'dex', skill: 'stealth' } },
  ];
});

When('the game master changes it to a saving throw and submits it', function () {
  const config = { ...this.pipeline[0].config, mode: 'save' };
  this.pipeline = normalizePipelineForSubmission(
    [{ blockType: 'test-resolver', config }],
    true,
    '5e-srd',
  );
  this.error = findPipelineError('5e-srd', this.pipeline, 'test');
});

Then('the Event saves without a hidden skill selection', function () {
  expect(this.error).toBeNull();
  expect(this.pipeline[0].config).toEqual({ mode: 'save', ability: 'dex' });
});

Given('a 5E Insight Event with an advantage roll modifier', function () {
  this.pipeline = [
    { blockType: 'roll-modifier', config: { mode: 'advantage' } },
    { blockType: 'insight-resolver', config: { ability: 'wis' } },
  ];
});

When('the game master saves the Event', function () {
  this.error = findPipelineError('5e-srd', this.pipeline, 'insight');
});

Then('Setup rejects the modifier with an explanation', function () {
  expect(this.error).toBe('Roll modifiers can only be used on test Events.');
});

Given('a 5E Insight Event with two characters and a public message block', function () {
  this.kind = 'insight';
  this.pipeline = [
    { blockType: 'insight-resolver', config: { ability: 'wis' } },
    { blockType: 'message-channel', config: { content: 'Public clue' } },
    { blockType: 'outcome-map', config: { outcomes: [{ threshold: 15, text: 'Private clue' }] } },
  ];
});

When('the game master fires the Insight Event', async function () {
  await this.fireInsight();
});

Then('each qualifying character receives their private outcome', function () {
  expect(this.plan?.messages).toEqual(
    ['p1', 'p2'].map((targetId) => ({
      target: 'player',
      targetId,
      content: 'Private clue',
    })),
  );
});

Then('the public message is not repeated for each character', function () {
  expect(this.plan?.messages.filter((message) => message.target === 'channel')).toHaveLength(0);
});

Given('an editable 5E character with 40 current and 50 maximum hit points', async function () {
  const { page } = this;
  await page.goto('/demo/player/sheet?system=5e-srd');
  await expect(page.getByLabel('In-Game Name', { exact: true })).toHaveValue('Wren Underbough');
  await page.getByLabel('Maximum hit points', { exact: true }).fill('50');
  await page.getByLabel('Current hit points', { exact: true }).fill('40');
});

When('the player lowers maximum hit points to 30 and saves', async function () {
  const { page } = this;
  await page.getByLabel('Maximum hit points', { exact: true }).fill('30');
  await page.getByRole('button', { name: 'Update My Sheet', exact: true }).click();
});

Then('both current and maximum hit points are saved as 30', async function () {
  const { page } = this;
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Maximum hit points', { exact: true })).toHaveValue('30');
  await expect(page.getByLabel('Current hit points', { exact: true })).toHaveValue('30');
  // Raising the maximum again exposes a stale stored current value hidden by display clamping.
  await page.getByLabel('Maximum hit points', { exact: true }).fill('50');
  await expect(page.getByLabel('Current hit points', { exact: true })).toHaveValue('30');
});

Given('the Ember Vale demo is open', async function () {
  const { page } = this;
  await page.goto('/demo?system=5e-srd');
});

When('the game master visits each War Room mode', async function () {
  const { page } = this;
  for (const name of ['Setup', 'Play', 'Map', 'NPCs', 'Participants', 'Lore', 'Quests', 'Player']) {
    const link = page
      .getByRole('navigation', { name: 'War room modes' })
      .getByRole('link', { name, exact: true });
    const href = await link.getAttribute('href');
    if (!href) throw new Error(`Missing destination for ${name}`);
    await link.click();
    await expect(page).toHaveURL(new URL(href, 'http://127.0.0.1:4179').href);
    await expect(
      page
        .getByRole(name === 'Player' ? 'main' : 'banner')
        .getByText('Ember Vale', { exact: true }),
    ).toBeVisible();
    if (name !== 'Player') {
      await expect(page.getByRole('link', { name, exact: true }).first()).toHaveAttribute(
        'aria-current',
        'page',
      );
    }
  }
  await page.getByRole('link', { name: 'Return to war room' }).click();
});

Then('every mode keeps the 5E campaign and its own channels', async function () {
  const { page } = this;
  await expect(page).toHaveURL(/system=5e-srd/);
  await expect(page.getByRole('button', { name: /^# the-ember-road/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /# the-elysium/ })).toHaveCount(0);
});
