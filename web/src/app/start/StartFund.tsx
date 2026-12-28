"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type ChangeEvent } from "react";
import { connectOrganisation } from "@/lib/browserChain";
import { heatPayAddress, testDollarAddress } from "@/lib/chain";
import { cityIds, countries, getCity, heatLimits, type CityId } from "@/lib/cities";
import { explainError } from "@/lib/explainError";
import { longDate } from "@/lib/fundView";
import { depositFor, openFund, openSteps, type StepId } from "@/lib/openFund";
import { getSavedFund, onSavedFund, organisationKey, saveFund, type SavedFund } from "@/lib/savedFund";
import { invitation, whatsappLink, whatsappNumber } from "@/lib/whatsapp";
import { linksFile, madeUpWorkers, readWorkers, workerLink, type Worker } from "@/lib/workerList";
import styles from "./start.module.css";

const DAYS_IN_MONTH = 30;
const number = (value: number) => value.toLocaleString("en");
const plural = (count: number, word: string) => `${number(count)} ${word}${count === 1 ? "" : "s"}`;

export function StartFund({ today }: { today: number }) {
  const saved = useSyncExternalStore(onSavedFund, getSavedFund, () => null);
  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <Link className={styles.brand} href="/">HeatPay</Link>
        <span>Test version. The money has no value.</span>
      </header>
      {saved ? <Opening saved={saved} /> : <Form today={today} />}
    </main>
  );
}

