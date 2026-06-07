import { createChatChannelPlugin } from "../runtime-api.js";
import {
  createMessageReceiptFromOutboundResults,
  defineChannelMessageAdapter,
} from "../runtime-api.js";
import type { ChannelPlugin } from "../runtime-api.js";
import {
  listRobotAccountIds,
  resolveDefaultRobotAccountId,
  resolveRobotAccount,
} from "./accounts.js";
import { robotChannelConfigSchema } from "./config-schema.js";
import { ROBOT_CHANNEL_ID } from "./constants.js";
import { sendRobotText } from "./outbound.js";
import { normalizeRobotTarget, resolveRobotOutboundSessionRoute } from "./target.js";
import type { CoreConfig, ResolvedRobotAccount } from "./types.js";

const robotMessageAdapter = defineChannelMessageAdapter({
  id: ROBOT_CHANNEL_ID,
  durableFinal: {
    capabilities: {
      text: true,
      replyTo: true,
    },
  },
  send: {
    text: async (ctx) => {
      const result = await sendRobotText({
        cfg: ctx.cfg as CoreConfig,
        accountId: ctx.accountId,
        to: ctx.to,
        text: ctx.text,
        replyToId: ctx.replyToId,
      });
      return {
        messageId: result.messageId,
        receipt: createMessageReceiptFromOutboundResults({
          results: [{ channel: ROBOT_CHANNEL_ID, messageId: result.messageId }],
          replyToId: ctx.replyToId ?? undefined,
          kind: "text",
        }),
      };
    },
  },
});

export const robotPlugin: ChannelPlugin<ResolvedRobotAccount> = createChatChannelPlugin({
  base: {
    id: ROBOT_CHANNEL_ID,
    meta: {
      id: ROBOT_CHANNEL_ID,
      label: "Robot",
      selectionLabel: "Robot",
      docsPath: "/channels/robot",
      docsLabel: "robot",
      blurb: "HTTP text bridge for robot devices.",
      order: 95,
      quickstartAllowFrom: true,
    },
    capabilities: {
      chatTypes: ["direct"],
    },
    reload: { configPrefixes: ["channels.robot"] },
    configSchema: robotChannelConfigSchema,
    config: {
      listAccountIds: (cfg) => listRobotAccountIds(cfg as CoreConfig),
      resolveAccount: (cfg, accountId) =>
        resolveRobotAccount({ cfg: cfg as CoreConfig, accountId }),
      defaultAccountId: (cfg) => resolveDefaultRobotAccountId(cfg as CoreConfig),
      isConfigured: (account) => account.configured,
      resolveAllowFrom: ({ cfg, accountId }) =>
        resolveRobotAccount({ cfg: cfg as CoreConfig, accountId }).config.allowFrom,
      resolveDefaultTo: ({ cfg, accountId }) =>
        resolveRobotAccount({ cfg: cfg as CoreConfig, accountId }).config.defaultTo,
    },
    messaging: {
      normalizeTarget: normalizeRobotTarget,
      inferTargetChatType: () => "direct",
      targetResolver: {
        looksLikeId: (raw) => normalizeRobotTarget(raw).length > 0,
        hint: "<robot-user-id>",
      },
      resolveOutboundSessionRoute: resolveRobotOutboundSessionRoute,
      resolveSessionConversation: () => null,
    },
    message: robotMessageAdapter,
  },
  outbound: {
    base: {
      deliveryMode: "direct",
    },
    attachedResults: {
      channel: ROBOT_CHANNEL_ID,
      sendText: async ({ cfg, to, text, accountId, replyToId }) =>
        await sendRobotText({
          cfg: cfg as CoreConfig,
          accountId,
          to,
          text,
          replyToId,
        }),
    },
  },
});
