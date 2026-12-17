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
  [0, w + 1, 2 * w + 2],
  [0, 1, 3, 4, 2 * w, 2 * w + 1, 2 * w + 4, 2 * w + 5],
  [],
])
  it("accept " + row, () => expect(r.validate([], row)).toBe(true));
for (const row of [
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
it("allows a neighboring cut the next year but never a repeat", () => {
  for (let t = 2; t <= C.periods; t++) {
    const plan = [[0], ...Array(t - 2).fill([])];
    expect(r.validate(plan, [1])).toBe(true);
    expect(r.validate(plan, [0])).toBe(false);
    expect(r.validate(plan, [w + 1])).toBe(true);
  }
  expect(r.replay([[0], [1], [2]]).score).toBe(5 + 5 + 4);
});
it("counts the entire group of stumps across consecutive years", () => {
  expect(r.validate([[0, 1]], [2])).toBe(false);
  expect(r.validate([[0, 1]], [w])).toBe(false);
  expect(r.validate([[0]], [1, w])).toBe(false);
  expect(r.validate([[0, 2]], [1])).toBe(false);
  expect(r.validate([[0, 2]], [w, w + 2])).toBe(true);
  expect(r.validate([[0, 1], []], [2])).toBe(true);
  expect(r.issue(r.state([[0]]), [1], w)?.ids.sort()).toEqual([0, 1, w]);
});
it("grows even when a pair of stumps blocks the parcel", () => {
  const s = r.replay([[1, 2]]);
  expect(r.validate([[1, 2]], [3])).toBe(false);
  expect(s.cells[3].trees).toBe(2);
});
it("grows from one and four and caps at five", () => {
  for (const n of [1, 4, 5]) {
    const i = C.forest.indexOf(n);
    expect(r.state([[r.graph[i][0]]]).cells[i].trees).toBe(Math.min(n + 1, 5));
  }
});
it("score and horizon", () => {
  const plan = [[0], [], [], [1], [], [], []];
  expect(r.replay(plan).score).toBe(C.forest[0] + Math.min(5, C.forest[1] + 3));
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

it("keeps the cut count when stumps become saplings", () => {
  const i = C.forest.indexOf(1);
  for (const plan of [[[i]], [[i], []]])
    expect(r.replay(plan).cells[i].trees).toBe(1);
});
it("counts only last year's stumps in the final year", () => {
  expect(r.validate([[], [], [], [], [0, 1], []], [2])).toBe(true);
  expect(r.validate([[], [], [], [], [], [0, 1]], [2])).toBe(false);
});
