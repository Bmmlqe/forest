"""Prepare ignored local development variables and a Wrangler bulk secret file."""
from pathlib import Path
import secrets
import sys
import json

private = Path("analysis/private")
path = private/"secrets.json"
key = json.loads(path.read_text())["PRESENTER_KEY"] if path.exists() else secrets.token_urlsafe(24)
solution = Path(sys.argv[1]) if len(sys.argv)>1 else private/"solution.json"
values = dict(PRESENTER_KEY=key, SOLUTION=solution.read_text())
if (private/"legacy.json").exists():
    values["LEGACY_SOLUTION"] = (private/"legacy.json").read_text()
path.write_text(json.dumps(values))
Path(".dev.vars").write_text("".join(f"{k}='{v}'\n" for k,v in values.items()))
