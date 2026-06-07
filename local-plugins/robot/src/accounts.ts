import { createAccountListHelpers } from "openclaw/plugin-sdk/account-helpers";
import { DEFAULT_ACCOUNT_ID, normalizeAccountId } from "openclaw/plugin-sdk/account-id";
import { resolveMergedAccountConfig } from "openclaw/plugin-sdk/account-resolution-runtime";
import { normalizeOptionalString } from "openclaw/plugin-sdk/string-coerce-runtime";
import type { CoreConfig, ResolvedRobotAccount, RobotAccountConfig } from "./types.js";

const DEFAULT_WEBHOOK_PATH = "/hooks/robot/text";

const {
  listAccountIds: listRobotAccountIds,
  resolveDefaultAccountId: resolveDefaultRobotAccountId,
} = createAccountListHelpers("robot", {
  normalizeAccountId,
  implicitDefaultAccount: {
    channelKeys: ["replyUrl", "webhookPath", "webhookSecret"],
  },
});

export { listRobotAccountIds, resolveDefaultRobotAccountId };

function resolveMergedRobotAccountConfig(cfg: CoreConfig, accountId: string): RobotAccountConfig {
  return resolveMergedAccountConfig<RobotAccountConfig>({
    channelConfig: cfg.channels?.robot,
    accounts: cfg.channels?.robot?.accounts,
    accountId,
    omitKeys: ["defaultAccount"],
    normalizeAccountId,
  });
}

export function resolveRobotAccount(params: {
  cfg: CoreConfig;
  accountId?: string | null;
}): ResolvedRobotAccount {
  const accountId = normalizeAccountId(params.accountId);
  const merged = resolveMergedRobotAccountConfig(params.cfg, accountId);
  const baseEnabled = params.cfg.channels?.robot?.enabled !== false;
  const enabled = baseEnabled && merged.enabled !== false;
  const replyUrl = merged.replyUrl?.trim() ?? "";
  const webhookPath = merged.webhookPath?.trim() || DEFAULT_WEBHOOK_PATH;
  const webhookSecret = merged.webhookSecret?.trim() ?? "";
  return {
    accountId,
    enabled,
    configured: Boolean(replyUrl),
    name: normalizeOptionalString(merged.name),
    replyUrl,
    webhookPath,
    webhookSecret,
    botUserId: merged.botUserId?.trim() || "openclaw",
    botDisplayName: merged.botDisplayName?.trim() || "OpenClaw Robot",
    config: {
      ...merged,
      allowFrom: merged.allowFrom ?? ["*"],
    },
  };
}

export function listEnabledRobotAccounts(cfg: CoreConfig): ResolvedRobotAccount[] {
  return listRobotAccountIds(cfg)
    .map((accountId) => resolveRobotAccount({ cfg, accountId }))
    .filter((account) => account.enabled);
}

export { DEFAULT_ACCOUNT_ID };
export type { ResolvedRobotAccount } from "./types.js";
