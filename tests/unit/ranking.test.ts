import { DatabaseSync } from "node:sqlite";
import { it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { ranking, since } from "../../worker/leader";
import { rules, C } from "../../shared/engine";
it("filters by scenario, completion, timestamp and owner with stable ties", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("migrations/0001.sql", "utf8"));
  db.exec("INSERT INTO players VALUES('a'),('b')");
  const insert = db.prepare(
    "INSERT INTO games(id,owner,name,scenario,score,finished) VALUES(?,?,'Sam',?,?,?)",
  );
  insert.run("1", "a", "v", 80, 999);
  insert.run("2", "a", "v", 40, 1000);
  insert.run("3", "b", "v", 40, 2000);
  insert.run("4", "a", "v", 10, 3000);
  insert.run("5", "b", "old", 100, 4000);
  insert.run("6", "b", "v", 100, null);
  const rows = (hour: boolean) =>
    db.prepare(ranking).all("v", since(hour, 3601000), "a");
  expect(rows(true)).toEqual([
    { name: "Sam", rank: 1, score: 40, mine: 1 },
    { name: "Sam", rank: 2, score: 40, mine: 0 },
  ]);
  expect(rows(false).map((r) => r.score)).toEqual([80, 40]);
});
const file = "analysis/private/solution.json";
it.runIf(existsSync(file))("replays the solver plan", () => {
  const data = JSON.parse(readFileSync(file, "utf8"));
  expect(data.plan).toHaveLength(C.periods);
  expect(rules.replay(data.plan).score).toBe(data.score);
});
