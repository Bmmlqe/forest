import { it, expect } from "vitest";
import {
  C,
  rules as r,
  engine,
  toggle,
  undo,
  nickname,
} from "../../shared/engine";
const w = C.columns;
for (const row of [
  [0],
  [0, 1],
  [0, w],
  [0, w + 1],
  [w - 1, w, w + 1],
  [0, 1, 3, 4, 2 * w, 2 * w + 1, 2 * w + 4, 2 * w + 5],
  [],
])
  it("accept " + row, () => expect(r.validate([], row)).toBe(true));
for (const row of [
  [0, w + 1, 2 * w + 2],
  [0, w + 1, w + 2],
  [0, 2, w + 1],
  [0, 0],
  [C.forest.length],
  [-1],
  [1.2],
  ["0"],
  [0, 1, 2],
  [0, w, 2 * w],
  [0, 1, w],
  [0, 1, 3, 4, 2],
])
  it("reject " + row, () => expect(r.validate([], row)).toBe(false));
it("uses the original grid and all 156 undirected edges", () => {
  expect(C.periods).toBe(3);
  expect(C.forest).toHaveLength(49);
  expect(r.graph.flat()).toHaveLength(312);
  expect(C.forest.reduce((sum, n) => sum + Math.min(n + 2, 5), 0)).toBe(215);
});
it("allows neighbors of earlier pairs, even diagonally, without a delay", () => {
  expect(r.validate([[0, 1]], [w, w + 1])).toBe(true);
  expect(r.validate([[0, 1]], [2, 3])).toBe(true);
  expect(r.validate([[0, 1]], [2, 3, 4])).toBe(false);
  expect(r.validate([[0, 1]], [w + 1, 2 * w + 2])).toBe(true);
});
it("keeps earlier cuts cleared without stunting uncut growth", () => {
  expect(r.state([[1, 2]]).cells[3].trees).toBe(2);
  expect(r.state([[1, 2], []]).cells[2]).toEqual({ age: 2, trees: 2 });
  expect(r.validate([[1, 2]], [1])).toBe(false);
  expect(r.validate([[1, 2], []], [2])).toBe(false);
  expect(
    r.replay([
      [0, 1],
      [2, 3],
      [4, 5],
    ]).score,
  ).toBe(24);
});
it("grows from one and four and caps at five", () => {
  for (const n of [1, 4, 5]) {
    const i = C.forest.indexOf(n);
    expect(r.state([[r.graph[i][0]]]).cells[i].trees).toBe(Math.min(n + 1, 5));
  }
});
it("score and horizon", () => {
  const plan = [[0], [], [1]];
  expect(r.replay(plan).score).toBe(C.forest[0] + Math.min(5, C.forest[1] + 2));
  expect(r.validate(plan, [])).toBe(false);
});
it("capacity", () =>
  expect(engine({ ...C, maxParcelsPerPeriod: 1 }).validate([], [0, 3])).toBe(
    false,
  ));
it("selection history", () => {
  const h = toggle(toggle([], 3), 3);
  expect(h.at(-1)).toEqual([]);
  expect(undo(h)).toEqual([[3]]);
  expect(undo(undo(h))).toEqual([]);
});
it("names", () => {
  expect(nickname("  Léa ")).toBe("Léa");
  for (const n of ["a", "x".repeat(21), "<img>", null])
    expect(nickname(n)).toBe("");
});

it("distinguishes a blocked period from a completed game", () => {
  const row = [
    0, 1, 3, 4, 6, 13, 14, 15, 17, 18, 27, 28, 29, 31, 32, 34, 42, 43, 45, 46,
    48,
  ];
  expect(r.validate([], row)).toBe(true);
  expect(r.exhausted(r.state([]), row)).toBe(false);
  expect(r.exhausted(r.state([[]]), row)).toBe(false);
  expect(r.exhausted(r.state([[], []]), row.slice(0, -1))).toBe(false);
  expect(r.exhausted(r.state([[], []]), row)).toBe(true);
});
it("ends early when every parcel is harvested", () => {
  const small = engine({ ...C, forest: [1, 3], rows: 1, columns: 2 });
  expect(small.exhausted(small.state([]), [0, 1])).toBe(true);
  expect(small.exhausted(small.state([[0]]), [1])).toBe(true);
  expect(small.exhausted(small.state([[0], [1]]), [])).toBe(true);
});
