import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/channel-core";
import { resolveStableChannelMessageIngress } from "openclaw/plugin-sdk/channel-ingress-runtime";
import type { OpenClawConfig } from "openclaw/plugin-sdk/config-contracts";
import { resolveInboundRouteEnvelopeBuilderWithRuntime } from "openclaw/plugin-sdk/inbound-envelope";
import { safeEqualSecret } from "openclaw/plugin-sdk/security-runtime";
import {
  createFixedWindowRateLimiter,
  readJsonWebhookBodyOrReject,
  resolveRequestClientIp,
  WEBHOOK_RATE_LIMIT_DEFAULTS,
  withResolvedWebhookRequestPipeline,
} from "openclaw/plugin-sdk/webhook-ingress";
import { z } from "zod";
import { listEnabledRobotAccounts } from "./accounts.js";
import { ROBOT_CHANNEL_ID } from "./constants.js";
import { sendRobotText } from "./outbound.js";
import { getRobotRuntime } from "./runtime.js";
import type { CoreConfig, ResolvedRobotAccount } from "./types.js";

type RobotWebhookTarget = {
  account: ResolvedRobotAccount;
  config: CoreConfig;
};

const robotWebhookTargets = new Map<string, RobotWebhookTarget[]>();
const robotWebhookRateLimiter = createFixedWindowRateLimiter({
  windowMs: WEBHOOK_RATE_LIMIT_DEFAULTS.windowMs,
  maxRequests: WEBHOOK_RATE_LIMIT_DEFAULTS.maxRequests,
  maxTrackedKeys: WEBHOOK_RATE_LIMIT_DEFAULTS.maxTrackedKeys,
});

const robotInboundBodySchema = z
  .object({
    text: z.string().trim().min(1),
    senderId: z.string().trim().min(1).optional(),
    senderName: z.string().trim().min(1).optional(),
    messageId: z.string().trim().min(1).optional(),
    timestamp: z.number().int().nonnegative().optional(),
  })
  .strict();

function writeJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function extractRobotSecret(req: IncomingMessage): string {
  const authHeader = Array.isArray(req.headers.authorization)
    ? (req.headers.authorization[0] ?? "")
    : (req.headers.authorization ?? "");
  if (/^bearer\s+/iu.test(authHeader)) {
    return authHeader.replace(/^bearer\s+/iu, "").trim();
  }
  const robotSecret = req.headers["x-openclaw-robot-secret"];
  return Array.isArray(robotSecret) ? (robotSecret[0] ?? "").trim() : (robotSecret ?? "").trim();
}

function resolveRobotWebhookTarget(
  req: IncomingMessage,
  targets: RobotWebhookTarget[],
): RobotWebhookTarget | null {
  const presentedSecret = extractRobotSecret(req);
  if (!presentedSecret) {
    return null;
  }
  return (
    targets.find(
      (target) =>
        target.account.webhookSecret &&
        safeEqualSecret(target.account.webhookSecret, presentedSecret),
    ) ?? null
  );
}

