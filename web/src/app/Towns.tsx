"use client";

import { useState, type ReactNode } from "react";
import { Top } from "./Top";
import styles from "./home.module.css";

type Props = { towns: { fund: number; name: string; screen: ReactNode }[] };

/** The live towns, one at a time. The choice stays when the figures refresh. */
export function Towns({ towns }: Props) {
  const [chosen, setChosen] = useState(towns[0]!.fund);
  const shown = towns.find(({ fund }) => fund === chosen) ?? towns[0]!;
  return (
    <>
      <Top>
        {towns.map(({ fund, name }) => (
          <button key={fund} type="button" aria-pressed={fund === shown.fund} onClick={() => setChosen(fund)}>{name}</button>
        ))}
      </Top>
      {shown.screen}
    </>
  );
}
