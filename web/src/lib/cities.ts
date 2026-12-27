import { stringToHex, type Hex } from "viem";
import data from "../data/cities.json" with { type: "json" };
import { dayOfYear } from "./days.ts";

export type CityId = keyof typeof data;

export type City = {
  name: string;
  latitude: number;
  longitude: number;
  /** Heat limit for each day of the year, in hundredths of a degree Celsius. */
  limits: number[];
};

const cities: Record<CityId, City> = data;

export const countries: Record<CityId, string> = {
  tunis: "Tunisia", kano: "Nigeria", maiduguri: "Nigeria", sokoto: "Nigeria", katsina: "Nigeria", yola: "Nigeria",
  niamey: "Niger", ouagadougou: "Burkina Faso", cairo: "Egypt", khartoum: "Sudan", athens: "Greece", baghdad: "Iraq",
  upington: "South Africa", beitbridge: "Zimbabwe",
};

export const cityIds = Object.keys(data) as CityId[];

export function isCityId(value: string): value is CityId {
  return Object.hasOwn(cities, value);
}

export function getCity(id: CityId): City {
  return cities[id];
}

/** The name the contract knows a city by. */
export function cityKey(id: CityId): Hex {
  return stringToHex(id, { size: 32 });
}

/** One heat limit per day from `startDay` to `endDay`, both included, as `createFund` expects. */
export function heatLimits(id: CityId, startDay: number, endDay: number): number[] {
  const { limits } = getCity(id);
  return Array.from({ length: endDay - startDay + 1 }, (_, i) => {
    const limit = limits[dayOfYear(startDay + i) - 1];
    if (limit === undefined) throw new Error(`No heat limit for ${id} on day ${startDay + i}.`);
    return limit;
  });
}
