import config from "./config.json" with { type: "json" };
import { engine } from "../shared/engine.ts";

// Frozen seven-period rules and database namespace used before the switch.
export const backup = { C: config, rules: engine(config) };
