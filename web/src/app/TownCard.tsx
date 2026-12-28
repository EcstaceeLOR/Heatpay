"use client";

import Link from "next/link";
import { useState } from "react";
import { cityIds, countries, type CityId } from "@/lib/cities";
import { degrees, longDate } from "@/lib/fundView";
import { townToShow, viewTown, type Towns } from "@/lib/towns";
import { Days } from "./Days";
import { TownMenu } from "./TownMenu";
import styles from "./home.module.css";

/** Today's real forecast for one town. The arrow beside its name changes the town. */
export function TownCard({ towns }: { towns: Towns }) {
  const [picked, setPicked] = useState<CityId | null>(null);
  const id = picked ?? townToShow(towns, cityIds, "beitbridge");
  const { name, limit, forecastDay, days, spell, headline } = viewTown(id, towns);
  const funds = towns.funds.filter(({ city }) => city === id).length;
  return (
    <section className={styles.card} aria-label="The heat watch today">
      <div className={styles.cardTop}>
        <TownMenu current={id} onPick={setPicked} />
        <span>{countries[id]}</span>
      </div>
      <div className={styles.cardWords} aria-live="polite">
        <h2>{headline}</h2>
        <p>{spell !== null ? "Three days in a row are above the line, so the rule pays." : forecastDay !== null ? "There are not three days in a row above the line, so no money moves." : `A day in ${name} is unusually hot above ${degrees(limit)} at this time of year.`}</p>
      </div>
      {days.length > 0 && <Days days={days} small />}
      <div className={styles.cardFoot}>
        <p>{forecastDay !== null && <>Forecast of {longDate(forecastDay)}. Dashed line: unusual heat, above {degrees(limit)} today. </>}<a href="https://www.zeussubnet.com/">Powered by Zeus</a></p>
        <Link href={`/towns/${id}`}>{funds === 0 ? `More about ${name}` : `More about ${name} and its ${funds === 1 ? "fund" : `${funds} funds`}`}</Link>
      </div>
    </section>
  );
}
