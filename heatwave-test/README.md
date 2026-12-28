# Forecast test

Would HeatPay's rule have paid at the right time? These scripts replay archived Zeus (Bittensor SN18) forecasts and compare them with what happened. Python 3 is enough to re-score:

```
python score.py          # first test: 6 cities, weeks picked around heatwaves
python score_season.py   # wider test: 10 cities, every available day 17 Jun to 4 Dec 2026,
                         # then two tests on new towns: 4 more to 11 Dec, and 6 more to 16 Dec
```

To download again: `python truth_season.py`, then `python fetch_season.py` (about 10 minutes, resumable). For the new towns: `python truth_season.py fresh`, then `python fetch_season.py 2026-06-17 2026-12-11 5400 fresh`.

## The third test was announced before its data was opened

Six more towns in southern Africa, where it is now summer: Maun and Francistown (Botswana), Livingstone (Zambia), Tete (Mozambique), Phalaborwa (South Africa) and Keetmanshoop (Namibia). They were chosen on 29 December 2026 because they are known as hot towns, before we had seen any forecast or temperature for them, and their names were published first (commit `3036ae0`). The rule stayed exactly as it was, and every day from 17 June to 16 December counted.

**The result is worse than the first test.** The rule paid 5 times and was right 3 times. The two false alarms, in Maun and Francistown, each had 1 hot day out of 3. There were 3 heatwaves: 2 were paid before they began, and 1, in Tete from 20 to 22 December, was never paid. The forecasts we tested end on 16 December, so a later one might still have caught it. We count it as missed.

```
python truth_season.py south 2026-12-23
python fetch_season.py 2026-06-17 2026-12-16 5400 south
```

## The rule

A day is **hot** if its high is above 35°C and above the city's 95th percentile for that time of year (2016-2025, 15 days either side). Pay when the forecast shows **3 hot days in a row, starting 2 to 5 days ahead**. After a payout, pay again only for a hot spell that starts more than 7 days after the last paid spell ended.

## Results

| Test | Payouts | Correct | Heatwaves paid before they began |
|---|---|---|---|
| First test, original rule (start 2-12 days ahead) | 8 | 6 | not scored |
| Wider test, original rule | 17 | 12 | 9 of 17 |
| Wider test, adopted rule (2-5 days, 7-day gap) | 18 | **14** | **8 of 17** (10 of 17 paid at all) |
| Fresh test, adopted rule: Upington, Beitbridge, Katsina, Yola | 3 | 2 | 1 of 1 |
| Third test, adopted rule: six southern towns | 5 | 3 | 2 of 3 |
| **Both tests on new towns together** | 8 | **5** | 3 of 4 |

"Correct" means at least 2 of the 3 forecast days were hot.

**Corrected on 27 December 2026.** Earlier figures (7 of 9, 13 of 19 and 15 of 19) counted some days that were exactly at the limit as above it, because of a rounding error in the scripts. Replaying the season through the smart contract exposed it. The number of days above 45°C in Baghdad had the same kind of mistake: 59, now 56.

The app's results page is made from these results: `python export_results.py` writes them to `web/src/data/results.json`.

`python export_replay.py` does the same for the replay of the Tunis heatwave.

The contract is tested against them too: `python export_fixture.py` writes every forecast to `contracts/test/fixtures/season.json`, and `contracts/test/Season.t.sol` checks that the contract pays on exactly the same days, false alarms included.

## Read these limits first

- **It misses heatwaves:** 7 of 17 were never paid.
- **The 2-5 day limit was chosen after seeing this data.** The reason is sound (forecast error grows with distance), but the improvement comes only from the four added cities. The original six score 8 of 12 with it. The fresh test, on cities chosen before seeing their data, agreed (2 of 3) but was far too small to confirm it. The third test did not confirm it either: 3 of 5 were right, and the older 12-day limit would have paid on the same five days. **Expect something nearer 5 of 8 than 14 of 18** until there is more data.
- **The south is lightly tested.** Upington and Beitbridge, where funds can be opened, had no heatwave and no payout in this period. The six other southern towns had 3 heatwaves and 5 payouts.
- **"Unusual" is not "dangerous".** Baghdad passed 45°C on 56 of 106 summer days and the rule never paid, because that is normal there. The rule covers unusual heat only.
- Many of these cities share the same weather, so the events are not all independent.
- Daily highs use 12:00-15:00 UTC, which suits longitudes from West Africa to Iraq only.
- `fetch_season.py` skips city-days whose 10-year record is below 34°C, where a payout is practically impossible. It stores days it did not need as `null`; on the 258 forecasts from the first test this gave identical triggers.

## Data credits

- Forecasts (`fc/`, `fc_season/`, `fc_fresh/`, `fc_south/`, the contract test fixture, `web/src/data/results.json`, and `web/src/data/replay.json`): derived from the [Zeus API forecasts archive](https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts), CC BY-SA 4.0. These extracts are shared under the same licence.
- Observed temperatures (`truth*.json`): ERA5 (Copernicus Climate Change Service) via [Open-Meteo](https://open-meteo.com/), CC BY 4.0.
