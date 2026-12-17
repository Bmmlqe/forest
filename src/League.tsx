import { rules, gameURL } from "./scenario";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "./api";
import { Board, Icon, Score } from "./Forest";
import { type Plan, type Game } from "../shared/engine";
type Entry = { name: string; score: number; rank: number; mine: number };
type List = { rows: Entry[]; own?: Entry; more: boolean };
function loadList(range: string, limit = 20) {
  return api<List>(`leaderboard?window=${range}&limit=${limit}`);
}
export function Ranks() {
  const [data, set] = useState<List[]>(),
    [failed, error] = useState(false);
  function refresh() {
    error(false);
    Promise.all(["hour", "all"].map((w) => loadList(w, 1)))
      .then(set)
      .catch(() => error(true));
  }
  useEffect(refresh, []);
  return failed ? (
    <button className="plain" onClick={refresh}>
      Retry rankings
    </button>
  ) : (
    <div className="ranks">
      {["Last hour", "All time"].map((w, i) => (
        <div key={w}>
          <strong>{data?.[i].own ? "#" + data[i].own!.rank : "—"}</strong>
          {w}
        </div>
      ))}
    </div>
  );
}
type Back = { back: () => void };
export function Leaderboard({
  back,
  play,
  game,
}: Back & { play: () => void; game?: Game }) {
  const [range, choose] = useState("hour"),
    [limit, more] = useState(20),
    [screen, project] = useState(false),
    [full, setFull] = useState(false);
  const [list, update] = useState<List>(),
    [failed, error] = useState(false),
    [reload, retry] = useState(0);
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    let live = true,
      pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const data = await loadList(range, screen ? 10 : limit);
        if (live) {
          update(data);
          error(false);
        }
      } catch {
        if (live) error(true);
      } finally {
        pending = false;
      }
    }
    refresh();
    const id = setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [range, limit, screen, reload]);
  const rows = list?.rows.slice(0, screen ? 10 : limit) ?? [];
  if (!screen && list?.own && list.own.rank > limit) rows.push(list.own);
  return (
    <section className={screen ? "league projection" : "league"}>
      <div>
        <header>
          <button
            className="plain"
            onClick={() => {
              if (full) void document.exitFullscreen();
              screen ? project(false) : back();
            }}
          >
            ‹ Back
          </button>
          {screen ? (
            document.fullscreenEnabled && (
              <button
                className="plain"
                onClick={() =>
                  full
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                }
              >
                {full ? "Exit fullscreen" : "Fullscreen"}
              </button>
            )
          ) : (
            <button className="plain" onClick={() => project(true)}>
              Present
            </button>
          )}
          <button
            className="plain"
            aria-label="Refresh"
            onClick={() => retry((r) => r + 1)}
          >
            <Icon id="refresh" />
          </button>
        </header>
        <h2>Leaderboard</h2>
        <div className="tabs">
          {["hour", "all"].map((w) => (
            <button
              key={w}
              aria-pressed={range === w}
              onClick={() => {
                if (range !== w) {
                  update(undefined);
                  choose(w);
                  more(20);
                }
              }}
            >
              {w === "hour" ? "Last hour" : "All time"}
            </button>
          ))}
        </div>
        {failed && <p>Connection lost. Try again.</p>}
        {!failed && !rows.length && (
          <p>{list ? "No scores yet." : "Loading…"}</p>
        )}
        {rows.map((r) => (
          <div key={r.rank} className={"entry " + (r.mine ? "mine" : "")}>
            <b data-rank={r.rank}>{r.rank}</b>
            <span>{r.name}</span>
            <Score n={r.score} />
          </div>
        ))}
        {!screen && list?.more && (
          <button className="plain" onClick={() => more(limit + 20)}>
            Load more
          </button>
        )}
      </div>
      {screen ? (
        <aside>
          <QRCodeSVG
            value={gameURL}
            size={320}
            marginSize={4}
            title="Scan to play"
          />
          <h3>Scan to play</h3>
        </aside>
      ) : (
        <button className="sticky" onClick={play}>
          Play
        </button>
      )}
    </section>
  );
}
export function Replay({
  plan,
  back,
  auto = false,
}: Back & { plan: Plan; auto?: boolean }) {
  const [p, go] = useState(0),
    [running, run] = useState(auto);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => go((i) => (i + 1) % plan.length), 3000);
    return () => clearInterval(id);
  }, [running, plan]);
  const prev = plan.slice(0, p),
    total = rules.state(plan.slice(0, p + 1)).score;
  return (
    <section className="play replay">
      <header>
        Period {p + 1} of {plan.length}
        <Score n={total} />
      </header>
      <Board plan={prev} row={plan[p]} />
      <footer>
        <button
          className="soft"
          aria-label="Previous period"
          disabled={!p}
          onClick={() => {
            run(false);
            go(p - 1);
          }}
        >
          ←
        </button>
        <span>+{total - rules.state(prev).score} trees</span>
        <button
          aria-label="Next period"
          disabled={p === plan.length - 1}
          onClick={() => {
            run(false);
            go(p + 1);
          }}
        >
          →
        </button>
      </footer>
      <footer>
        {auto && (
          <button className="plain" onClick={() => run(!running)}>
            {running ? "Pause" : "Animate"}
          </button>
        )}
        <button className="plain" onClick={back}>
          {auto ? "Close" : "Back to results"}
        </button>
      </footer>
    </section>
  );
}
type Solution = {
  best: number | null;
  average: number | null;
  greedy: number;
  score: number;
  status: string;
  plan: Plan;
};
export function Presenter() {
  const [data, set] = useState<Solution>(),
    [failed, error] = useState(false);
  return data ? (
    <div className="projection">
      <div>
        <h2>
          {data.status === "OPTIMAL"
            ? "Optimal solution"
            : "Best known solution"}
        </h2>
        <h3>Last hour</h3>
        {Object.entries({
          "Class best": data.best,
          "Class average": data.average?.toFixed(1),
          Greedy: data.greedy,
          Solver: data.score,
          "Solver − best": data.best === null ? null : data.score - data.best,
        }).map(([label, n]) => (
          <div className="entry" key={label}>
            {label}
            <b>{n ?? "—"}</b>
          </div>
        ))}
      </div>
      <Replay plan={data.plan} auto back={() => set(undefined)} />
    </div>
  ) : (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          set(
            await api<Solution>("presenter", {
              key: new FormData(e.currentTarget).get("key"),
            }),
          );
        } catch {
          error(true);
        }
      }}
    >
      <h2>Presenter</h2>
      <label>
        <input
          required
          name="key"
          type="password"
          placeholder="Presenter key"
          aria-label="Presenter key"
        />
      </label>
      <button>Open solution</button>
      {failed && <p>Check your key or connection.</p>}
    </form>
  );
}