function Form({ today }: { today: number }) {
  const [city, setCity] = useState<CityId>("beitbridge");
  const [dollars, setDollars] = useState(10);
  const [times, setTimes] = useState(2);
  const [months, setMonths] = useState(3);
  const [list, setList] = useState("");
  const [problem, setProblem] = useState("");

  const { workers, problems } = readWorkers(list, [heatPayAddress, testDollarAddress]);
  const days = months * DAYS_IN_MONTH;
  const total = dollars * times * workers.length;
  const ready = workers.length > 0 && problems.length === 0;
  const { name } = getCity(city);
  const towns = cityIds.map((id) => ({ id, limit: heatLimits(id, today, today)[0]! })).sort((a, b) => b.limit - a.limit);
  const limit = towns.find(({ id }) => id === city)!.limit;

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) setList(await file.text());
  };
  const lock = () => {
    try {
      organisationKey();
      saveFund({ city, days, dollars, times, workers, fundId: null, locked: false });
    } catch (error) {
      setProblem(explainError(error));
    }
  };

  return (
    <>
      <h1 className={styles.title}>Where do your people work?</h1>
      <div className={styles.towns} role="group" aria-label="Town">
        {towns.map(({ id, limit: high }) => (
          <button key={id} className={styles.town} data-heat={high >= 4000 ? 3 : high >= 3750 ? 2 : high > 3500 ? 1 : 0} aria-pressed={id === city} onClick={() => setCity(id)}>
            <span className={styles.name}>{getCity(id).name}</span>
            <span>{countries[id]}</span>
            <span className={styles.limit}>Unusual above {(high / 100).toFixed(1)}°</span>
          </button>
        ))}
      </div>

      <section className={styles.split}>
        <div className={styles.numbers}>
          <Stepper label="Test dollars for each worker" value={dollars} step={5} min={5} max={100} onChange={setDollars} />
          <Stepper label="Heatwaves to cover" value={times} step={1} min={1} max={5} onChange={setTimes} />
          <Stepper label="Months to watch" value={months} step={1} min={1} max={12} onChange={setMonths} note={`Until ${longDate(today + days - 1)}`} />
        </div>
        <div className={styles.rule}>
          <h2>When the money goes out</h2>
          <p>In {name} today, a day is unusually hot above <strong>{(limit / 100).toFixed(1)}°C</strong>. This limit follows the season and is never below 35°C.</p>
          <p>When the forecast shows <strong>three such days in a row</strong>, starting 2 to 5 days ahead, every worker is paid once for that heatwave.</p>
          <p>This covers <strong>unusual</strong> heat, not all dangerous heat. In a hot season, normal days can still harm people and will not be paid.</p>
          <p>You are trusting HeatPay to deliver each day&apos;s Zeus forecast honestly. After that, the contract decides.</p>
        </div>
      </section>

      <section className={styles.people}>
        <div>
          <h2><label htmlFor="workers">Who should be paid?</label></h2>
          <p id="workers-help">Put one worker on each line: name, phone number, wallet address. You can paste from a spreadsheet.</p>
          <div className={styles.tools}>
            <label className={styles.file}>Open a CSV file<input id="workers-file" type="file" accept=".csv,.txt,text/csv,text/plain" onChange={readFile} /></label>
            <button onClick={() => setList(madeUpWorkers(20))}>Use 20 made-up workers</button>
          </div>
          <p className={styles.small}><strong>Names and phone numbers stay in this browser.</strong> We never receive them. Wallet addresses and payments are public on the network.</p>
        </div>
        <div>
          <textarea id="workers" aria-describedby="workers-help workers-found" value={list} onChange={(event) => setList(event.target.value)} rows={9} spellCheck={false} autoComplete="off" placeholder="Tendai Moyo, +263 77 555 0101, 0x…" />
          <div id="workers-found" className={styles.found} aria-live="polite">
            <strong>{list.trim() ? `${plural(workers.length, "worker")} ready` : "No workers yet"}</strong>
            {problems.length > 0 && (
              <ul>
                {problems.slice(0, 4).map((each) => <li key={each}>{each}</li>)}
                {problems.length > 4 && <li>And {problems.length - 4} more.</li>}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className={styles.lock}>
        <div>
          <h2>{ready ? `Lock ${number(total)} test dollars` : "Lock the money"}</h2>
          <p>{ready ? `${number(dollars)} for each of ${plural(workers.length, "worker")}, enough for ${plural(times, "heatwave")} in ${name}.` : "Add your workers to see the total."}</p>
        </div>
        <div>
          <p>Once it is locked, nobody can change the rule, the amount or the workers, including you. After the last day you can take back what was not used.</p>
          <button disabled={!ready} onClick={lock}>{ready ? "Lock it and start watching" : problems.length > 0 ? "Fix the list first" : "Add workers first"}</button>
          {problem && <p role="alert">{problem}</p>}
        </div>
      </section>
    </>
  );
}

type StepperProps = { label: string; value: number; step: number; min: number; max: number; note?: string; onChange: (value: number) => void };

function Stepper({ label, value, step, min, max, note, onChange }: StepperProps) {
  return (
    <div className={styles.stepper} role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        <button aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
        <output>{number(value)}</output>
        <button aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
      </div>
      {note && <small>{note}</small>}
    </div>
  );
}

const onConnection = (changed: () => void) => {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
};

function Opening({ saved }: { saved: SavedFund }) {
  const [step, setStep] = useState<StepId | null>(null);
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState("");
  const online = useSyncExternalStore(onConnection, () => navigator.onLine, () => true);
  const { name } = getCity(saved.city);
  if (saved.locked && saved.fundId !== null) return <Locked saved={saved} fundId={saved.fundId} />;

  const plan = { city: saved.city, days: saved.days, times: saved.times, amount: BigInt(saved.dollars) * 1_000_000n, workers: saved.workers.map(({ address }) => address) };
  const run = async () => {
    setRunning(true);
    setProblem("");
    let fundId = saved.fundId;
    try {
      fundId = await openFund(plan, fundId, connectOrganisation(organisationKey()), {
        onStep: setStep,
        onCreated: (id) => saveFund({ ...saved, fundId: id }),
      });
      saveFund({ ...saved, fundId, locked: true });
    } catch (error) {
      console.warn(error);
      setProblem(explainError(error));
      setRunning(false);
    }
  };
  const reached = openSteps.findIndex(({ id }) => id === step);
  return (
    <section className={styles.opening}>
      <div>
        <h1>{running ? `Locking your ${name} fund` : problem ? "It stopped before the end" : `Ready to lock your ${name} fund`}</h1>
        <p>{number(Number(depositFor(plan) / 1_000_000n))} test dollars for {plural(saved.workers.length, "worker")}, {plural(saved.times, "heatwave")}, {number(saved.days)} days.</p>
        {!online && <p className={styles.problem} role="status">You are offline. Waiting for your internet connection.</p>}
        <p>{running ? "This takes one to two minutes. If the page closes, open it again and it carries on." : problem ? "Nothing is lost. It carries on from the same step." : "We give you the test dollars and pay the network's fees."}</p>
        {problem && <p className={styles.problem} role="alert">{problem}</p>}
        {!running && (
          <div className={styles.tools}>
            <button className={styles.main} disabled={!online} onClick={run}>{problem || saved.fundId !== null ? "Carry on" : "Start"}</button>
            <button onClick={() => saveFund(null)}>Go back and start again</button>
          </div>
        )}
      </div>
      <ol className={styles.steps} aria-live="polite">
        {openSteps.map(({ id, label }, i) => (
          <li key={id} data-state={i < reached ? "done" : i === reached && running ? "now" : "next"}>
            {label}<span>{i < reached ? "Done" : i === reached && running ? "Working…" : ""}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Locked({ saved, fundId }: { saved: SavedFund; fundId: number }) {
  const { name } = getCity(saved.city);
  const saveKey = () => download(`heatpay-fund-${fundId}-key.txt`, `HeatPay fund ${fundId}, ${name}\n\nKeep this file private. Whoever has it can take the fund's unused money after its last day.\n\nTo take back unused money, open ${location.origin}/funds/${fundId} after the last day and choose this file.\n\nWallet key: ${organisationKey()}\n`, "text/plain");
  return (
    <>
      <section className={`${styles.opening} ${styles.locked}`}>
        <div>
          <h1>It is locked. Fund&nbsp;{fundId} is watching {name}.</h1>
          <p>You do not need to do anything else. If unusual heat is forecast, {plural(saved.workers.length, "worker")} will be paid.</p>
          <div className={styles.tools}><Link className={styles.main} href={`/funds/${fundId}`}>See your fund</Link></div>
        </div>
        <div className={styles.keep}>
          <h2>Save these two files now</h2>
          <p><strong>The workers&apos; links.</strong> Each worker has their own page with their message and payment. Send each person only their own link, with WhatsApp below or any other way.</p>
          <button onClick={() => download(`heatpay-fund-${fundId}-links.csv`, linksFile(saved.workers, fundId, location.origin), "text/csv")}>Save the links</button>
          <p><strong>The fund&apos;s key.</strong> After the last day, your fund&apos;s page has a button to take back unused money. It works in this browser, or with this file if the browser is cleared. Keep it private.</p>
          <button onClick={saveKey}>Save the key</button>
          <p><button className={styles.plain} onClick={() => saveFund(null)}>Remove the names from this browser and start another fund</button></p>
        </div>
      </section>
      <Invite saved={saved} fundId={fundId} />
    </>
  );
}

/** One tap for each worker. The message opens in the organisation's own WhatsApp, so we never see the number. */
function Invite({ saved, fundId }: { saved: SavedFund; fundId: number }) {
  const invited = saved.invited ?? [];
  const send = ({ name, phone, address }: Worker) => {
    const text = invitation({ name, city: saved.city, dollars: saved.dollars, link: workerLink(location.origin, fundId, address) });
    window.open(whatsappLink(whatsappNumber(phone, saved.city), text), "_blank", "noopener,noreferrer");
    const latest = getSavedFund() ?? saved;
    if (!latest.invited?.includes(address)) saveFund({ ...latest, invited: [...(latest.invited ?? []), address] });
  };
  return (
    <section className={styles.invite}>
      <h2>Send each worker their link</h2>
      <p>Each button opens your own WhatsApp with the message written. Check the number, then press send. The worker opens the link and taps “Tell me when I am paid”. After that, their phone tells them by itself.</p>
      <ul>
        {saved.workers.map((worker) => {
          const number = whatsappNumber(worker.phone, saved.city);
          const done = invited.includes(worker.address);
          return (
            <li key={worker.address}>
              <span><strong>{worker.name}</strong><br />{number ? `+${number}` : "No number. WhatsApp will ask who to send it to."}</span>
              <button data-done={done} onClick={() => send(worker)}>{done ? "Send again" : "Send on WhatsApp"}</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
