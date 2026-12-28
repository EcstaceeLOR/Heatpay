"""Score the unchanged rule over every available day, June to early December 2026, and compare
ways of turning repeated alerts into "one payout per heatwave".

Payout policies (all pay at most once per 3-day window):
  gap N: after paying for a window ending on day E, pay again only for a window STARTING after E + N days.
  old:   score.py's version, which looks at the forecast date instead of the window start (N = 7).
"Right" = at least 2 of the 3 forecast days were really hot. "Strict" = all 3.
"""
import datetime as d, glob, json
from rule import thresholds
SETS = {x: list(json.load(open(f"cities_{x}.json"))) for x in ("season", "fresh", "south")}
T = {c: v for x in SETS for c, v in json.load(open(f"truth_{x}.json")).items()}; TH, _ = thresholds(T); one = d.timedelta(1)
F = {}
for f in sorted(glob.glob("fc_season/*.json")) + sorted(glob.glob("fc_fresh/*.json")) + sorted(glob.glob("fc_south/*.json")) + sorted(glob.glob("fc/*.json")):
    r = d.datetime.strptime(f[-15:-7], "%Y%m%d").date()
    for c, v in json.load(open(f)).items(): F.setdefault(c, {})[r] = [None if x is None else round(x - 273.15, 2) for x in v]  # rounded, or 39.6 can become 39.60000000000002 and count as above 39.6
hot = lambda c, x, v: v is not None and v > TH[c][x.timetuple().tm_yday]
obs = lambda c, x: T[c].get(x.isoformat())
seen = lambda c, x: hot(c, x, obs(c, x))
def windows(c, r):
    v = F[c][r]
    return [r + one * k for k in range(2, 13) if all(hot(c, r + one * (k + j), v[k + j]) for j in range(3))]
def payouts(c, policy, gap, max_lead=12):
    out, end = [], None
    for r in sorted(F[c]):
        for w in windows(c, r):
            if (w - r).days > max_lead: continue
            if end is None or (r if policy == "old" else w) > end + one * gap:
                out.append((r, w)); end = w + 2 * one; break
            if policy == "old": break
    return out
def events(c):
    a, b, o, r = min(F[c]) + 2 * one, max(F[c]) + 14 * one, [], []
    for i in range((b - a).days + 2):
        x = a + one * i
        if x <= b and seen(c, x): r.append(x)
        else:
            if len(r) >= 3: o.append((r[0], r[-1]))
            r = []
    return o
def report(cities):
    print("city-days tested", {c: len(F[c]) for c in cities}, "total", sum(len(F[c]) for c in cities))
    EV = {c: events(c) for c in cities}
    print("real heatwaves (3+ hot days)", {c: len(e) for c, e in EV.items()}, sum(map(len, EV.values())))
    for policy, gap, ml in [("old", 7, 12), ("window", 0, 12), ("window", 3, 12), ("window", 7, 12), ("window", 14, 12), ("window", 7, 5), ("window", 7, 7)]:
        P = {c: payouts(c, policy, gap, ml) for c in cities}
        A = [sum(seen(c, w + one * j) for j in range(3)) for c in P for r, w in P[c]]
        hits = lambda c, e: [r for r, w in P[c] if w <= e[1] and w + 2 * one >= e[0]]
        H = [(e, hits(c, e)) for c in cities for e in EV[c]]
        print(f"{policy:6} gap {gap:2} max lead {ml:2}: payouts {len(A):3} right {sum(x >= 2 for x in A):3} strict {sum(x == 3 for x in A):3} false {sum(x < 2 for x in A):3} (no hot day at all {sum(x == 0 for x in A)})"
              f" | heatwaves paid before they began {sum(any(r < e[0] for r in h) for e, h in H)}/{len(H)}, paid at all {sum(bool(h) for _, h in H)}/{len(H)} | repeat payouts in one heatwave {sum(max(0, len(h) - 1) for _, h in H)}"
              + ("  <- adopted rule" if (policy, gap, ml) == ("window", 7, 5) else ""))
    print("payouts under the adopted rule (window gap 7, start 2-5 days ahead):")
    for c in cities:
        for r, w in payouts(c, "window", 7, 5):
            g = sum(seen(c, w + one * j) for j in range(3)); print(f"  {c:12} forecast {r} for {w} ({(w-r).days}d) hot days {g}/3")
if __name__ == "__main__":
    print("=== First ten cities. The 2-5 day limit was chosen after seeing these.")
    report(SETS["season"])
    print("\n=== Fresh cities, chosen before looking at their data. The rule was already fixed.")
    report(SETS["fresh"])
    print("\n=== Six southern towns, named in public before their data was opened. The rule was already fixed.")
    report(SETS["south"])
