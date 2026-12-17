import { backup } from "../legacy";
import { current, nickname, type Plan } from "../shared/engine";
import { ranking, since } from "./leader";
interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  LEGACY_SOLUTION?: string;
  LIMIT: RateLimit;
  PRESENTER_KEY?: string;
  SOLUTION?: string;
}
type RecordRow = { name: string; score: number; rank: number; mine: number };
const fail = (status = 400) =>
  Response.json(
    { error: status },
    { status, headers: { "Cache-Control": "no-store" } },
  );
const digest = async (s: string) =>
  new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
  );
async function handle(req: Request, env: Env) {
  const url = new URL(req.url);
  if (["/legacy", "/presenter", "/score", "/score/"].includes(url.pathname)) {
    if (!["GET", "HEAD"].includes(req.method)) return fail(405);
    const home = await env.ASSETS.fetch(new URL("/", url));
    const page = new Response(req.method === "HEAD" ? null : home.body, home);
    page.headers.set("X-Robots-Tag", "noindex, nofollow");
    page.headers.set("Cache-Control", "no-store");
    return page;
  }
  const legacy = url.pathname.startsWith("/api/legacy/");
  const path = legacy
    ? url.pathname.replace("/api/legacy/", "/api/")
    : url.pathname;
  const { C, rules } = legacy ? backup : current;
  const post = req.method === "POST";
  if (!post && req.method !== "GET") return fail(405);
  if (req.headers.has("origin") && req.headers.get("origin") !== url.origin)
    return fail(403);
  const cookie = req.headers
    .get("Cookie")
    ?.match(/(?:^|; *)__Host-forest=([a-f0-9-]{36})(?:;|$)/)?.[1];
  const ip = req.headers.get("CF-Connecting-IP") || "local";
  const key =
    path === "/api/presenter" ? "auth:" + ip : cookie || "start:" + ip;
  if (!(await env.LIMIT.limit({ key })).success) return fail(429);
  let body: Record<string, unknown> = {};
  if (post) {
    if (
      !req.headers.get("Content-Type")?.startsWith("application/json") ||
      !req.headers.has("content-length") ||
      Number(req.headers.get("content-length")) > 2048
    )
      return fail(400);
    try {
      body = await req.json();
      if (!body || typeof body !== "object") return fail();
    } catch {
      return fail();
    }
  }
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const ok = (data: unknown) => Response.json(data, { headers });
  const db = env.DB,
    version = C.scenarioVersion;
  const leaders = async (hour: boolean) =>
    (
      await db
        .prepare(ranking)
        .bind(version, since(hour, Date.now()), cookie || "")
        .all<RecordRow>()
    ).results;
  if (path === "/api/leaderboard" && !post) {
    const rows = await leaders(url.searchParams.get("window") !== "all");
    const limit = Math.min(
      Math.max(1, Number(url.searchParams.get("limit")) || 20),
      1000,
    );
    return ok({
      rows: rows.slice(0, limit),
      more: rows.length > limit,
      own: rows.find((r) => r.mine),
    });
  }
  if (path === "/api/presenter" && post) {
    if (
      !env.PRESENTER_KEY ||
      typeof body.key !== "string" ||
      !(
        crypto.subtle as SubtleCrypto & {
          timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
        }
      ).timingSafeEqual(await digest(body.key), await digest(env.PRESENTER_KEY))
    )
      return fail(403);
    const stored = legacy ? env.LEGACY_SOLUTION : env.SOLUTION;
    if (!stored) return fail(404);
    const solution = JSON.parse(stored);
    if (
      solution.scenarioVersion !== version ||
      solution.plan.length !== C.periods ||
      rules.replay(solution.plan).score !== solution.score
    )
      return fail(409);
    const rows = await leaders(true);
    return ok({
      ...solution,
      best: rows[0]?.score ?? null,
      average: rows.length
        ? rows.reduce((s, r) => s + r.score, 0) / rows.length
        : null,
    });
  }
  if (path === "/api/games" && post) {
    const name = nickname(body.name);
    if (!name) return fail();
    const owner =
      cookie &&
      (await db
        .prepare("SELECT id FROM players WHERE id=?")
        .bind(cookie)
        .first())
        ? cookie
        : crypto.randomUUID();
    const id = crypto.randomUUID();
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO players VALUES(?)").bind(owner),
      db
        .prepare("INSERT INTO games(id,owner,name,scenario) VALUES(?,?,?,?)")
        .bind(id, owner, name, version),
    ]);
    headers.set(
      "Set-Cookie",
      `__Host-forest=${owner}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`,
    );
    return ok({
      id,
      name,
      plan: [],
      forest: C.forest,
      scenarioVersion: version,
      score: 0,
    });
  }
  const match = path.match(
    /^\/api\/games\/([a-f0-9-]{36})(?:\/(periods|replay))?$/,
  );
  if (!match || post !== (match[2] === "periods")) return fail(404);
  if (!cookie) return fail(403);
  const id = match[1];
  const read = () =>
    db
      .prepare(
        "SELECT name,plan FROM games WHERE id=? AND owner=? AND scenario=?",
      )
      .bind(id, cookie, version)
      .first<{ plan: string; name: string }>();
  const game = await read();
  if (!game) return fail(404);
  let plan: Plan = JSON.parse(game.plan);
  if (post) {
    const { period, row } = body;
    if (
      typeof period !== "number" ||
      !Number.isInteger(period) ||
      period < 1 ||
      period > C.periods ||
      !Array.isArray(row)
    )
      return fail();
    if (period === plan.length + 1) {
      if (!rules.validate(plan, row)) return fail(422);
      plan.push(row);
      // Keep replays at the full horizon even if the last parcel was cut early.
      while (plan.length < C.periods && rules.exhausted(rules.state(plan), []))
        plan.push([]);
      const result = await db
        .prepare(
          "UPDATE games SET plan=?,score=?,finished=? WHERE id=? AND owner=? AND plan=? AND finished IS NULL",
        )
        .bind(
          JSON.stringify(plan),
          rules.state(plan).score,
          plan.length === C.periods ? Date.now() : null,
          id,
          cookie,
          game.plan,
        )
        .run();
      if (!result.meta.changes) plan = JSON.parse((await read())!.plan);
    }
    if (JSON.stringify(plan[period - 1]) !== JSON.stringify(row))
      return fail(409);
  }
  return ok({
    id,
    name: game.name,
    plan,
    score: rules.state(plan).score,
    scenarioVersion: version,
  });
}
export default {
  async fetch(req: Request, env: Env) {
    try {
      return await handle(req, env);
    } catch (e) {
      console.error(e instanceof Error ? e.name : "Request failed");
      return fail(500);
    }
  },
};
