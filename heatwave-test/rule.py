"""The heat rule, unchanged from score.py: above 35C and above the 95th percentile for the time of year."""
import datetime as d
def thresholds(truth):
    th, rec = {}, {}
    for c, days in truth.items():
        h = [(d.date.fromisoformat(t).timetuple().tm_yday, v) for t, v in days.items() if v is not None and t < "2026"]
        th[c], rec[c] = {}, {}
        for y in range(1, 367):
            w = sorted(v for k, v in h if min(abs(k - y), 365 - abs(k - y)) <= 15)
            th[c][y] = max(35, w[int(.95 * len(w))]); rec[c][y] = w[-1]
    return th, rec
