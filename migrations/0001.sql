CREATE TABLE players(id TEXT PRIMARY KEY);
CREATE TABLE games(
 id TEXT PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES players(id),
 name TEXT NOT NULL,
 scenario TEXT NOT NULL,
 plan TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(plan)),
 score INTEGER NOT NULL DEFAULT 0,
 finished INTEGER
);
CREATE INDEX recent ON games(scenario,finished) WHERE finished IS NOT NULL;
CREATE INDEX personal ON games(scenario,owner,score DESC,finished,id) WHERE finished IS NOT NULL;
