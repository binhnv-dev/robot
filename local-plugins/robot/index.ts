import { defineChannelPluginEntry } from "openclaw/plugin-sdk/channel-core";
import { setRobotRuntime } from "./api.js";
import { robotPlugin } from "./channel-plugin-api.js";
import { robotChannelConfigSchema } from "./src/config-schema.js";
import { registerRobotHttpRoutes } from "./src/http.js";

export default defineChannelPluginEntry({
  id: "robot",
  name: "Robot",
  description: "Robot text channel plugin",
  plugin: robotPlugin,
  configSchema: robotChannelConfigSchema,
  setRuntime: setRobotRuntime,
  registerFull: registerRobotHttpRoutes,
});
