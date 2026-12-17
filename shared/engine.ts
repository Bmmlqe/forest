import config from "./config.json" with { type: "json" };
export const C = {
  ...config,
  reharvestAfter: config.reharvestAfter as number | null,
  maxParcelsPerPeriod: config.maxParcelsPerPeriod as number | null,
};
export type Plan = number[][];
export type Game = { id: string; name: string; plan: Plan };
export function nickname(raw: unknown) {
  const name = typeof raw === "string" ? raw.trim().normalize("NFC") : "";
  return /^[\p{L}\p{M}\p{N} ._’'-]{2,20}$/u.test(name) ? name : "";
}
export function engine(
  c = C,
  graph = c.forest.map((_, i) =>
    c.forest.flatMap((trees, j) => {
      const dx = Math.abs((i % c.columns) - (j % c.columns));
      const dy = Math.abs(
        Math.floor(i / c.columns) - Math.floor(j / c.columns),
      );
      const distance = c.includeDiagonals ? Math.max(dx, dy) : dx + dy;
      return trees && distance === 1 ? [j] : [];
    }),
  ),
) {
  const delay = c.reharvestAfter ?? Infinity;
  function value(i: number, t: number, lastCut: number) {
    const start = lastCut ? 1 : c.forest[i];
    const periods = lastCut ? Math.max(0, t - lastCut - delay) : t - 1;
    return Math.min(c.maxTrees, start + periods * c.growthPerPeriod);
  }
  function state(plan: Plan) {
    const t = plan.length + 1;
    const cut = c.forest.map(() => 0);
    const stumps = c.forest.map(() => 0);
    let score = 0;
    plan.forEach((row, p) =>
      row.forEach((i) => {
        stumps[i] = value(i, p + 1, cut[i]);
        score += stumps[i];
        cut[i] = p + 1;
      }),
    );
    const cells = c.forest.map((_, i) => {
      const elapsed = t - cut[i];
      const age = cut[i] && elapsed < delay ? elapsed : 0;
      const trees =
        age && (c.reharvestAfter === null || age <= c.greenUpDuration)
          ? stumps[i]
          : value(i, t, cut[i]);
      return { trees, age };
    });
    return { cells, t, score };
  }
  function issue(s: ReturnType<typeof state>, selected: number[], i: number) {
    const cell = s.cells[i],
      bad = (message: string, ids = [i]) => ({ message, ids });
    if (
      !Number.isInteger(i) ||
      !c.forest[i] ||
      s.t > c.periods ||
      selected.includes(i)
    )
      return bad("Invalid selection.");
    if (cell.age) {
      if (c.reharvestAfter === null) return bad("Already harvested.");
      const ready = s.t - cell.age + delay;
      return bad(
        ready > c.periods
          ? "Unavailable for the rest of the game."
          : `Ready in Period ${ready}.`,
      );
    }
    if (
      c.maxParcelsPerPeriod !== null &&
      selected.length >= c.maxParcelsPerPeriod
    )
      return bad("Period limit reached.");
    // A zero green-up duration limits connectivity to this period alone.
    const group = new Set([i]);
    for (const k of group)
      for (const j of graph[k]) {
        const age = s.cells[j].age;
        if (selected.includes(j) || (age > 0 && age <= c.greenUpDuration))
          group.add(j);
      }
    if (group.size * c.parcelArea > c.maxConnectedArea)
      return bad(
        `Maximum ${Math.floor(c.maxConnectedArea / c.parcelArea)} connected parcels.`,
        [...group],
      );
  }
  // In the public game a new period clears adjacency constraints. Before the last period,
  // any uncut parcel can therefore still be taken later.
  function exhausted(s: ReturnType<typeof state>, selected: number[]) {
    // The seven-period game keeps its original manual confirmation.
    if (c.reharvestAfter !== null) return false;
    if (s.t < c.periods)
      return !s.cells.some(
        (cell, i) => c.forest[i] && !cell.age && !selected.includes(i),
      );
    return !s.cells.some((_, i) => !issue(s, selected, i));
  }
  function validate(plan: Plan, row: unknown): row is number[] {
    if (
      !Array.isArray(row) ||
      row.length > c.forest.length ||
      plan.length >= c.periods
    )
      return false;
    const s = state(plan);
    return row.every((i, k) => !issue(s, row.slice(0, k), i));
  }
  function replay(plan: Plan) {
    plan.forEach((row, k) => {
      if (!validate(plan.slice(0, k), row))
        throw Error("Illegal period " + (k + 1));
    });
    return state(plan);
  }
  return { state, issue, exhausted, validate, replay, graph };
}
export const rules = engine();
export const current = { C, rules };
export const toggle = (history: Plan, i: number) => {
  const last = history.at(-1) ?? [];
  return [
    ...history,
    last.includes(i) ? last.filter((j) => j !== i) : [...last, i],
  ];
};
export const undo = (history: Plan) => history.slice(0, -1);
