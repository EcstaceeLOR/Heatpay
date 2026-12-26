"""Observed daily maximum (ERA5 via Open-Meteo): reuses truth.json, downloads only the added cities."""
import concurrent.futures as cf, json, time, urllib.request
cities, out = json.load(open("cities_season.json")), json.load(open("truth.json"))
def get(n):
    la, lo = cities[n]
    u = f"https://archive-api.open-meteo.com/v1/archive?latitude={la}&longitude={lo}&start_date=2016-01-01&end_date=2026-12-18&daily=temperature_2m_max&models=era5&timezone=UTC&elevation=nan&cell_selection=nearest"
    for k in range(4):
        try:
            r = json.load(urllib.request.urlopen(u, timeout=60))["daily"]
            return n, dict(zip(r["time"], r["temperature_2m_max"]))
        except Exception as e:
            err = e; time.sleep(5)
    raise RuntimeError(f"{n}: {err}")
with cf.ThreadPoolExecutor(2) as ex:
    out.update(ex.map(get, [c for c in cities if c not in out]))
json.dump(out, open("truth_season.json", "w"))
print({c: len(v) for c, v in out.items()})
