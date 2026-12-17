import { memo, useEffect, useRef, type ReactNode } from "react";
import { C, rules, type Plan } from "../shared/engine";
const paths = {
  info: "M12 11v6 M12 7v.35 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  undo: "M9 5l-6 6 6 6 M3 11h11q7 0 7 8",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  chart: "M3 20V10h6v10m0 0V4h6v16m0 0v-7h6v7H3",
  user: "M4 21q0-7 8-7t8 7M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  refresh: "M20 5v6h-6 M20 11a8 8 0 1 0-1 6",
};
export function Icon({ id }: { id: keyof typeof paths }) {
  return (
    <svg
      aria-hidden
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[id]} />
    </svg>
  );
}
export function Pine({ hero = false }: { hero?: boolean }) {
  return (
    <svg
      aria-hidden
      className={hero ? "hero" : "pine"}
      viewBox={hero ? "-18 -6 116 122" : "0 0 80 106"}
    >
      {hero && (
        <g>
          <ellipse
            cx="40"
            cy="102"
            rx="49"
            ry="8"
            fill="#204934"
            opacity=".07"
          />
          <ellipse cx="40" cy="99" rx="46" ry="9" fill="#bed59c" />
          <ellipse cx="42" cy="98" rx="30" ry="5" fill="#87ac70" />
          <path
            fill="#629452"
            d="M4 98l-6-9 7 4 2-9 2 10 6-4-4 8M69 100l-3-7 5 3 5-10-1 10 7-4-6 8"
          />
          <path
            stroke="#fff4ba"
            strokeWidth="3"
            strokeLinecap="round"
            d="M17 101h2m46-1h1m-12 5h1"
          />
        </g>
      )}
      <rect x="34" y="76" width="12" height="23" rx="2" fill="#875637" />
      <path fill="#593b29" d="M40 77h6v20l-6 2z" />
      {["#20664a", "#298052", "#44975a"].map((color, k) => (
        <g
          key={k}
          transform={`translate(40 ${[20, 10, 2][k]}) scale(${[1, 0.82, 0.62][k]})`}
        >
          <path
            fill={color}
            d="M-2 2Q0-3 2 2Q15 36 37 56Q41 60 34 61L20 60Q23 63 17 64L2 68Q0 69-2 68L-19 64Q-23 63-20 60L-35 61Q-41 60-37 56Q-14 32-2 2"
          />
          <path
            fill="#073f36"
            opacity=".43"
            d="M0 0Q15 36 37 56Q41 60 34 61L20 60Q23 63 17 64L0 68L5 56 0 58 4 41 0 43Z"
          />
          <path
            fill="#bcdf79"
            opacity=".38"
            d="M-1 3Q-14 32-37 56L-21 50-25 55-9 40-15 42Z"
          />
        </g>
      ))}
    </svg>
  );
}
export function Score({ n }: { n: number }) {
  return (
    <strong className="score" aria-live="polite">
      <Pine />
      <span key={n}>{n}</span>
    </strong>
  );
}
const spots = [
  [],
  [[50, 50]],
  [
    [29, 45],
    [70, 55],
  ],
  [
    [50, 25],
    [27, 70],
    [74, 70],
  ],
  [
    [27, 26],
    [73, 26],
    [27, 72],
    [73, 72],
  ],
  [
    [21, 23],
    [79, 23],
    [50, 49],
    [21, 75],
    [79, 75],
  ],
];
const Parcel = memo(function Parcel({
  i,
  trees,
  wait = 0,
  age = 0,
  chosen = false,
  bad = false,
  tap,
  review = false,
}: {
  i: number;
  trees: number;
  wait?: number;
  age?: number;
  chosen?: boolean;
  bad?: boolean;
  tap?: (i: number) => void;
  review?: boolean;
}) {
  const cut = chosen && !review;
  const stumps = cut || (age > 0 && age <= C.greenUpDuration);
  const cleared = age > C.greenUpDuration;
  return (
    <button
      type="button"
      disabled={!tap}
      onClick={() => tap?.(i)}
      aria-label={`Parcel ${i + 1}, ${age ? "already harvested" : trees + (trees === 1 ? " tree" : " trees") + (wait ? ", blocked for " + wait + (wait === 1 ? " year" : " years") : "")}`}
      aria-pressed={chosen}
      className={`tile tone${(i * 13) % 5} ${cleared ? "cleared" : age ? "old" : wait ? "wait" : ""} ${chosen ? (review ? "marked" : "cut") : ""} ${bad ? "bad" : ""}`}
    >
      {cleared && (
        <svg className="grass" viewBox="0 0 64 64" aria-hidden>
          <path
            fill="currentColor"
            d="M12 30q-1-5-5-8 5 1 7 5 0-5 3-9l-1 9 5-3-4 6zM42 46l-4-7 6 4q0-5 3-8l-1 8 6-4-5 7z"
          />
          <path
            opacity=".6"
            fill="currentColor"
            d="M40 19l-3-5 4 2 3-5-1 6 4-2-3 4zM21 51l-3-6 4 3 3-5-1 5 4-2-3 5z"
          />
        </svg>
      )}
      {spots[cleared ? 0 : trees].map(([x, y], j) => {
        const v = (i * 17 + j * 7) % 11;
        return (
          <span
            key={j}
            className="spot"
            style={{
              left: x + "%",
              top: y + "%",
              width: "31%",
              transform: `translate(-50%,-50%) rotate(${v - 5}deg)`,
              filter: v < 4 ? "hue-rotate(-12deg) brightness(1.09)" : undefined,
            }}
          >
            {stumps ? (
              <svg viewBox="0 0 32 28">
                <path fill="#906442" d="M7 8h18l3 15H4z" />
                <ellipse
                  cx="16"
                  cy="8"
                  rx="9"
                  ry="4"
                  fill="#ffdda1"
                  stroke="#99643b"
                  strokeWidth="2"
                />
              </svg>
            ) : (
              <Pine />
            )}
          </span>
        );
      })}
      {cut && tap && (
        <b>
          +{trees}
          <Pine />
        </b>
      )}
    </button>
  );
});
export function Board({
  plan,
  row,
  tap,
  conflicts = [],
}: {
  plan: Plan;
  row: number[];
  tap?: (i: number) => void;
  conflicts?: number[];
}) {
  const { cells } = rules.state(plan);
  return (
    <div
      className="board"
      style={{ gridTemplateColumns: `repeat(${C.columns},1fr)` }}
    >
      {cells.map((cell, i) => (
        <Parcel
          key={i}
          i={i}
          {...cell}
          chosen={row.includes(i)}
          bad={conflicts.includes(i)}
          tap={tap}
          review={!tap}
        />
      ))}
    </div>
  );
}
export function Modal({
  close,
  children,
}: {
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      {children}
    </dialog>
  );
}
export function Help() {
  return (
    <>
      <h2>How to play</h2>
      <p>Harvest as many trees as possible in {C.periods} years.</p>
      <p>Tap to harvest. Tap again to undo.</p>
      <p>Trees grow by one each year, up to five.</p>
      <p>Harvest up to two connected parcels at once.</p>
      {[
        ["XX", "Allowed"],
        ["XXX", "Blocked"],
        ["XX.XX", "Allowed"],
        ["BAB", "Wait"],
      ].map(([s, label]) => (
        <div className="example" key={s}>
          {[...s].map((a, i) => (
            <Parcel
              i={i}
              key={i}
              trees={2}
              age={+(a === "A")}
              chosen={a === "X"}
              wait={a === "B" ? 2 : 0}
            />
          ))}
          <span>{label}</span>
        </div>
      ))}
      <p>Stumps block neighboring parcels for the next two years.</p>
      <p>Each parcel can only be harvested once.</p>
      <p>Diagonal parcels are not connected.</p>
    </>
  );
}
