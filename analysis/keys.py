"""Prepare ignored local development variables and a Wrangler bulk secret file."""
from pathlib import Path
import secrets
import json

private = Path("analysis/private")
path = private/"secrets.json"
key = json.loads(path.read_text())["PRESENTER_KEY"] if path.exists() else secrets.token_urlsafe(24)
values = dict(PRESENTER_KEY=key, SOLUTION=(private/"solution.json").read_text())
path.write_text(json.dumps(values))
Path(".dev.vars").write_text("".join(f"{k}='{v}'\n" for k,v in values.items()))