async function dispatchRobotInboundText(params: {
  target: RobotWebhookTarget;
  body: z.infer<typeof robotInboundBodySchema>;
}) {
  const runtime = getRobotRuntime();
  const { account, config } = params.target;
  const senderId = params.body.senderId ?? "robot";
  const messageId = params.body.messageId ?? randomUUID();
  const timestamp = params.body.timestamp ?? Date.now();
  const { route, buildEnvelope } = resolveInboundRouteEnvelopeBuilderWithRuntime({
    cfg: config as OpenClawConfig,
    channel: ROBOT_CHANNEL_ID,
    accountId: account.accountId,
    peer: {
      kind: "direct",
      id: senderId,
    },
    runtime: runtime.channel,
    sessionStore: config.session?.store,
  });
  const access = await resolveStableChannelMessageIngress({
    channelId: ROBOT_CHANNEL_ID,
    accountId: account.accountId,
    identity: { key: "sender", entryIdPrefix: "robot-entry" },
    subject: { stableId: senderId },
    conversation: {
      kind: "direct",
      id: senderId,
    },
    dmPolicy: "open",
    allowFrom: account.config.allowFrom,
  });
  if (access.ingress.admission !== "dispatch") {
    return { dispatched: false as const };
  }

  const { storePath, body } = buildEnvelope({
    channel: "Robot",
    from: params.body.senderName ?? senderId,
    timestamp,
    body: params.body.text,
  });
  const ctxPayload = runtime.channel.reply.finalizeInboundContext({
    Body: body,
    BodyForAgent: params.body.text,
    RawBody: params.body.text,
    CommandBody: params.body.text,
    From: `robot:${senderId}`,
    To: `robot:${senderId}`,
    SessionKey: route.sessionKey,
    AccountId: route.accountId ?? account.accountId,
    ChatType: "direct",
    ConversationLabel: params.body.senderName ?? senderId,
    SenderName: params.body.senderName,
    SenderId: senderId,
    Provider: ROBOT_CHANNEL_ID,
    Surface: ROBOT_CHANNEL_ID,
    MessageSid: messageId,
    MessageSidFull: messageId,
    Timestamp: timestamp,
    OriginatingChannel: ROBOT_CHANNEL_ID,
    OriginatingTo: senderId,
    CommandAuthorized: true,
  });

  await runtime.channel.inbound.dispatchReply({
    cfg: config as OpenClawConfig,
    channel: ROBOT_CHANNEL_ID,
    accountId: account.accountId,
    agentId: route.agentId,
    routeSessionKey: route.sessionKey,
    storePath,
    ctxPayload,
    recordInboundSession: runtime.channel.session.recordInboundSession,
    dispatchReplyWithBufferedBlockDispatcher:
      runtime.channel.reply.dispatchReplyWithBufferedBlockDispatcher,
    delivery: {
      deliver: async (payload) => {
        const text =
          payload && typeof payload === "object" && "text" in payload
            ? ((payload as { text?: string }).text ?? "")
            : "";
        if (!text.trim()) {
          return;
        }
        await sendRobotText({
          cfg: config,
          accountId: account.accountId,
          to: senderId,
          text,
          replyToId: messageId,
        });
      },
      onError: (error) => {
        throw error instanceof Error ? error : new Error(`robot dispatch failed: ${String(error)}`);
      },
    },
    replyPipeline: {},
    record: {
      onRecordError: (error) => {
        throw error instanceof Error
          ? error
          : new Error(`robot session record failed: ${String(error)}`);
      },
    },
  });
  return { dispatched: true as const, messageId };
}

export function createRobotWebhookRequestHandler(): (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<boolean> {
  return async (req, res) =>
    await withResolvedWebhookRequestPipeline({
      req,
      res,
      targetsByPath: robotWebhookTargets,
      allowMethods: ["POST"],
      requireJsonContentType: true,
      rateLimiter: robotWebhookRateLimiter,
      rateLimitKey: (() => {
        const clientIp =
          resolveRequestClientIp(req, undefined, false) ?? req.socket.remoteAddress ?? "unknown";
        return `${new URL(req.url ?? "/", "http://localhost").pathname}:${clientIp}`;
      })(),
      handle: async ({ targets }) => {
        const target = resolveRobotWebhookTarget(req, targets);
        if (!target) {
          writeJson(res, 401, {
            ok: false,
            code: "unauthorized",
            error: "invalid robot webhook secret",
          });
          return true;
        }

        const body = await readJsonWebhookBodyOrReject({
          req,
          res,
          maxBytes: 64 * 1024,
          timeoutMs: 15_000,
          emptyObjectOnEmpty: false,
          invalidJsonMessage: "invalid request body",
        });
        if (!body.ok) {
          return true;
        }
        const parsed = robotInboundBodySchema.safeParse(body.value);
        if (!parsed.success) {
          writeJson(res, 400, {
            ok: false,
            code: "invalid_request",
            error: parsed.error.issues[0]?.message ?? "invalid request",
          });
          return true;
        }

        const result = await dispatchRobotInboundText({
          target,
          body: parsed.data,
        });
        writeJson(res, 200, {
          ok: true,
          ...result,
        });
        return true;
      },
    });
}

export function registerRobotHttpRoutes(api: OpenClawPluginApi): void {
  const accounts = listEnabledRobotAccounts(api.config as CoreConfig).filter(
    (account) => account.webhookSecret,
  );
  if (accounts.length === 0) {
    return;
  }
  const handler = createRobotWebhookRequestHandler();
  for (const account of accounts) {
    const targets = robotWebhookTargets.get(account.webhookPath) ?? [];
    robotWebhookTargets.set(account.webhookPath, [
      ...targets.filter((target) => target.account.accountId !== account.accountId),
      {
        account,
        config: api.config as CoreConfig,
      },
    ]);
    api.registerHttpRoute({
      path: account.webhookPath,
      auth: "plugin",
      match: "exact",
      replaceExisting: true,
      handler,
    });
    api.logger.info?.(
      `[robot] registered text webhook ${account.webhookPath} for account ${account.accountId}`,
    );
  }
}
