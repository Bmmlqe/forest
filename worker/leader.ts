export const ranking = `WITH eligible AS (
SELECT name,owner,score,finished,id,
row_number() OVER (PARTITION BY owner ORDER BY score DESC,finished,id) AS choice
FROM games WHERE scenario=? AND finished>=?
), ranked AS (
SELECT name,owner,score,row_number() OVER(ORDER BY score DESC,finished,id) AS rank
FROM eligible WHERE choice=1)
SELECT name,score,rank,owner=? AS mine FROM ranked ORDER BY rank`;
export const since = (hour: boolean, now: number) => (hour ? now - 3600000 : 0);
