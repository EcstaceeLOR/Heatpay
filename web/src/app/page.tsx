import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { heatPayAddress } from "@/lib/chain";
import { cityIds, countries, getCity } from "@/lib/cities";
import { longDate, shortDate, weekday } from "@/lib/fundView";
import { readTowns } from "@/lib/readTowns";
import { results, split } from "@/lib/results";
import { viewTown } from "@/lib/towns";
import { AutoRefresh } from "./AutoRefresh";
import { Brand } from "./Brand";
import { MyFunds } from "./MyFunds";
import { TownCard } from "./TownCard";
import { Scene } from "./w/[fund]/[worker]/Scene";
import styles from "./home.module.css";
import message from "./message.module.css";

const ILO = "https://www.ilo.org/resource/news/more-workers-ever-are-losing-fight-against-heat-stress";
const CODE = "https://github.com/EcstaceeLOR/Heatpay";

export default function Home() {
  const { main, fresh, south } = results;
  const newTowns = [split(fresh), split(south)].reduce((sum, group) => ({ right: sum.right + group.right.length, all: sum.all + group.right.length + group.falseAlarms.length }), { right: 0, all: 0 });
  const { right, falseAlarms, never } = split(main);
  return (
    <main>
      <AutoRefresh seconds={300} />
      <header className={styles.top}>
        <Brand />
        <nav aria-label="On this page">
          <a href="#how">How it works</a>
          <a href="#record">Track record</a>
          <a href="#towns">Towns</a>
          <a href="#questions">Questions</a>
        </nav>
        <MyFunds />
      </header>

      <div className={styles.hero}>
        <div className={styles.intro}>
          <h1>HeatPay pays outdoor workers before a heatwave arrives</h1>
          <p>So they can afford to stay home. This is a work in progress and uses test money only.</p>
          <Link className={message.button} href="/start">Start a fund</Link>
          <Link href="/funds/2">See the Beitbridge fund</Link>
          <Link href="/replay">Watch a replay: Tunis, August 2026</Link>
          <Link href="/results">See how often the rule was right</Link>
        </div>
        <Suspense fallback={<section className={styles.card} aria-busy="true"><div className={styles.cardWords}><h2>Reading today&apos;s forecast…</h2></div></section>}>
          <LiveCard />
        </Suspense>
      </div>

      <section id="how" className={styles.how}>
        <div className={styles.lead}>
          <h2>The money comes first, then the heat</h2>
          <p>Excessive heat at work causes 22.85 million injuries and 18,970 deaths a year, <a href={ILO}>says the International Labour Organization</a>. Someone paid by the day loses that pay when they stay home. HeatPay covers those days before they come.</p>
        </div>
        <Week />
        <ol className={styles.steps}>
          <li><h3>An organisation locks the money</h3><p>An NGO, a union or an employer lists its workers and locks an amount for them. After that, nobody can change the rule, the amount or the list.</p></li>
          <li><h3>We check the forecast every morning</h3><p>HeatPay reads the day&apos;s Zeus forecast and compares it with what is unusual for that town on that date.</p></li>
          <li><h3>Three unusual days release the money</h3><p>If three in a row are coming, starting 2 to 5 days ahead, a contract on the Bittensor network pays every worker the same amount.</p></li>
          <li><h3>Workers hear about it and stay home</h3><p>Their phone tells them the money is in their wallet, and which days to stay home.</p></li>
        </ol>
      </section>

      <section className={styles.workers}>
        <div className={styles.phone} role="img" aria-label="A worker's page. It says: 10 test dollars. You have been paid 10 test dollars in your wallet. Great heat is coming in Beitbridge from Wednesday 30 December to Friday 1 January. Please stay home on those days.">
          <Scene />
          <div aria-hidden="true">
            <strong className={styles.amount}>10 test dollars</strong>
            <p>You have been paid 10 test dollars in your wallet. Great heat is coming in Beitbridge from Wednesday 30 December to Friday 1 January. Please stay home on those days.</p>
          </div>
          <div className={styles.stay} aria-hidden="true"><strong>Stay home</strong><span>30</span><span>31</span><span>1</span></div>
        </div>
        <div className={styles.lead}>
          <h2>A worker only opens a link</h2>
          <p>Each worker gets their own page, sent by the organisation on WhatsApp or any other way. There is no account to make and no form to fill in.</p>
          <dl>
            <div><dt>One tap for alerts</dt><dd>Their phone then tells them when they are paid, even with the page closed.</dd></div>
            <div><dt>English, Hausa or French</dt><dd>The page opens in English. One tap changes it, and the alerts change with it.</dd></div>
            <div><dt>A message they can hear</dt><dd>A button reads the page aloud, for anyone who would rather listen.</dd></div>
            <div><dt>Money in their own wallet</dt><dd>It goes straight to them. Nobody in between can hold it back.</dd></div>
          </dl>
        </div>
      </section>

      <section id="record" className={styles.record}>
        <div className={styles.lead}>
          <h2>We tested the rule, and we show the misses</h2>
          <p>We ran it on {main.forecasts.toLocaleString("en")} past forecasts for {main.towns.length} towns, then checked what the weather really did. Forecasts can be wrong. When one is, the workers keep the money.</p>
          <p><Link href="/results">See every payout, false alarm and miss</Link></p>
          <Suspense><PaidSoFar /></Suspense>
        </div>
        <ul className={styles.tally}>
          <li><strong>{right.length} of {main.payouts.length}</strong> payouts were right</li>
          <li><strong>{falseAlarms.length}</strong> payouts were false alarms</li>
          <li><strong>{never.length} of {main.heatwaves.length}</strong> heatwaves were missed, and nobody would have been paid</li>
          <li><strong>{newTowns.right} of {newTowns.all}</strong> payouts were right on {fresh.towns.length + south.towns.length} new towns, tried after the rule was fixed</li>
        </ul>
      </section>

      <section className={styles.trust}>
        <div>
          <h2>What nobody can do</h2>
          <ul>
            <li>Change a locked fund&apos;s rule, amount or workers. Not the organisation, and not us.</li>
            <li>Stop a payment once the forecast meets the rule.</li>
            <li>Take the locked money before the fund&apos;s last day. After it, the organisation gets back what was not used.</li>
          </ul>
        </div>
        <div>
          <h2>What you still have to trust</h2>
          <ul>
            <li>That we deliver each day&apos;s Zeus forecast honestly and on time. It is public, so anyone can check it later.</li>
            <li>That unusual heat is the right thing to pay for. In a hot season, normal days can harm people too, and are not paid.</li>
            <li>Code that we tested ourselves, but that no outside expert has checked. That is why it only uses test money.</li>
          </ul>
        </div>
      </section>

      <section id="towns" className={styles.towns}>
        <div className={styles.lead}>
          <h2>{cityIds.length} towns, each with its own limit</h2>
          <p>What counts as unusual depends on the town and the date. Choose one to see the days ahead there.</p>
        </div>
        <Suspense fallback={<TownList />}><LiveTowns /></Suspense>
      </section>

      <section id="questions" className={styles.questions}>
        <h2>Questions people ask</h2>
        <div>
          <Question ask="Is this real money?">Not yet. HeatPay runs on a test network, with test dollars that have no value. Everything else is real: the forecasts, the rule, the payments and the alerts.</Question>
          <Question ask="What do I need to start a fund?">A list with each worker&apos;s name, phone number and wallet address, and a few minutes. You can also try it with made-up workers. You choose the town, the amount for each worker, and how long to watch.</Question>
          <Question ask="How does an organisation pay?">It connects its own wallet app, such as MetaMask, and confirms each step there. The last one sends the money to the fund. To only try it, use the test wallet we make in your browser.</Question>
          <Question ask="How do I find my fund again?">Press “Connect wallet” at the top of this page and choose the wallet that opened it. Your funds are listed there, with the money left in each. If you used the test wallet, open this page in the same browser.</Question>
          <Question ask="What does a worker need?">A wallet address that starts with 0x. It is free to make in an app such as MetaMask or Trust Wallet. Nobody should ever ask a worker for their recovery phrase or private key.</Question>
          <Question ask="What if no heatwave comes?">Nothing is paid out. After the last day, the organisation takes back all the money that was not used.</Question>
          <Question ask="Who sees the workers' names and numbers?">Only the organisation. They stay in its browser and we never receive them. Wallet addresses and payments are public on the network.</Question>
        </div>
      </section>

      <section className={styles.last}>
        <h2>Try it with made-up workers. It takes a few minutes.</h2>
        <Link href="/start">Open a test fund</Link>
      </section>

      <footer className={styles.foot}>
        <Brand />
        <p><a href="https://www.zeussubnet.com/">Powered by Zeus</a> weather forecasts</p>
        <p><a href={CODE}>Read the code</a></p>
        <p className={styles.hash}>Contract on Bittensor&apos;s EVM test network: {heatPayAddress}</p>
      </footer>
    </main>
  );
}

