import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { rules, C, type Plan } from "../shared/engine.ts";
const file = "analysis/private/solution.json";
const result = JSON.parse(readFileSync(file, "utf8"));
const plan: Plan = result.plan;
assert.equal(result.scenarioVersion, C.scenarioVersion);
assert.equal(plan.length, C.periods);
assert.equal(rules.replay(plan).score, result.score);
assert.equal(new Set(plan.flat()).size, result.parcels);
assert.equal(plan.flat().length, result.harvests);
assert.deepEqual(
  plan.map(
    (_, t) =>
      rules.state(plan.slice(0, t + 1)).score -
      rules.state(plan.slice(0, t)).score,
  ),
  result.trees,
);
if (result.status === "OPTIMAL") assert.equal(result.bound, result.score);
const report = JSON.parse(readFileSync("analysis/balance.json", "utf8"))[0];
assert.deepEqual(report.forest, C.forest);
assert.equal(report.capacity, C.maxParcelsPerPeriod);
result.greedy = report.results[0].mean;
writeFileSync(file, JSON.stringify(result));
console.log(
  "Verified",
  result.status,
  result.score,
  "greedy gap",
  result.score - result.greedy,
);
