import {
  buildChannelOutboundSessionRoute,
  stripChannelTargetPrefix,
  stripTargetKindPrefix,
  type ChannelOutboundSessionRouteParams,
} from "../runtime-api.js";

export function normalizeRobotTarget(raw: string): string {
  const withoutChannel = stripChannelTargetPrefix(raw, "robot", "bot");
  return stripTargetKindPrefix(withoutChannel) || withoutChannel.trim();
}

export function resolveRobotOutboundSessionRoute(params: ChannelOutboundSessionRouteParams) {
  const peerId = normalizeRobotTarget(params.target);
  if (!peerId) {
    return null;
  }
  return buildChannelOutboundSessionRoute({
    cfg: params.cfg,
    agentId: params.agentId,
    channel: "robot",
    accountId: params.accountId,
    peer: {
      kind: "direct",
      id: peerId,
    },
    chatType: "direct",
    from: `robot:${params.accountId ?? "default"}`,
    to: `robot:${peerId}`,
  });
}
