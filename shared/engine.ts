import config from "./config.json" with { type: "json" };
export const C = {
  ...config,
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
  function state(plan: Plan) {
    const t = plan.length + 1;
    const cut = c.forest.map(() => 0);
    plan.forEach((row, p) =>
      row.forEach((i) => {
        cut[i] = p + 1;
      }),
    );
    let score = 0;
    const cells = c.forest.map((initial, i) => {
      const trees = Math.min(
        c.maxTrees,
        initial + ((cut[i] || t) - 1) * c.growthPerPeriod,
      );
      if (cut[i]) score += trees;
      return { trees, age: cut[i] ? t - cut[i] : 0 };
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
    if (cell.age) return bad("Already harvested.");
    if (
      c.maxParcelsPerPeriod !== null &&
      selected.length >= c.maxParcelsPerPeriod
    )
      return bad("Period limit reached.");
    const group = new Set([i]);
    for (const k of group)
      for (const j of graph[k]) if (selected.includes(j)) group.add(j);
    if (group.size * c.parcelArea > c.maxConnectedArea)
      return bad(
        `Maximum ${Math.floor(c.maxConnectedArea / c.parcelArea)} connected parcels.`,
        [...group],
      );
  }
  // A new period clears adjacency constraints. Before the last period,
  // any uncut parcel can therefore still be taken later.
  function exhausted(s: ReturnType<typeof state>, selected: number[]) {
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
export const toggle = (history: Plan, i: number) => {
  const last = history.at(-1) ?? [];
  return [
    ...history,
    last.includes(i) ? last.filter((j) => j !== i) : [...last, i],
  ];
};
export const undo = (history: Plan) => history.slice(0, -1);
