"""Score the unchanged rule over every available day, June to early December 2026, and compare
ways of turning repeated alerts into "one payout per heatwave".

Payout policies (all pay at most once per 3-day window):
  gap N: after paying for a window ending on day E, pay again only for a window STARTING after E + N days.
  old:   score.py's version, which looks at the forecast date instead of the window start (N = 7).
"Right" = at least 2 of the 3 forecast days were really hot. "Strict" = all 3.
"""
import datetime as d, glob, json
from rule import thresholds
T = json.load(open("truth_season.json")); TH, _ = thresholds(T); one = d.timedelta(1)
F = {}
for f in sorted(glob.glob("fc_season/*.json")) + sorted(glob.glob("fc/*.json")):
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
if __name__ == "__main__":
    print("city-days tested", {c: len(F[c]) for c in F}, "total", sum(map(len, F.values())))
    EV = {c: events(c) for c in F}
    print("real heatwaves (3+ hot days)", {c: len(e) for c, e in EV.items()}, sum(map(len, EV.values())))
    for policy, gap, ml in [("old", 7, 12), ("window", 0, 12), ("window", 3, 12), ("window", 7, 12), ("window", 14, 12), ("window", 7, 5), ("window", 7, 7)]:
        P = {c: payouts(c, policy, gap, ml) for c in F}
        A = [(c, r, w, sum(seen(c, w + one * j) for j in range(3))) for c in P for r, w in P[c]]
        paid = lambda c, e: any(w <= e[1] and w + 2 * one >= e[0] and r < e[0] for r, w in P[c])
        allp = sum(paid(c, e) for c in F for e in EV[c]); n = sum(map(len, EV.values()))
        dup = sum(max(0, sum(w <= e[1] and w + 2 * one >= e[0] for _, w in P[c]) - 1) for c in F for e in EV[c])
        print(f"{policy:6} gap {gap:2} max lead {ml:2}: payouts {len(A):3} right {sum(x[3] >= 2 for x in A):3} strict {sum(x[3] == 3 for x in A):3} false {sum(x[3] < 2 for x in A):3} (no hot day at all {sum(x[3] == 0 for x in A)}) | heatwaves paid before they began {allp}/{n} | repeat payouts in one heatwave {dup}")
    print("\npayouts under the adopted rule (window gap 7, start 2-5 days ahead):")
    for c in F:
        for r, w in payouts(c, "window", 7, 5):
            g = sum(seen(c, w + one * j) for j in range(3)); print(f"  {c:12} forecast {r} for {w} ({(w-r).days}d) hot days {g}/3")
