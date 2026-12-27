"""Write the season test as a fixture, so the contract can be checked against score_season.py.

Forecasts and limits are in hundredths of a degree. A high the test never needed (null) becomes 0C.
Usage: python export_fixture.py
"""
import datetime as d, json
from score_season import F, TH, one, payouts
day = lambda x: (x - d.date(1970, 1, 1)).days
out = {"cities": list(F)}
for c in F:
    runs = sorted(F[c]); a, b = runs[0], runs[-1] + 7 * one
    out[c] = {
        "startDay": day(a), "endDay": day(b),
        "limits": [round(TH[c][(a + one * i).timetuple().tm_yday] * 100) for i in range((b - a).days + 1)],
        "forecastDays": [day(r) for r in runs],
        "highs": [0 if v is None else round(v * 100) for r in runs for v in F[c][r][2:8]],
        "paidForecastDays": [day(r) for r, _ in payouts(c, "window", 7, 5)],
        "paidSpellStarts": [day(w) for _, w in payouts(c, "window", 7, 5)],
    }
with open("../contracts/test/fixtures/season.json", "w", newline="\n") as f: json.dump(out, f, separators=(",", ":"))
print({c: len(out[c]["paidSpellStarts"]) for c in F}, "total", sum(len(out[c]["paidSpellStarts"]) for c in F))
