# Harvest Scheduling

[Play the classroom game](https://forest.maxgssns.workers.dev/)

How many trees can you harvest on a 7 × 7 grid in seven periods? Tap parcels to cut them, tap again to deselect, or undo changes before confirming the period. Every player starts with the same forest. A score counts automatically when the final period is confirmed.

## Run a class

1. On the projector, open the live game in a fresh browser profile. Choose **Leaderboard → Present → Last hour**. Choose **Fullscreen** if supported. Escape or **Exit fullscreen** leaves fullscreen.
2. Students scan the locally generated QR code. It points to the origin currently displaying the presentation, so use the deployed HTTPS address. Ask students to use nicknames suitable for public display and keep the same browser and device.
3. The projection shows the top ten. The regular board starts with twenty and includes the viewer's personal rank. Visible boards refresh every ten seconds. Last hour rolls continuously and includes any visitors to this scenario during that time. There is no separate class roster.
4. After the competition, students can review their own strategy. Gold ground marks the harvest for the displayed period. The trees show its starting value. The counter shows cumulative yield.
5. For the solution, open `/presenter` separately. Enter the private key off the projector. The comparison uses a snapshot of each player's best score in the last hour. Reopen to update. Pause the animation for manual stepping. Close when finished.

## What the model teaches

Inspired by Miguel Constantino, Isabel Martins and José G. Borges, “A New Mixed-Integer Programming Model for Harvest Scheduling Subject to Maximum Area Restrictions,” *Operations Research* (2008).

The paper studies spatial harvest scheduling under area restrictions with an economic objective. The game keeps discrete choices over time and the importance of connected harvest areas. It replaces discounted timber value with tree counts, uses equal one-hectare parcels on a square lattice and gives every uncut parcel deterministic growth. There are no prices, discounting, individual management prescriptions or yield-flow targets. The two-period clear-cut window and the offline connected-triple formulation are educational simplifications. This implementation does not reproduce the paper's full formulation or experiments.

- Every uncut parcel gains one tree each period up to five, even when a cut would exceed the area limit.
- A connected group of stumps can occupy at most two parcels. Shared edges and corners both count, including diagonal chains. Count the current selections together with the previous period's harvest.
- A cut in period 1 leaves stumps through period 2. In period 3 a single sapling appears on pale green ground. It no longer counts toward the area limit and is still too young to cut. In period 4 it becomes one harvestable tree. Waiting until period 5 gives two trees. Each new cut restarts the same cycle.
- An empty period is legal. Waiting increases potential yield and reduces the time available to work around restrictions.

## Local setup

Use Git, Node.js 24 with npm, and optionally Python 3.12. Run commands from the project root in a POSIX shell. Local development uses a local D1 database and requires no production credentials.

```sh
git clone https://github.com/Bmmlqe/forest.git
cd forest
npm ci
npx wrangler d1 migrations apply DB --local
npm run dev
```

Open http://localhost:8787 in a browser. Use localhost for secure cookies. This command builds the React client and launches the local Workers runtime. Run `npm run build` in another terminal after changing client files. Wrangler reloads the assets. The protected solution stays disabled until you generate secrets below.

## Layout and data

| Path | Purpose |
| --- | --- |
| src | React views, reusable SVG parcels, CSS, local drafts and QR |
| shared | TypeScript rules and versioned scenario used on both sides |
| worker | HTTP endpoints, authorization, server scoring and ranking SQL |
| migrations | D1 SQLite schema and indexes |
| analysis | Offline CP-SAT solver, verification and seeded simulations |
| tests | Vitest unit tests and Playwright integration tests |
| .github/workflows | Testing and optional deployment |

Vite bundles only the web client. Wrangler serves its assets and the API on one Worker. No Node server is required in production. POST /api/games creates a session. GET /api/games/{id} and its /replay route return private history. POST /api/games/{id}/periods accepts a one-based period in the `period` field and an array named row of zero-based parcel indices in reading order. GET /api/leaderboard accepts window=hour or window=all and limit. POST /api/presenter requires the key.

A server-issued HttpOnly Secure SameSite cookie identifies the browser. Local storage remembers the nickname, last game ID and provisional undo history. Each game stores its seven harvest lists together as JSON. Conditional writes compare the previous history, so a retry of the same ordered row is safe. A conflicting submission needs a reload. Only the server calculates scores and completion times. Rankings use the highest eligible completed score per cookie, then earlier completion and game ID. Results show the player's best eligible ranks, even on a weaker replay. Nicknames need not be unique. Clearing browser data creates a new identity and loses recovery. Anonymous ranking cannot prevent new profiles or use of external solvers. Avoid personal information in nicknames. D1 retains games until the owner removes them.

## Test

```sh
npm test
npm run build
npx playwright install --with-deps chromium
npx wrangler d1 migrations apply DB --local
npm run e2e
```

Playwright starts Wrangler or reuses the local server. It writes local games, checks six viewport sizes, decodes the QR and tests retry, recovery, replay, ownership and concurrent updates. For an installed Linux Chromium use `CHROMIUM=/usr/bin/chromium npm run e2e`. Generate the private files before starting Wrangler to include solver and presenter checks. CI generates its own temporary key.

## Offline optimization and balance

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r analysis/requirements.txt
npm run balance
python analysis/solve.py 120
npm run verify
umask 077
python analysis/keys.py
```

The optional argument sets a time limit in seconds. CP-SAT uses binary x[i,t] and a choice of feasible harvest periods for each parcel. Harvests must be at least three periods apart. The first harvest yields min(initial[i]+t−1,5) for one-based t. After a cut in period s, the next harvest in period t yields min(1+t−s−3,5). Each feasible rotation has a fixed sum of yields. Linking the rotation variables to x lets the model maximize that sum while enforcing spatial restrictions.

Every connected triple has a center with two neighbors, including diagonals. Any larger connected set contains such a triple. Across each pair of consecutive periods, at most two harvests can occur in any connected triple. Each 2 × 2 square also has a redundant upper bound of two to help the solver. A configured global limit adds one inequality per period.

The ignored file `analysis/private/solution.json` contains the plan, score, upper bound, relative gap, status, elapsed seconds, parcels and per-period yields. Verification replays every row in TypeScript, checks the totals and adds the greedy score. Only OPTIMAL is labeled optimal. A time-limited feasible result is labeled best known. The 120-second run for forest-v4 produced a verified feasible score of **279** with upper bound 307 and relative gap 10.04%. Optimality remains open. Greedy scored 271, a difference of eight trees. Runs may differ because the solver uses multiple threads.

See [simulation data](analysis/balance.json). The script compares three deterministic layouts and an eight-parcel cap. Randomized policies use 100 seeded runs each. The count heuristic takes the largest of a greedy row and 32 shuffled maximal rows. Lookahead evaluates early partitions and their late complements. The blocked metric counts otherwise ready parcels blocked by adjacent stumps averaged over periods. Idle counts periods with no legal first tap.

| Strategy on the selected forest | Mean score | Mean parcels | Mean idle periods |
| --- | ---: | ---: | ---: |
| Highest value first | 271 | 49 | 1 |
| Mature only | 230 | 46 | 0 |
| Maximum count heuristic | 219.57 | 41.68 | 1.57 |
| Skip first, then greedy | 216 | 43 | 1 |
| Random | 170.83 | 36.29 | 0 |
| Checkerboard in periods 5 and 7 | 150 | 30 | 1 |
| Partition lookahead | 180 | 36 | 0.15 |

The forest-v4 scenario keeps the 7 × 7 layout and adds diagonal connectivity and repeated harvesting. Parcels count distinct sites. The simulation report also records the number of cuts including repeats. Greedy harvesting visits all 49 parcels with 65 cuts. The late checkerboard strategy suffers from diagonal connections and misses a chance to harvest regrowth. A cap of eight reduced greedy yield to 241. Capacity remains unlimited.

Edit `shared/config.json` to change the forest or rules. Keep the row-major array length equal to rows times columns. Bump scenarioVersion whenever values or rules change to separate scores. Old games remain stored and cannot continue under new rules. The engine can accept a custom neighbor graph. The current SVG arrangements support one to five trees and the solver assumes a fully active rectangular grid with a two-parcel area limit. Update these, the help text and test fixtures when changing those assumptions. Rerun analysis, verify and replace presenter secrets after scenario changes.

## Deploy

The repository is configured for the owner's forest Worker and D1 binding DB. Only a Cloudflare account with Worker and D1 edit permissions can deploy. Use the existing binding for this project. For a separate account, choose a Worker name in wrangler.toml, run the creation command once and replace database_id with the returned UUID. The UUID is a resource identifier.

```sh
npx wrangler login
# New database only
npx wrangler d1 create harvest-scheduling
```

After configuring the database, deploy from the root.

```sh
npm run build
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
# After offline verification and key generation
npx wrangler secret bulk analysis/private/secrets.json
```

The key generator writes ignored .dev.vars and analysis/private/secrets.json, retaining the existing local key on repeat runs. See .dev.vars.example for variable names. Read PRESENTER_KEY privately from the local file. Keep both files out of Git and screenshots. A new clone generates a new key, and uploading it changes access. SOLUTION holds the verified JSON and never enters the client bundle. Visit the URL printed by Wrangler and check the leaderboard before class.

GitHub Actions runs tests on pushes and pull requests. A repository administrator can create a production environment with secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. Scope the token to the intended account with Workers Scripts Edit and D1 Edit. Use **Actions → Deploy → Run workflow** on main or set the repository variable AUTO_DEPLOY to true for deployment after tests on every main push. Leave it unset for manual releases. Production presenter secrets are managed separately in Cloudflare. GitHub needs permission to write workflows when pushing these files.
