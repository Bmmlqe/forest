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
    [
      i - c.columns,
      i + c.columns,
      ...(i % c.columns ? [i - 1] : []),
      ...(i % c.columns < c.columns - 1 ? [i + 1] : []),
    ].filter((j) => c.forest[j] > 0),
  ),
) {
  const value = (i: number, t: number) =>
    Math.min(c.maxTrees, c.forest[i] + (t - 1) * c.growthPerPeriod);
  function state(plan: Plan) {
    const t = plan.length + 1,
      cut = c.forest.map(() => 0);
    let score = 0;
    plan.forEach((row, p) =>
      row.forEach((i) => {
        cut[i] = p + 1;
        score += value(i, p + 1);
      }),
    );
    const cells = c.forest.map((_, i) => ({
      trees: value(i, cut[i] || t),
      age: cut[i] ? t - cut[i] : 0,
      wait: Math.max(
        0,
        ...graph[i].map((j) =>
          cut[j] ? cut[j] + c.greenUpDuration + 1 - t : 0,
        ),
      ),
    }));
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
    if (cell.wait)
      return bad(
        cell.wait + s.t > c.periods
          ? "Unavailable for the rest of the game."
          : `Available in Year ${cell.wait + s.t}.`,
      );
    if (
      c.maxParcelsPerPeriod !== null &&
      selected.length >= c.maxParcelsPerPeriod
    )
      return bad("Year limit reached.");
    const group = new Set([i]);
    for (const k of group)
      for (const j of graph[k]) if (selected.includes(j)) group.add(j);
    if (group.size * c.parcelArea > c.maxConnectedArea)
      return bad(
        `Maximum ${Math.floor(c.maxConnectedArea / c.parcelArea)} connected parcels.`,
        [...group],
      );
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
        throw Error("Illegal year " + (k + 1));
    });
    return state(plan);
  }
  return { state, issue, validate, replay, value, graph };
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
