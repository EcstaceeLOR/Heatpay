"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ChangeEvent, type ReactNode } from "react";
import type { Address } from "viem";
import { Brand } from "@/app/Brand";
import { MyFunds } from "@/app/MyFunds";
import { WalletPicker } from "@/app/WalletPicker";
import { connectOrganisation, connectWallet, readMoney } from "@/lib/browserChain";
import { heatPayAddress, testDollarAddress } from "@/lib/chain";
import { cityIds, countries, getCity, heatLimits, type CityId } from "@/lib/cities";
import { explainError } from "@/lib/explainError";
import { longDate } from "@/lib/fundView";
import { addWallet } from "@/lib/knownWallets";
import { depositFor, getDollars, openFund, openSteps, ownWalletSteps, type StepId } from "@/lib/openFund";
import { connectOwnWallet, shortAddress, type OwnWallet } from "@/lib/ownWallet";
import { getPastFunds, getSavedFund, NO_FUNDS, onSavedFund, organisationKey, putAside, saveFund, savePastFund, type SavedFund } from "@/lib/savedFund";
import { sendLinks } from "@/lib/sendList";
import { linksFile, madeUpWorkers, readWorkers } from "@/lib/workerList";
import { Invite, PhoneCodes } from "./Invite";
import styles from "./start.module.css";

const DAYS_IN_MONTH = 30;
const number = (value: number) => value.toLocaleString("en");
const plural = (count: number, word: string) => `${number(count)} ${word}${count === 1 ? "" : "s"}`;

type Props = { today: number; town: CityId };

/** `again` is the number of an earlier fund, to send its workers their links again. */
export function StartFund({ again, ...props }: Props & { again: number | null }) {
  const saved = useSyncExternalStore(onSavedFund, getSavedFund, () => null);
  const past = useSyncExternalStore(onSavedFund, getPastFunds, () => NO_FUNDS);
  const earlier = again !== null && saved?.fundId !== again ? past[again] : undefined;
  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <Brand />
        <span>Test version. The money has no value.</span>
        {(!saved || saved.locked || earlier) && <MyFunds />}
      </header>
      {earlier ? <Locked key={again} saved={earlier} fundId={again!} past /> : saved ? <Opening saved={saved} /> : <Form {...props} />}
    </main>
  );
}

