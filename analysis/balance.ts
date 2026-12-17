import { C, engine, type Plan } from "../shared/engine.ts";
import { writeFileSync } from "node:fs";
let seed = 17;
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
function shuffle(row: number[]) {
  const copy = [...row];
  for (let i = row.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const strategies = [
  "greedy",
  "mature",
  "maximum count",
  "wait one",
  "random",
  "checkerboard",
  "lookahead",
];
function simulate(forest: number[], capacity: number | null, strategy: string) {
  const r = engine({ ...C, forest, maxParcelsPerPeriod: capacity });
  let plan: Plan = [],
    idle = 0,
    unavailable = 0;
  for (let t = 1; t <= C.periods; t++) {
    const s = r.state(plan);
    const open = forest.map((_, i) => i).filter((i) => !r.issue(s, [], i));
    idle += Number(!open.length);
    unavailable += s.cells.filter((c) => !c.age).length - open.length;
    const pick = (ids: number[]) => {
      const row: number[] = [];
      for (const i of ids) if (!r.issue(s, row, i)) row.push(i);
      return row;
    };
    const ordered = [...open].sort(
      (a, b) => s.cells[b].trees - s.cells[a].trees,
    );
    let row = pick(ordered);
    if (strategy === "mature")
      row = pick(ordered.filter((i) => s.cells[i].trees === C.maxTrees));
    if (strategy === "maximum count")
      for (let k = 0; k < 32; k++) {
        const other = pick(shuffle(open));
        if (other.length > row.length) row = other;
      }
    if (strategy === "wait one" && t === 1) row = [];
    if (strategy === "random")
      row = pick(shuffle(open).filter(() => rand() < 0.4));
    if (strategy === "checkerboard")
      row = pick(
        open.filter(
          (i) =>
            t ===
            ((Math.floor(i / C.columns) + (i % C.columns)) % 2
              ? C.periods
              : C.periods - C.greenUpDuration - 1),
        ),
      );
    if (strategy === "lookahead") {
      const early = C.periods - C.greenUpDuration - 1;
      // Preserve the final round for the complement of an early, high-value partition.
      if (t < early) row = [];
      else if (t === early) {
        let best = -1;
        for (let k = 0; k < 400; k++) {
          const pattern = Math.floor(rand() * 2 ** C.columns);
          const group = (i: number) =>
            ((pattern >> (i % C.columns)) ^ Math.floor(i / C.columns)) & 1;
          const left = k % 3 ? open.filter(group) : shuffle(open);
          const candidate = pick(left),
            rest = pick(open.filter((i) => !candidate.includes(i)));
          const worth =
            candidate.reduce((sum, i) => sum + s.cells[i].trees, 0) +
            rest.length * C.maxTrees;
          if (worth > best) {
            row = candidate;
            best = worth;
          }
        }
      } else if (t < C.periods) row = [];
    }
    plan.push(row);
  }
  return {
    score: r.state(plan).score,
    parcels: new Set(plan.flat()).size,
    harvests: plan.flat().length,
    blocked: unavailable / C.periods,
    idle,
  };
}
const boards = [C.forest, shuffle(C.forest), shuffle(C.forest), C.forest];
const report = boards.map((forest, index) => {
  const capacity = index === 3 ? 8 : C.maxParcelsPerPeriod;
  const results = strategies.map((strategy) => {
    const runs = Array.from(
      {
        length: ["maximum count", "random", "lookahead"].includes(strategy)
          ? 100
          : 1,
      },
      () => simulate(forest, capacity, strategy),
    );
    const mean = (key: keyof (typeof runs)[number]) =>
      +(runs.reduce((sum, r) => sum + r[key], 0) / runs.length).toFixed(2);
    return {
      strategy,
      mean: mean("score"),
      best: Math.max(...runs.map((r) => r.score)),
      worst: Math.min(...runs.map((r) => r.score)),
      parcels: mean("parcels"),
      harvests: mean("harvests"),
      blocked: mean("blocked"),
      idle: mean("idle"),
    };
  });
  console.table(results);
  return { forest, capacity, results };
});
writeFileSync("analysis/balance.json", JSON.stringify(report, null, 2));
