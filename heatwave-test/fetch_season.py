"""Download the daily 00 UTC Zeus archive forecast for whole seasons, ordinary weeks included.

Same measure as fetch.py (max of 12-15 UTC). To save requests it is lazy but exact for our rule:
every 3-day window starting 2-12 days ahead contains day 4, 7, 10 or 13, so those are read first
and neighbours only where they are above the threshold. Unread days are stored as null.
City/run pairs whose 10-year record for that time of year is below 34C are skipped ("cool").
Runs already in fc/ are not downloaded again. Resumable.
Usage: python fetch_season.py [first last [budget_seconds [season|fresh|south]]]
"""
import concurrent.futures as cf, datetime as d, glob, http.client, json, os, struct, sys, threading, time, urllib.parse, urllib.request
from rule import thresholds

arg = sys.argv[1:] + ["2026-06-17", "2026-12-04", "5400", "season"][len(sys.argv) - 1:]
SET = arg[3]
REPO, ROW, SIZE, OFF = "orpheus-zeus/Zeus-API-forecasts", 1440 * 4, 1499246731, int(open("off.txt").read())
STEP, BUDGET, START, local = 721 * ROW, float(arg[2]), time.time(), threading.local()
CITIES = json.load(open(f"cities_{SET}.json"))
RUNS = {x["path"].split("/")[1] for x in json.load(open("runs.json"))}
TRUTH = json.load(open(f"truth_{SET}.json"))
TH, REC = thresholds(TRUTH)
SAHEL = ["Kano", "Maiduguri", "Niamey", "Ouagadougou", "Sokoto"]
BANDS = [[c for c in SAHEL if c in CITIES]] + [[c] for c in CITIES if c not in SAHEL]
DONE = {}
for f in glob.glob("fc/*.json"):
    DONE.setdefault(f[-15:-5], set()).update(json.load(open(f)))

def read(url, pos, n):
    p = urllib.parse.urlsplit(url)
    for k in range(6):
        try:
            if getattr(local, "host", None) != p.netloc:
                local.conn, local.host = http.client.HTTPSConnection(p.netloc, timeout=20), p.netloc
            local.conn.request("GET", p.path + "?" + p.query, headers={"Range": f"bytes={pos}-{pos+n-1}"})
            r = local.conn.getresponse(); b = r.read()
            if r.status == 206 and len(b) == n: return b
            raise IOError(r.status)
        except Exception:
            local.host = None
            if k == 5: raise
            time.sleep(.5 * 2 ** k)

def band(url, cs, day0, pool):
    i0 = min(round((CITIES[c][0] + 90) * 4) for c in cs); i1 = max(round((CITIES[c][0] + 90) * 4) for c in cs)
    out = {c: [None] * 15 for c in cs}
    yd = [(day0 + d.timedelta(k)).timetuple().tm_yday for k in range(15)]
    def load(days):
        jobs = {(k, h): pool.submit(read, url, OFF + (k * 24 + h) * STEP + i0 * ROW, (i1 - i0 + 1) * ROW) for k in days for h in (12, 13, 14, 15)}
        for k in days:
            bs = [jobs[k, h].result() for h in (12, 13, 14, 15)]
            for c in cs:
                o = (round((CITIES[c][0] + 90) * 4) - i0) * ROW + round((CITIES[c][1] + 180) * 4) * 4
                out[c][k] = max(struct.unpack_from("<f", b, o)[0] for b in bs)
    load([4, 7, 10, 13])
    hot = lambda c, k: out[c][k] - 273.15 > TH[c][yd[k]]
    for step in (1, 2):  # grow outwards from hot days until both sides are settled
        need = {k + s for c in cs for k in range(2, 15) if out[c][k] is not None and hot(c, k) for s in (-1, 1)}
        load(sorted(k for k in need if 2 <= k <= 14 and any(out[c][k] is None for c in cs)))
    return out

def one(run, pool):
    fn = f"fc_{SET}/{run}.json"
    if os.path.exists(fn): return "have"
    if run not in RUNS: return "norun"
    if time.time() - START > BUDGET: return "budget"
    day0 = d.datetime.strptime(run[:8], "%Y%m%d").date()
    ok = lambda c: c not in DONE.get(run, ()) and max(REC[c][(day0 + d.timedelta(k)).timetuple().tm_yday] for k in range(2, 15)) >= 34
    todo = [b for b in ([c for c in cs if ok(c)] for cs in BANDS) if b]
    keep = {}
    if todo:
        files = json.load(urllib.request.urlopen(f"https://huggingface.co/api/datasets/{REPO}/tree/main/2m_temperature/{run}", timeout=60))
        f = sorted((x for x in files if x["path"].endswith(".nc")), key=lambda x: x["path"])[0]
        if f["size"] != SIZE: return "size"
        q = urllib.request.Request(f"https://huggingface.co/datasets/{REPO}/resolve/main/{f['path']}", headers={"Range": "bytes=0-0"})
        url = urllib.request.urlopen(q, timeout=60).geturl()
        with cf.ThreadPoolExecutor(6) as mid:
            for r in mid.map(lambda b: band(url, b, day0, pool), todo): keep.update(r)
    with open(fn + ".tmp", "w") as h: json.dump(keep, h)
    os.replace(fn + ".tmp", fn); return "ok"

def safe(run, pool):
    for k in range(12):  # wait out network dropouts
        try: s = one(run, pool); break
        except Exception as e: s = "err " + repr(e)[:60]; time.sleep(min(60, 5 * 2 ** k))
    print(round(time.time() - START), run, s, flush=True); return s

if __name__ == "__main__":
    os.makedirs(f"fc_{SET}", exist_ok=True)
    a, b = map(d.date.fromisoformat, arg[:2])
    runs = [(a + d.timedelta(i)).strftime("%Y%m%d") + "00" for i in range((b - a).days + 1)]
    with cf.ThreadPoolExecutor(24) as pool, cf.ThreadPoolExecutor(4) as outer:
        res = list(outer.map(lambda r: safe(r, pool), runs))
    print({s: res.count(s) for s in set(res)}, round(time.time() - START), "s")
