"""Exact CP-SAT model. Run from repository root."""
import itertools
import json
import sys
from pathlib import Path
from ortools.sat.python import cp_model

out = Path("analysis/private")
out.mkdir(exist_ok=True)
c = json.loads(Path("shared/config.json").read_text())
assert c["maxConnectedArea"] == 2*c["parcelArea"]
delay = c["reharvestAfter"] or c["periods"] + 1
assert delay > c["greenUpDuration"]
forest = c["forest"]
cells = range(len(forest))
periods = range(c["periods"])
model = cp_model.CpModel()
x = {(i,t):model.new_bool_var(f"x{i}_{t}") for i in cells for t in periods}


def adjacent(i,j):
    a,b = divmod(i,c["columns"])
    u,v = divmod(j,c["columns"])
    if c["includeDiagonals"]:
        return max(abs(a-u), abs(b-v)) == 1
    return abs(a-u)+abs(b-v)==1


def yields(i, schedule):
    last = None
    for t in schedule:
        start, age = (forest[i], t) if last is None else (1, t-last-delay)
        yield min(c["maxTrees"], start + age*c["growthPerPeriod"])
        last = t


# A parcel's revenue depends on its most recent harvest. Enumerate its
# feasible rotations and link each choice to the annual harvest variables.
rotations = [s for n in range(1,1+(len(periods)+delay-1)//delay)
             for s in itertools.combinations(periods,n)
             if all(b-a>=delay for a,b in itertools.pairwise(s))]
objective = []
for i in cells:
    choices = {s:model.new_bool_var(f"rotation{i}_{s}") for s in rotations}
    model.add_at_most_one(choices.values())
    objective.extend(v*sum(yields(i,s)) for s,v in choices.items())
    for t in periods:
        model.add(x[i,t]==sum(v for s,v in choices.items() if t in s))
model.maximize(sum(objective))

triples = set()
for i in cells:
    neighbors = [j for j in cells if adjacent(i,j)]
    for j,k in itertools.combinations(neighbors,2):
        triples.add(tuple(sorted((i,j,k))))
for t in periods:
    window = range(max(0,t-c["greenUpDuration"]),t+1)
    active = [sum(x[i,s] for s in window) for i in cells]
    for i,j,k in triples:
        model.add(active[i]+active[j]+active[k]<=2)
    if c["includeDiagonals"]:
        # Every three cells of a 2x2 square form a connected triple.
        for i in cells:
            w = c["columns"]
            if i%w < w-1 and i+w+1 < len(forest):
                model.add(sum(active[j] for j in (i,i+1,i+w,i+w+1))<=2)
    if c["maxParcelsPerPeriod"] is not None:
        model.add(sum(x[i,t] for i in cells)<=c["maxParcelsPerPeriod"])

solver = cp_model.CpSolver()
solver.parameters.max_time_in_seconds = float(sys.argv[1]) if len(sys.argv)>1 else 120
solver.parameters.num_workers = 8
status = solver.solve(model)
if status not in (cp_model.OPTIMAL,cp_model.FEASIBLE):
    sys.exit(solver.status_name(status))
plan = [[i for i in cells if solver.value(x[i,t])] for t in periods]
trees = [0]*len(periods)
for i in cells:
    schedule = [t for t in periods if i in plan[t]]
    for t,n in zip(schedule,yields(i,schedule)):
        trees[t] += n
score = round(solver.objective_value)
bound = solver.best_objective_bound
result = dict(scenarioVersion=c["scenarioVersion"],status=solver.status_name(status),
              score=score,bound=bound,gap=(bound-score)/max(1,score),seconds=solver.wall_time,
              parcels=len(set(itertools.chain.from_iterable(plan))),
              harvests=sum(map(len,plan)),trees=trees,plan=plan)
(out/"solution.json").write_text(json.dumps(result,indent=2))
print({k:v for k,v in result.items() if k != "plan"})
