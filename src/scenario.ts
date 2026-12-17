import { current } from "../shared/engine";
import { backup } from "../legacy";

const legacy = location.pathname === "/legacy";
export const { C, rules } = legacy ? backup : current;
export const apiRoot = legacy ? "/api/legacy/" : "/api/";
export const gameURL = location.origin + (legacy ? "/legacy" : "/");
export const presenting =
  location.pathname === "/presenter" ||
  (legacy && location.hash === "#presenter");

// Existing browser drafts and IDs still belong to the seven-period game.
export function storageKey(key: string) {
  return legacy || key === "name" ? key : C.scenarioVersion + ":" + key;
}
