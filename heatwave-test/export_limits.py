"""Write each city's heat limits for the app: one per day of the year, in hundredths of a degree.

Uses rule.py, so the app and the forecast test share one rule. Needs no internet.
Usage: python export_limits.py
"""
import json
from rule import thresholds
load = lambda n: {**json.load(open(f"{n}_season.json")), **json.load(open(f"{n}_fresh.json"))}
cities = load("cities"); limits, _ = thresholds(load("truth"))
out = {c.lower(): {"name": c, "latitude": la, "longitude": lo, "limits": [round(limits[c][y] * 100) for y in range(1, 367)]}
       for c, (la, lo) in cities.items()}
rows = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v, separators=(',', ':'))}" for k, v in out.items())
with open("../web/src/data/cities.json", "w", newline="\n") as f: f.write("{\n" + rows + "\n}\n")
print(len(out), "cities", {k: (min(v["limits"]), max(v["limits"])) for k, v in out.items()})