async function LiveCard() {
  await connection();
  const towns = await readTowns();
  if (towns) return <TownCard towns={towns} />;
  return <section className={styles.card}><div className={styles.cardWords}><h2>Today&apos;s forecast did not load</h2><p>The network did not answer. This page tries again by itself.</p></div></section>;
}

async function PaidSoFar() {
  await connection();
  const towns = await readTowns();
  if (!towns || towns.paid.payments === 0) return null;
  return <p><strong>So far on the test network,</strong> real forecasts have released {towns.paid.dollars.toLocaleString("en")} test dollars in {towns.paid.payments} payments to workers&apos; wallets.</p>;
}

/** The week of our first payout from a real forecast, fund 2 in Beitbridge. */
function Week() {
  const paid = 20_815;
  const days = [
    { day: paid, kind: "paid", text: "The forecast shows heat. Workers are paid." },
    { day: paid + 1, kind: "plan", text: "Time to plan" },
    { day: paid + 2, kind: "hot", text: "Stay home" },
    { day: paid + 3, kind: "hot", text: "Stay home" },
    { day: paid + 4, kind: "hot", text: "Stay home" },
  ];
  return (
    <figure className={styles.example}>
      <ol>
        {days.map(({ day, kind, text }) => <li key={day} data-kind={kind}><strong>{weekday(day)}</strong><span>{shortDate(day)}</span><p>{text}</p></li>)}
      </ol>
      <figcaption>This happened in <Link href="/funds/2">our Beitbridge fund</Link>, on {longDate(paid)}. The payments were real transactions. The workers were made up.</figcaption>
    </figure>
  );
}

async function LiveTowns() {
  await connection();
  const towns = await readTowns();
  return <TownList hot={towns ? cityIds.filter((id) => viewTown(id, towns).spell !== null) : []} />;
}

function TownList({ hot = [] }: { hot?: string[] }) {
  return (
    <ul className={styles.townList}>
      {cityIds.map((id) => (
        <li key={id} data-hot={hot.includes(id)}>
          <Link href={`/towns/${id}`}><strong>{getCity(id).name}</strong><span>{hot.includes(id) ? "Unusual heat coming" : countries[id]}</span></Link>
        </li>
      ))}
    </ul>
  );
}

function Question({ ask, children }: { ask: string; children: string }) {
  return <details><summary>{ask}</summary><p>{children}</p></details>;
}
