import { randomUUID } from "node:crypto";
import { resolveRobotAccount } from "./accounts.js";
import { normalizeRobotTarget } from "./target.js";
import type { CoreConfig } from "./types.js";

export async function sendRobotText(params: {
  cfg: CoreConfig;
  accountId?: string | null;
  to: string;
  text: string;
  replyToId?: string | number | null;
}) {
  const account = resolveRobotAccount({ cfg: params.cfg, accountId: params.accountId });
  if (!account.replyUrl) {
    throw new Error("Robot replyUrl is not configured");
  }
  const messageId = randomUUID();
  const response = await fetch(account.replyUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(account.webhookSecret ? { authorization: `Bearer ${account.webhookSecret}` } : {}),
    },
    body: JSON.stringify({
      id: messageId,
      to: normalizeRobotTarget(params.to),
      text: params.text,
      senderId: account.botUserId,
      senderName: account.botDisplayName,
      replyToId: params.replyToId == null ? undefined : String(params.replyToId),
    }),
  });
  if (!response.ok) {
    throw new Error(`Robot reply failed with HTTP ${response.status}`);
  }
  return {
    to: params.to,
    messageId,
  };
}
