"""Exact CP-SAT model. Run from repository root."""
import itertools
import json
import sys
from pathlib import Path
from ortools.sat.python import cp_model

out = Path("analysis/private")
out.mkdir(exist_ok=True)
c = json.loads(Path("shared/config.json").read_text())
assert c["maxConnectedArea"] == 2*c["parcelArea"] and c["maxHarvests"] == 1
forest = c["forest"]
cells = range(len(forest))
periods = range(c["periods"])
model = cp_model.CpModel()
x = {(i,t):model.new_bool_var(f"x{i}_{t}") for i in cells for t in periods}
value = {(i,t):min(c["maxTrees"],forest[i]+c["growthPerPeriod"]*t) for i,t in x}
model.maximize(sum(value[k]*v for k,v in x.items()))


def adjacent(i,j):
    a,b = divmod(i,c["columns"])
    u,v = divmod(j,c["columns"])
    return abs(a-u)+abs(b-v)==1


for i in cells:
    model.add_at_most_one(x[i,t] for t in periods)
    neighbors = [j for j in cells if adjacent(i,j)]
    for t in periods:
        # A parcel is active during its harvest and the following stump year.
        window = range(max(0, t-c["greenUpDuration"]), t+1)
        for j,k in itertools.combinations(neighbors,2):
            model.add(sum(x[a,s] for a in (i,j,k) for s in window) <= 2)
if c["maxParcelsPerPeriod"] is not None:
    for t in periods:
        model.add(sum(x[i,t] for i in cells)<=c["maxParcelsPerPeriod"])

solver = cp_model.CpSolver()
solver.parameters.max_time_in_seconds = float(sys.argv[1]) if len(sys.argv)>1 else 120
solver.parameters.num_workers = 8
status = solver.solve(model)
if status not in (cp_model.OPTIMAL,cp_model.FEASIBLE):
    sys.exit(solver.status_name(status))
plan = [[i for i in cells if solver.value(x[i,t])] for t in periods]
score = round(solver.objective_value)
bound = solver.best_objective_bound
result = dict(scenarioVersion=c["scenarioVersion"],status=solver.status_name(status),
              score=score,bound=bound,gap=(bound-score)/max(1,score),seconds=solver.wall_time,
              parcels=sum(map(len,plan)),trees=[sum(value[i,t] for i in row)
              for t,row in enumerate(plan)],plan=plan)
(out/"solution.json").write_text(json.dumps(result,indent=2))
print({k:v for k,v in result.items() if k != "plan"})
