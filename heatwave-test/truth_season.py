"""Observed daily maximum (ERA5 via Open-Meteo). Usage: python truth_season.py [season|fresh|south [last day]]

season: the first ten cities, reusing truth.json. fresh and south: cities added later, to test the fixed rule on new data."""
import concurrent.futures as cf, json, sys, time, urllib.request
SET = sys.argv[1] if len(sys.argv) > 1 else "season"
LAST = sys.argv[2] if len(sys.argv) > 2 else "2026-12-18"
cities, out = json.load(open(f"cities_{SET}.json")), json.load(open("truth.json")) if SET == "season" else {}
def get(n):
    la, lo = cities[n]
    u = f"https://archive-api.open-meteo.com/v1/archive?latitude={la}&longitude={lo}&start_date=2016-01-01&end_date={LAST}&daily=temperature_2m_max&models=era5&timezone=UTC&elevation=nan&cell_selection=nearest"
    for k in range(4):
        try:
            r = json.load(urllib.request.urlopen(u, timeout=60))["daily"]
            return n, dict(zip(r["time"], r["temperature_2m_max"]))
        except Exception as e:
            err = e; time.sleep(5)
    raise RuntimeError(f"{n}: {err}")
with cf.ThreadPoolExecutor(2) as ex:
    out.update(ex.map(get, [c for c in cities if c not in out]))
json.dump(out, open(f"truth_{SET}.json", "w"))
print({c: len(v) for c, v in out.items()})
