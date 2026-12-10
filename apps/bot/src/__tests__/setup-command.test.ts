import type { ChatInputCommandInteraction } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import type { BotBackend } from '../backend/bot-backend.js';
import { handleSetup } from '../commands/setup.js';

const VTM_CREDIT = 'VTM credit line';
const SRD_CREDIT = 'SRD 5.2.1 credit line';

function interactionPicking(gameSystemId: string) {
  const editReply = vi.fn(async (_message?: unknown) => undefined);
  const interaction = {
    guildId: 'guild-1',
    guild: { name: 'Ember Vale' },
    channelId: 'channel-1',
    channel: { name: 'the-ember-road' },
    user: { id: 'user-1', username: 'ania', displayName: 'Ania' },
    member: { displayName: 'Ania' },
    options: { getString: () => gameSystemId },
    deferReply: vi.fn(async () => undefined),
    editReply,
  } as unknown as ChatInputCommandInteraction;
  return { interaction, editReply };
}

/** A backend whose existing campaign keeps `storedSystemId`, whatever /setup was given. */
function backendWithStoredSystem(storedSystemId: string): BotBackend {
  return {
    setupChannel: vi.fn(async () => ({
      campaign: {
        id: 'campaign-1',
        name: 'Ember Vale',
        discordGuildId: 'guild-1',
        gameSystemId: storedSystemId,
        gameDate: null,
      },
      channel: {
        id: 'channel-1',
        name: 'the-ember-road',
        discordChannelId: 'channel-1',
        campaignId: 'campaign-1',
        type: 'main',
      },
      created: { campaign: false, channel: false },
    })),
    listGameSystems: vi.fn(async () => [
      { id: 'vtm-v5', name: 'VTM V5', version: '0.1.0', attribution: VTM_CREDIT },
      { id: '5e-srd', name: '5E (SRD 5.2.1)', version: '0.1.0', attribution: SRD_CREDIT },
    ]),
    syncParticipants: vi.fn(async () => undefined),
  } as unknown as BotBackend;
}

describe('handleSetup attribution', () => {
  it("credits the campaign's own system when the pick does not match it", async () => {
    const { interaction, editReply } = interactionPicking('5e-srd');

    await handleSetup(interaction, backendWithStoredSystem('vtm-v5'));

    const message = String(editReply.mock.calls.at(-1)?.[0]);
    expect(message).toContain(VTM_CREDIT);
    expect(message).not.toContain(SRD_CREDIT);
  });

  it('credits 5E when the campaign is the one that kept 5E', async () => {
    const { interaction, editReply } = interactionPicking('vtm-v5');

    await handleSetup(interaction, backendWithStoredSystem('5e-srd'));

    const message = String(editReply.mock.calls.at(-1)?.[0]);
    expect(message).toContain(SRD_CREDIT);
    expect(message).not.toContain(VTM_CREDIT);
  });
});
