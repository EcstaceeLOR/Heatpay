"""Write the test results for the app's results page, so no number there is typed by hand.

Temperatures are in hundredths of a degree and days are days since 1970, as in the app.
Uses score_season.py, so the page and the report share one scoring.
Usage: python export_results.py
"""
import datetime as d, json
from score_season import F, SETS, T, TH, events, obs, one, payouts, seen, windows
day = lambda x: (x - d.date(1970, 1, 1)).days
real = lambda c, x: None if obs(c, x) is None else round(obs(c, x) * 100)
limit = lambda c, x: round(TH[c][x.timetuple().tm_yday] * 100)
right = lambda c, w: sum(seen(c, w + one * j) for j in range(3)) >= 2


def result(cities):
    paid, waves = [], []
    for c in cities:
        P = payouts(c, "window", 7, 5)
        for r, w in P:
            days = [w + one * j for j in range(3)]
            paid.append({"town": c.lower(), "forecastDay": day(r), "firstDay": day(w), "right": right(c, w),
                         "forecast": [round(F[c][r][(x - r).days] * 100) for x in days], "real": [real(c, x) for x in days], "limit": [limit(c, x) for x in days]})
        for a, b in events(c):
            hits = [r for r, w in P if w <= b and w + 2 * one >= a]
            days = [a + one * i for i in range((b - a).days + 1)]
            # Was it forecast in time, so that only the wait after an earlier payout stopped it?
            forecast = any(w <= b and w + 2 * one >= a and (w - r).days <= 5 for r in F[c] for w in windows(c, r))
            waves.append({"town": c.lower(), "firstDay": day(a), "lastDay": day(b), "paid": "never" if not hits else "before" if min(hits) < a else "after", "forecast": forecast,
                          "real": [real(c, x) for x in days], "limit": [limit(c, x) for x in days]})
    old = [(c, w) for c in cities for _, w in payouts(c, "old", 7)]
    return {"towns": [c.lower() for c in cities], "forecasts": sum(len(F[c]) for c in cities), "firstForecast": day(min(min(F[c]) for c in cities)), "lastForecast": day(max(max(F[c]) for c in cities)),
            "payouts": sorted(paid, key=lambda p: p["firstDay"]), "heatwaves": sorted(waves, key=lambda e: e["firstDay"]),
            "firstRule": {"payouts": len(old), "right": sum(right(c, w) for c, w in old)}}


summer = [d.date(2026, 6, 17) + one * i for i in range(106)]  # to 30 September
out = {"main": result(SETS["season"]), "fresh": result(SETS["fresh"]), "south": result(SETS["south"]),
       "normalHeat": {"town": "baghdad", "above": 4500, "days": sum(obs("Baghdad", x) > 45 for x in summer), "of": len(summer)}}
with open("../web/src/data/results.json", "w", newline="\n") as f: f.write(json.dumps(out, separators=(",", ":")).replace('{"town"', '\n{"town"') + "\n")
for name in ("main", "fresh", "south"):
    o = out[name]; how = [e["paid"] for e in o["heatwaves"]]
    print(name, len(o["payouts"]), "payouts,", sum(p["right"] for p in o["payouts"]), "right;", len(how), "heatwaves,", how.count("before"), "paid before,", how.count("after"), "after,", how.count("never"), "never, of which", sum(e["forecast"] for e in o["heatwaves"] if e["paid"] == "never"), "held back by the wait; first rule", o["firstRule"])
print(out["normalHeat"])
