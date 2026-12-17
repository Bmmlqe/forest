import { C, rules, presenting, gameURL } from "./scenario";
import {
  useCallback,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { nickname, toggle, undo, type Game, type Plan } from "../shared/engine";
import { Board, Help, Icon, Modal, Pine, Score } from "./Forest";
import { api, save, load } from "./api";
import { Leaderboard, Replay, Presenter, Ranks } from "./League";
import "./style.css";

const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function App() {
  const [game, setGame] = useState<Game>(),
    [name, setName] = useState(load("name"));
  const [view, show] = useState(
    presenting ? "presenter" : load("game") ? "restore" : "home",
  );
  const [busy, setBusy] = useState(false),
    [ending, setEnding] = useState(false),
    [modal, setModal] = useState(""),
    [msg, say] = useState(""),
    [bad, flash] = useState<number[]>([]);
  const timer = useRef<number>(0),
    pulse = useRef<number>(0);
  const [history, historySet] = useState<Plan>([]);
  const plan = game?.plan ?? [],
    row = history.at(-1) ?? [],
    state = rules.state(plan),
    { score, t, cells } = state;
  const notify = useCallback((text: string, ids: number[] = []) => {
    clearTimeout(timer.current);
    clearTimeout(pulse.current);
    say(text);
    flash(ids);
    timer.current = window.setTimeout(() => say(""), 2050);
    pulse.current = window.setTimeout(() => flash([]), 300);
  }, []);
  function accept(g: Game) {
    save("game", g.id);
    setGame(g);
    show("game");
    setModal("");
    say("");
    let draft: Plan = [];
    try {
      const d = JSON.parse(load("draft"));
      if (
        d.id === g.id &&
        d.period === g.plan.length &&
        d.history.every((r: unknown) => rules.validate(g.plan, r))
      )
        draft = d.history;
    } catch {}
    historySet(draft);
  }
  async function request(path: string, body?: unknown, automatic = false) {
    if (busy) return;
    setBusy(true);
    try {
      // Save immediately. Keep the final board visible while the request runs,
      // and only fade it out once we have a confirmed result.
      const saved = api<Game>("games" + path, body);
      if (automatic) {
        const [result] = await Promise.all([saved, pause(1750)]);
        setEnding(true);
        await pause(250);
        accept(result);
      } else {
        accept(await saved);
      }
    } catch (e) {
      if (e instanceof Error && ["403", "404"].includes(e.message)) {
        home();
        notify("Game unavailable. Start again.");
      } else if (e instanceof Error && e.message === "409") {
        show("restore");
        setModal("");
        notify("Game updated. Reload to continue.");
      } else notify("Connection lost. Try again.");
    } finally {
      setBusy(false);
    }
  }
  function restore() {
    void request("/" + load("game"));
  }
  useEffect(() => {
    if (view === "restore") restore();
  }, []);
  function home() {
    save("game", "");
    setEnding(false);
    setGame(undefined);
    show("home");
    setModal("");
  }
  const edit = useCallback(
    (next: Plan) => {
      say("");
      historySet(next);
      save(
        "draft",
        JSON.stringify({
          id: game?.id,
          period: game?.plan.length,
          history: next,
        }),
      );
    },
    [game],
  );
  const currentTap = useRef<(i: number) => void>(() => {});
  const tap = useCallback((i: number) => currentTap.current(i), []);
  useLayoutEffect(() => {
    currentTap.current = (i: number) => {
      if (busy || !game) return;
      const selected = history.at(-1) ?? [];
      const issue =
        !selected.includes(i) &&
        rules.issue(rules.state(game.plan), selected, i);
      if (issue) notify(issue.message, issue.ids);
      else edit(toggle(history, i));
    };
  }, [game, history, busy, notify, edit]);
  function submit(automatic = false) {
    setModal("");
    void request("/" + game!.id + "/periods", { period: t, row }, automatic);
  }
  const close = () => setModal("");
  const done = plan.length === C.periods;
  // Run once per edit or restored draft. A failed submission stays editable
  // and can be retried with Finish without an automatic retry loop.
  useEffect(() => {
    if (game && !done && rules.exhausted(state, row)) submit(true);
  }, [game, history]);
  return (
    <main className={ending ? "ending" : undefined}>
      {(view === "home" || (view === "game" && !done)) && (
        <button
          className="info plain"
          aria-label="How to play"
          disabled={busy && rules.exhausted(state, row)}
          onClick={() => setModal("help")}
        >
          <Icon id="info" />
        </button>
      )}
      {view === "home" ? (
        <form
          className="welcome"
          onSubmit={(e) => {
            e.preventDefault();
            const n = nickname(name);
            if (!n)
              return notify("Use 2–20 letters, numbers or simple punctuation.");
            save("name", n);
            void request("", { name: n });
          }}
        >
          <Pine hero />
          <h1>Harvest Scheduling</h1>
          <label>
            <Icon id="user" />
            <input
              autoComplete="nickname"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              aria-label="Your name"
              enterKeyHint="go"
            />
          </label>
          <button disabled={busy}>
            Play <Icon id="arrow" />
          </button>
          <button
            type="button"
            className="plain"
            onClick={() => show("league")}
          >
            <Icon id="chart" />
            Leaderboard
          </button>
        </form>
      ) : view === "restore" ? (
        <section>
          <button disabled={busy} onClick={restore}>
            {busy ? "Restoring…" : "Reload game"}
          </button>
        </section>
      ) : view === "presenter" ? (
        <Presenter />
      ) : view === "league" ? (
        <Leaderboard
          back={() => show(game ? "game" : "home")}
          play={home}
          game={game}
        />
      ) : view === "replay" ? (
        <Replay plan={plan} back={() => show("game")} />
      ) : done ? (
        <section className="results">
          <h2>{game?.name}</h2>
          <Score n={score} />
          <Ranks />
          <button onClick={home} disabled={busy}>
            Play again
          </button>
          <button className="soft" onClick={() => show("league")}>
            Leaderboard
          </button>
          <button className="plain" onClick={() => show("replay")}>
            Review strategy
          </button>
        </section>
      ) : (
        <section className="play">
          <header>
            Period {t} of {C.periods}
            <Score
              n={score + row.reduce((sum, i) => sum + cells[i].trees, 0)}
            />
          </header>
          <Board plan={plan} row={row} tap={tap} conflicts={bad} />
          <footer>
            <button
              className="soft"
              disabled={busy || !history.length}
              onClick={() => edit(undo(history))}
            >
              <Icon id="undo" />
              Undo
            </button>
            <button
              disabled={busy}
              onClick={() => (row.length ? submit() : setModal("skip"))}
            >
              {t === C.periods ? "Finish" : "Next period"}
              <Icon id="arrow" />
            </button>
          </footer>
        </section>
      )}
      {modal && (
        <Modal close={close}>
          {modal === "help" ? (
            <>
              <Help />
              <button onClick={close}>Got it</button>
            </>
          ) : (
            <>
              <h2>Skip this period?</h2>
              <footer>
                <button className="soft" onClick={close}>
                  Cancel
                </button>
                <button onClick={() => submit()}>Skip</button>
              </footer>
            </>
          )}
        </Modal>
      )}
      <div className="toast" role="status">
        {msg}
      </div>
    </main>
  );
}

// The standalone leaderboard must never restore or submit an active game.
const returnToGame = () => location.assign(gameURL);
createRoot(document.getElementById("root")!).render(
  location.pathname === "/score" || location.pathname === "/score/" ? (
    <main>
      <Leaderboard back={returnToGame} play={returnToGame} />
    </main>
  ) : (
    <App />
  ),
);