function Form({ today, town }: Props) {
  const [city, setCity] = useState(town);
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
          <p id="workers-help">Put one worker on each line: name, phone number, wallet address. Commas or spaces between them both work, and you can paste from a spreadsheet.</p>
          <div className={styles.tools}>
            <label className={styles.file}>Open a CSV file<input id="workers-file" type="file" accept=".csv,.txt,text/csv,text/plain" onChange={readFile} /></label>
            <button onClick={() => setList(madeUpWorkers(20))}>Use 20 made-up workers</button>
          </div>
          <p className={styles.small}><strong>Names and phone numbers stay in this browser.</strong> We never receive them. Wallet addresses and payments are public on the network.</p>
        </div>
        <div>
          <textarea id="workers" aria-describedby="workers-help workers-found" value={list} onChange={(event) => setList(event.target.value)} rows={9} wrap="off" spellCheck={false} autoComplete="off" placeholder="Tendai Moyo, +263 77 555 0101, 0x…" />
          <div id="workers-found" className={styles.found} aria-live="polite">
            <strong>{list.trim() ? `${plural(workers.length, "worker")} ready` : "No workers yet"}</strong>
            {problems.length > 0 && (
              <ul className={styles.problems}>
                {problems.slice(0, 4).map((each) => <li key={each}>{each}</li>)}
                {problems.length > 4 && <li>And {problems.length - 4} more.</li>}
              </ul>
            )}
          </div>
          {workers.length > 0 && (
            <>
              <p className={styles.small}>Check that each person is beside their own wallet. A payment cannot be undone.</p>
              <ol className={styles.read} tabIndex={0} aria-label="The workers we read from your list">
                {workers.map(({ name: who, phone, address }) => (
                  <li key={address}><strong>{who}</strong><span>{phone || "No number"}</span><code>{address.slice(0, 6)}…{address.slice(-4)}</code></li>
                ))}
              </ol>
            </>
          )}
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
  /** Who pays. A fund that has begun can only go on with the wallet it began with. */
  const [way, setWay] = useState<"own" | "made" | null>(saved.fundId === null ? null : saved.wallet ? "own" : "made");
  const [own, setOwn] = useState<OwnWallet | null>(null);
  const [asking, setAsking] = useState(false);
  const [step, setStep] = useState<StepId | null>(null);
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState("");
  const online = useSyncExternalStore(onConnection, () => navigator.onLine, () => true);
  const { name } = getCity(saved.city);
  if (saved.locked && saved.fundId !== null) return <Locked saved={saved} fundId={saved.fundId} />;

  const plan = { city: saved.city, days: saved.days, times: saved.times, amount: BigInt(saved.dollars) * 1_000_000n, workers: saved.workers.map(({ address }) => address) };
  const deposit = depositFor(plan);
  const total = `${number(Number(deposit / 1_000_000n))} test dollars`;
  const run = async () => {
    if (way === "own" && !own) return;
    setRunning(true);
    setProblem("");
    const fund = { ...saved, wallet: own?.address };
    let fundId = saved.fundId;
    try {
      const chain = own ? connectWallet(own, setAsking) : connectOrganisation(organisationKey());
      fundId = await openFund(plan, fundId, chain, {
        onStep: setStep,
        onCreated: (id) => saveFund({ ...fund, fundId: id }),
      });
      saveFund({ ...fund, fundId, locked: true });
    } catch (error) {
      console.warn(error);
      setProblem(explainError(error));
      setRunning(false);
    }
  };
  const connected = (wallet: OwnWallet) => {
    const wrong = saved.wallet && saved.wallet.toLowerCase() !== wallet.address.toLowerCase();
    setProblem(wrong ? `This fund was started with the wallet ${shortAddress(saved.wallet!)}. Choose that one in your wallet app, then connect again.` : "");
    if (wrong) return;
    setOwn(wallet);
    addWallet(wallet.address);
  };
  const steps = way === "own" ? ownWalletSteps : openSteps;
  const reached = steps.findIndex(({ id }) => id === step);
  const go = problem || saved.fundId !== null ? "Carry on" : way === "own" ? `Send ${total}` : "Start";
  return (
    <section className={styles.opening}>
      <div>
        <h1>{running ? `Locking your ${name} fund` : problem ? "It stopped before the end" : `Ready to lock your ${name} fund`}</h1>
        <p>{total} for {plural(saved.workers.length, "worker")}, {plural(saved.times, "heatwave")}, {number(saved.days)} days.</p>
        {!online && <p className={styles.problem} role="status">You are offline. Waiting for your internet connection.</p>}
        {running && <p role="status">{asking ? <strong>Your wallet is asking you to confirm. Look for its window, or its icon at the top of your browser.</strong> : "This takes one to two minutes. If the page closes, open it again and it carries on."}</p>}
        {!running && problem && <p>Nothing is lost. It carries on from the same step.</p>}
        {!running && way === null && (
          <div className={styles.ways}>
            <h2>Which wallet should pay?</h2>
            <div>
              <button className={styles.main} onClick={() => setWay("own")}>My own wallet</button>
              <p>In MetaMask or another wallet app. You confirm every step there, as you would with real money.</p>
            </div>
            <div>
              <button className={styles.main} onClick={() => setWay("made")}>A test wallet</button>
              <p>We make one for you in this browser. There is nothing to install or confirm.</p>
            </div>
          </div>
        )}
        {!running && way === "made" && !problem && <p>We give you the test dollars and pay the network&apos;s fees.</p>}
        {!running && way === "own" && !own && <div className={styles.tools}><WalletPicker connect={async (wallet) => connected(await connectOwnWallet(wallet))} /></div>}
        {problem && <p className={styles.problem} role="alert">{problem}</p>}
        {!running && way !== null && (
          <>
            {own ? (
              <OwnMoney wallet={own} needed={deposit} workers={saved.workers.length} days={saved.days}>
                <button className={styles.main} disabled={!online} onClick={run}>{go}</button>
              </OwnMoney>
            ) : way === "made" && (
              <div className={styles.tools}><button className={styles.main} disabled={!online} onClick={run}>{go}</button></div>
            )}
          </>
        )}
        {!running && (
          <div className={styles.back}>
            {way !== null && saved.fundId === null && <button onClick={() => { setWay(null); setOwn(null); setProblem(""); }}>Choose another wallet</button>}
            <button onClick={() => saveFund(null)}>Go back and start again</button>
          </div>
        )}
      </div>
      <ol className={styles.steps} aria-live="polite">
        {steps.map(({ id, label }, i) => (
          <li key={id} data-state={i < reached ? "done" : i === reached && running ? "now" : "next"}>
            {label}<span>{i < reached ? "Done" : i === reached && running ? (asking ? "Confirm in your wallet" : "Working…") : ""}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

type OwnMoneyProps = { wallet: OwnWallet; needed: bigint; workers: number; days: number; children: ReactNode };

/** What the organisation's own wallet holds. It can only send once it has enough test dollars. */
function OwnMoney({ wallet, needed, workers, days, children }: OwnMoneyProps) {
  const [dollars, setDollars] = useState<bigint | null>(null);
  const [working, setWorking] = useState<"no" | "asking" | "sending">("no");
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let current = true;
    readMoney(wallet.address).then((money) => current && setDollars(money.dollars), (error) => current && setProblem(explainError(error)));
    return () => { current = false; };
  }, [wallet.address]);

  const get = async () => {
    setWorking("sending");
    setProblem("");
    try {
      const chain = connectWallet(wallet, (asking) => setWorking(asking ? "asking" : "sending"));
      await chain.ensureGas(workers, days);
      await getDollars(needed, chain);
      setDollars(await chain.testDollars());
    } catch (error) {
      console.warn(error);
      setProblem(explainError(error));
    }
    setWorking("no");
  };
  const amount = (value: bigint) => number(Number(value / 1_000_000n));
  return (
    <>
      <p>Your wallet <strong>{shortAddress(wallet.address)}</strong> {dollars === null ? "is connected. Reading what it holds…" : <>holds <strong>{amount(dollars)} test dollars</strong>. This fund needs {amount(needed)}.</>}</p>
      {dollars !== null && dollars < needed && (
        <>
          <p>Test dollars are free. Your wallet will ask you to confirm. We send it a little test TAO for the network&apos;s fees. With real money, you would add the dollars to your wallet yourself.</p>
          <div className={styles.tools}>
            <button className={styles.main} disabled={working !== "no"} onClick={get}>{working === "asking" ? "Confirm in your wallet…" : working === "sending" ? "Working…" : `Get ${amount(needed - dollars)} test dollars`}</button>
          </div>
        </>
      )}
      {dollars !== null && dollars >= needed && (
        <>
          <p>Your wallet will ask you to confirm about 4 times. The last one sends the money.</p>
          <div className={styles.tools}>{children}</div>
        </>
      )}
      {problem && <p className={styles.problem} role="alert">{problem}</p>}
    </>
  );
}

/** `past` is a fund that was put aside to start another one. */
function Locked({ saved, fundId, past = false }: { saved: SavedFund; fundId: number; past?: boolean }) {
  const { name } = getCity(saved.city);
  const list = { fundId, city: saved.city, dollars: saved.dollars, workers: saved.workers };
  const change = (fund: SavedFund | null) => (past ? savePastFund(fundId, fund) : saveFund(fund));
  const remember = (address: Address) => {
    const latest = (past ? getPastFunds()[fundId] : getSavedFund()) ?? saved;
    if (!latest.invited?.includes(address)) change({ ...latest, invited: [...(latest.invited ?? []), address] });
  };
  const saveKey = () => download(`heatpay-fund-${fundId}-key.txt`, `HeatPay fund ${fundId}, ${name}\n\nKeep this file private. Whoever has it can take the fund's unused money after its last day.\n\nTo take back unused money, open ${location.origin}/funds/${fundId} after the last day and choose this file.\n\nWallet key: ${organisationKey()}\n`, "text/plain");
  return (
    <>
      <section className={`${styles.opening} ${styles.locked}`}>
        <div>
          <h1>It is locked. Fund&nbsp;{fundId} is watching {name}.</h1>
          <p>You do not need to do anything else. If unusual heat is forecast, {plural(saved.workers.length, "worker")} will be paid.</p>
          <p>To find this fund again, {saved.wallet ? <>connect your wallet on the front page</> : <>open the front page in this browser</>}. It is listed there under “Your funds”.</p>
          <div className={styles.tools}>
            <Link className={styles.main} href={`/funds/${fundId}`}>See your fund</Link>
            {past ? <Link href="/start">Start another fund</Link> : <button onClick={() => putAside(saved)}>Start another fund</button>}
          </div>
        </div>
        <div className={styles.keep}>
          <h2>{saved.wallet ? "Save this file now" : "Save these two files now"}</h2>
          <p><strong>The workers&apos; links.</strong> Each worker has their own page with their message and payment. Send each person only their own link, with WhatsApp below or any other way.</p>
          <button onClick={() => download(`heatpay-fund-${fundId}-links.csv`, linksFile(saved.workers, fundId, location.origin), "text/csv")}>Save the links</button>
          {saved.wallet ? (
            <p><strong>Your wallet, {shortAddress(saved.wallet)}, is the key to this fund.</strong> After the last day, connect it on your fund&apos;s page to take back unused money.</p>
          ) : (
            <>
              <p><strong>The fund&apos;s key.</strong> After the last day, your fund&apos;s page has a button to take back unused money. It works in this browser, or with this file if the browser is cleared. Keep it private.</p>
              <button onClick={saveKey}>Save the key</button>
            </>
          )}
          <details>
            <summary>Remove the workers&apos; names from this browser</summary>
            <p>Do this on a computer that others use. Save the links first, because we cannot get the names back for you. The fund itself does not change, and you can still find it.</p>
            <button onClick={() => change(null)}>Remove the names</button>
          </details>
        </div>
      </section>
      <section className={styles.invite}>
        <div>
          <h2>Send each worker their link</h2>
          <p>Each button opens your own WhatsApp with the message written. Check the number, then press send. The worker opens the link and taps “Tell me when I am paid”. After that, their phone tells them by itself.</p>
          <Invite {...list} invited={saved.invited ?? []} onSent={remember} />
        </div>
        <PhoneCodes links={sendLinks(location.origin, list)} workers={list.workers.length} />
      </section>
    </>
  );
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
