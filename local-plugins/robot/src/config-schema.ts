import { buildChannelConfigSchema } from "openclaw/plugin-sdk/channel-config-schema";
import { z } from "zod";

const RobotAccountConfigSchema = z
  .object({
    name: z.string().optional(),
    enabled: z.boolean().optional(),
    replyUrl: z.string().url().optional(),
    webhookPath: z.string().min(1).optional(),
    webhookSecret: z.string().min(1).optional(),
    botUserId: z.string().optional(),
    botDisplayName: z.string().optional(),
    allowFrom: z.array(z.union([z.string(), z.number()])).optional(),
    defaultTo: z.string().optional(),
  })
  .strict();

const RobotConfigSchema = RobotAccountConfigSchema.extend({
  accounts: z.record(z.string(), RobotAccountConfigSchema.partial()).optional(),
  defaultAccount: z.string().optional(),
}).strict();

export const robotChannelConfigSchema = buildChannelConfigSchema(RobotConfigSchema);
