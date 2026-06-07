import { createPluginRuntimeStore } from "openclaw/plugin-sdk/runtime-store";
import type { PluginRuntime } from "../runtime-api.js";

const { setRuntime: setRobotRuntime, getRuntime: getRobotRuntime } =
  createPluginRuntimeStore<PluginRuntime>({
    pluginId: "robot",
    errorMessage: "Robot runtime not initialized",
  });

export { getRobotRuntime, setRobotRuntime };
