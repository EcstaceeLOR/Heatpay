import { heatLimits, getCity, type CityId } from "./cities.ts";
import { comingDays, weekday, type DayColumn } from "./fundView.ts";

/** What the network knows about our towns right now. Days are days since 1970. */
export type Towns = {
  today: number;
  forecasts: Partial<Record<CityId, { day: number; highs: number[] }>>;
  /** Locked funds in real towns that have not ended. */
  funds: { id: number; city: CityId; workers: number; endDay: number }[];
  /** What real forecasts have released so far. */
  paid: { payments: number; dollars: number };
};

export type TownView = {
  id: CityId;
  name: string;
  /** Null before the town's first forecast. */
  forecastDay: number | null;
  /** Today's limit, in hundredths of a degree. */
  limit: number;
  days: DayColumn[];
  /** First day of three unusual days in a row that the rule would pay for. */
  spell: number | null;
  headline: string;
};

/** The contract's rule: three hot days in a row, starting 2 to 5 days after the forecast. */
const LEAD = [2, 5] as const;

/** A town's own chart, whether or not a fund is watching it. */
export function viewTown(id: CityId, { today, forecasts }: Pick<Towns, "today" | "forecasts">): TownView {
  const { name } = getCity(id);
  const limits = heatLimits(id, today, today + 9);
  const forecast = forecasts[id] ?? null;
  const days = comingDays({ today, forecast, limits, startDay: today });
  const known = days.some(({ high }) => high !== null);
  const isHot = (day: number) => days.some((column) => column.day === day && column.hot);
  const starts = forecast ? Array.from({ length: LEAD[1] - LEAD[0] + 1 }, (_, i) => forecast.day + LEAD[0] + i) : [];
  const spell = starts.find((day) => [0, 1, 2].every((i) => isHot(day + i))) ?? null;
  return {
    id, name, limit: limits[0]!, spell,
    forecastDay: known ? forecast!.day : null,
    days: known ? days : [],
    headline: spell !== null ? `Unusual heat in ${name} from ${weekday(spell)}` : known ? `No unusual hot spell coming in ${name}` : `${name}'s next forecast arrives in the morning`,
  };
}

/** The town to show first: one with unusual heat coming, or else one with a forecast. */
export function townToShow(towns: Towns, ids: readonly CityId[], usual: CityId): CityId {
  const views = [usual, ...ids].map((id) => viewTown(id, towns));
  return (views.find(({ spell }) => spell !== null) ?? views.find(({ forecastDay }) => forecastDay !== null) ?? views[0]!).id;
}
