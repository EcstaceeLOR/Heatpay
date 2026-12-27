"""Write the Tunis heatwave of August 2026 for the app's replay page and `npm run replay`.

The two forecasts are the archived ones for 20 August, when the rule was not met, and 21 August,
when it was. Temperatures are in hundredths of a degree and days are days since 1970, as in the app.
Usage: python export_replay.py
"""
import datetime as d, json
from score_season import F, TH, events, obs, one, payouts
day = lambda x: (x - d.date(1970, 1, 1)).days
c, first, paid, last = "Tunis", d.date(2026, 8, 20), d.date(2026, 8, 21), d.date(2026, 8, 30)
start = next(w for r, w in payouts(c, "window", 7, 5) if r == paid)
began, ended = next((a, b) for a, b in events(c) if a <= start <= b)
days = [first + one * i for i in range((last - first).days + 1)]
out = {
    "town": c.lower(), "paidOn": day(paid), "firstPaidDay": day(start), "began": day(began), "ended": day(ended),
    "forecasts": [{"day": day(r), "file": f"heatwave-test/fc_season/{r:%Y%m%d}00.json", "highs": [round(v * 100) for v in F[c][r][2:8]]} for r in (first, paid)],
    "days": [{"day": day(x), "real": round(obs(c, x) * 100), "limit": round(TH[c][x.timetuple().tm_yday] * 100)} for x in days],
}
with open("../web/src/data/replay.json", "w", newline="\n") as f: f.write(json.dumps(out, separators=(",", ":")).replace('{"day"', '\n{"day"') + "\n")
print(c, "paid on", paid, "for", start, "| heatwave", began, "to", ended)
