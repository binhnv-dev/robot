export type RobotAccountConfig = {
  name?: string;
  enabled?: boolean;
  replyUrl?: string;
  webhookPath?: string;
  webhookSecret?: string;
  botUserId?: string;
  botDisplayName?: string;
  allowFrom?: Array<string | number>;
  defaultTo?: string;
};

type RobotConfig = RobotAccountConfig & {
  accounts?: Record<string, Partial<RobotAccountConfig>>;
  defaultAccount?: string;
};

export type CoreConfig = {
  channels?: {
    robot?: RobotConfig;
  };
  session?: {
    store?: string;
  };
  gateway?: {
    trustedProxies?: string[];
    allowRealIpFallback?: boolean;
  };
};

export type ResolvedRobotAccount = {
  accountId: string;
  enabled: boolean;
  configured: boolean;
  name?: string;
  replyUrl: string;
  webhookPath: string;
  webhookSecret: string;
  botUserId: string;
  botDisplayName: string;
  config: RobotAccountConfig;
};
