# OpenClaw Robot Plugin

Local development package for connecting a robot to OpenClaw over HTTP text.

## Build

Build JavaScript output before installing or packing:

```bash
npm install
npm run build
```

## Install Locally

From an OpenClaw checkout or installed OpenClaw host:

```bash
openclaw plugins install ./local-plugins/robot
openclaw plugins enable robot
```

If your config uses a restrictive plugin allowlist, add `robot` to `plugins.allow`.

## Configure

Add the robot channel config:

```json
{
  "channels": {
    "robot": {
      "enabled": true,
      "replyUrl": "http://ROBOT_IP:3000/openclaw/reply",
      "webhookPath": "/hooks/robot/text",
      "webhookSecret": "change-me",
      "allowFrom": ["*"]
    }
  }
}
```

Restart the OpenClaw Gateway after changing plugin or channel config.

## Send Text From Robot

```bash
curl -X POST http://localhost:18789/hooks/robot/text \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer change-me" \
  -d "{\"senderId\":\"robot-1\",\"senderName\":\"Robot\",\"text\":\"Xin chao OpenClaw\"}"
```

OpenClaw replies by POSTing JSON to `replyUrl`:

```json
{
  "id": "reply-message-id",
  "to": "robot-1",
  "text": "Reply text from OpenClaw",
  "senderId": "openclaw",
  "senderName": "OpenClaw Robot",
  "replyToId": "original-message-id"
}
```

## Development Notes

This package publishes JavaScript runtime entrypoints:

```json
{
  "openclaw": {
    "runtimeExtensions": ["./dist/index.js"]
  }
}
```

Run `npm pack --dry-run` before publishing to confirm only `dist`, `README.md`,
`package.json`, and `openclaw.plugin.json` are included.
