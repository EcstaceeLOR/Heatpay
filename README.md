<p align="center"><img src="web/public/icon-192.png" alt="" width="84"></p>
<h1 align="center">HeatPay</h1>
<p align="center"><strong>Outdoor workers, paid before the heat arrives. So they can afford to stay home.</strong></p>

<p align="center">
  <a href="https://heatpay-one.vercel.app"><strong>Open the live app</strong></a> ·
  <a href="https://youtu.be/wJ9xba-c70A"><strong>Watch the demo (2 min 7 s)</strong></a> ·
  <a href="https://youtu.be/IxJabAI2KHI"><strong>Watch the pitch (2 min 14 s)</strong></a> ·
  <a href="https://heatpay-one.vercel.app/replay">Replay a real heatwave</a> ·
  <a href="#run-it-yourself">Run it yourself</a> ·
  <a href="#check-it-yourself">See the transactions</a>
</p>

<p align="center">
  <a href="https://github.com/EcstaceeLOR/Heatpay/actions/workflows/checks.yml"><img src="https://github.com/EcstaceeLOR/Heatpay/actions/workflows/checks.yml/badge.svg?branch=main" alt="Checks"></a>
  <a href="https://github.com/EcstaceeLOR/Heatpay/actions/workflows/daily.yml"><img src="https://github.com/EcstaceeLOR/Heatpay/actions/workflows/daily.yml/badge.svg" alt="Daily forecast"></a>
</p>

**HeatPay turns a weather forecast into a payment.** An NGO, union or cooperative locks money for its outdoor workers. When a Bittensor forecast shows three unusually hot days coming, a smart contract pays every worker, days before the heat. No claim forms, no approvals, and nobody can change the rule once the money is locked.

**It has already happened.** On 28 December 2026 the morning's forecast showed unusual heat coming to Beitbridge, Zimbabwe. HeatPay paid all 20 workers on the list 36 seconds after the forecast went in, two days before the first hot day. The forecast and the transactions were real. The money was test money, and the workers were made up.

![HeatPay's front page. It says that HeatPay pays outdoor workers before a heatwave arrives, beside today's forecast for Beitbridge](docs/images/home.webp)

| At a glance | |
| --- | --- |
| **What it is** | Automatic heatwave payments for people who work outdoors and are paid by the day |
| **Who it is for** | NGOs, unions, cooperatives and employers that want to protect their workers |
| **What is new** | The money moves before the disaster, by a public rule that nobody can bend, the organisation included |
| **Why Bittensor** | One subnet forecasts the heat, one finds official warnings, one runs the AI, and Bittensor's EVM holds the money and pays |
| **Where it runs** | Live every day on Bittensor's EVM test network, for 14 towns in Africa, Europe and the Middle East |
| **How often it was right** | 14 of 18 payments in our first test on past forecasts, 5 of 8 on new towns. [We show every miss](#how-often-is-it-right) |

**Watch it work.** Both videos have large words on screen and no voice.

<table>
  <tr>
    <td width="50%"><a href="https://youtu.be/wJ9xba-c70A"><img src="docs/images/video-demo.webp" alt="Watch the demo: one fund, start to finish"></a></td>
    <td width="50%"><a href="https://youtu.be/IxJabAI2KHI"><img src="docs/images/video-pitch.webp" alt="Watch the pitch: HeatPay, paid before the heat"></a></td>
  </tr>
</table>

**Contents:** [The problem](#the-problem) · [How it works](#how-heatpay-solves-it) · [What a worker sees](#what-a-worker-sees) · [Why Bittensor](#why-it-needs-bittensor) · [How often it is right](#how-often-is-it-right) · [Check it yourself](#check-it-yourself) · [Guarantees](#what-the-contract-guarantees) · [Who pays](#who-pays-and-where-we-start) · [Architecture](#architecture) · [Run it yourself](#run-it-yourself) · [Real money](#ready-for-real-money) · [Limits](#what-to-know-before-trusting-it)

## The problem

Amina sells fruit at the roadside in Kano. A day out there is a day's pay. Then the heat comes.

![Amina's choice. Stay home, and there is no money. Go to work, and risk her life](docs/images/problem.webp)

*Amina is an invented character, but her choice is real.* Heat at work is linked to [22.85 million injuries and 18,970 deaths every year](https://www.ilo.org/resource/news/more-workers-ever-are-losing-fight-against-heat-stress), says the International Labour Organization. Many people know the danger and go to work anyway, because they cannot lose the day.

| What exists today | Why it does not help Amina on the day |
| --- | --- |
| **Heat warnings** | They tell her to stay home. They do not pay her to. |
| **Aid after a disaster** | It needs people to assess, approve and send. By then the heat has passed. |
| **Her own savings** | On a day's pay, there may be none. |

Yet a heatwave is one of the few disasters that can be seen coming, days ahead. And paying early can work: in [a pilot in Dhaka](https://www.anticipation-hub.org/news/the-story-of-heatwave-anticipatory-action-in-dhaka-bangladesh), mostly outdoor workers got about €45 ahead of the heat, and 86% spent most of it on food.

![So pay her before. A week of days with three hot ones, and the money arriving on Monday, before them](docs/images/before.webp)

## How HeatPay solves it

<table>
  <tr>
    <td width="42%"><img src="docs/images/step-1.webp" alt="Choosing a town. Each one shows the temperature above which a day is unusual there"></td>
    <td><h3>1. Pick a town</h3>Every town has its own limit for each day of the year: 35°C, or the hottest 5% of days at that time of year if that is higher. A normal day in one place can be a dangerous surprise in another.</td>
  </tr>
  <tr>
    <td width="42%"><img src="docs/images/step-3.webp" alt="Four workers on the list, each with their wallet address"></td>
    <td><h3>2. Add the workers</h3>Choose the amount for each heatwave, then paste a list or open a spreadsheet. Names and phone numbers stay in the organisation's browser. Our server never receives them.</td>
  </tr>
  <tr>
    <td width="42%"><img src="docs/images/step-4.webp" alt="The fund being locked, step by step"></td>
    <td><h3>3. Lock the money</h3>From here nobody can change the rule, the amount or the list. What is not used goes back to the organisation after the last day.</td>
  </tr>
  <tr>
    <td width="42%"><img src="docs/images/step-5.webp" alt="The Zeus forecast of 28 December 2026 for Beitbridge. Three days in a row are above the limit, so the rule is met"></td>
    <td><h3>4. The forecast comes in</h3>Every morning HeatPay sends the day's Zeus forecast to the contract. The contract checks the rule itself: three days in a row above the limit, starting 2 to 5 days ahead. This is the real forecast of 28 December.</td>
  </tr>
  <tr>
    <td width="42%"><img src="docs/images/step-6.webp" alt="20 of 20 workers paid, 36 seconds after the forecast was sent"></td>
    <td><h3>5. Everyone is paid</h3>The same amount goes to every worker's own wallet, up to 100 people in one transaction. Their phones tell them that the money is there, and which days to stay home.</td>
  </tr>
</table>

## What a worker sees

A worker gets one link, by WhatsApp or any other way. There is no account, no form and no app to install. One tap turns on alerts, and one tap changes the language. Speakers of Hausa and French have checked the wording.

![Four phone screens. A worker is on the list. The same page in Hausa. A real alert that says you have been paid, please stay home. The page after a payment, with the days to stay home](docs/images/phones.webp)

A worker who never opens the link is still paid.

## Why it needs Bittensor

HeatPay needs a good forecast every day, a way to compare it with what others say, and a place to keep the money where nobody can touch it. Bittensor has all of these in one network.

| Part of Bittensor | What it does here | If it fails | Code |
| --- | --- | --- | --- |
| **Zeus** (subnet 18) | Gives the forecast. Nothing else can release money. | No payment until a forecast arrives. The job tries several times each morning. | [zeus.ts](web/src/lib/zeus.ts), [daily.ts](web/src/lib/daily.ts) |
| **Desearch** (subnet 22) | Finds warnings from national weather services, and local news, about the same days. | Payments are not affected. | [warnings.ts](web/src/lib/warnings.ts) |
| **Chutes** (subnet 64) | Runs the AI that compares those warnings with the forecast, and words the worker's message in English. Our code fills in the amount, town and days, and checks the wording. | Workers read a fixed message. Payments are not affected. | [warnings.ts](web/src/lib/warnings.ts), [message.ts](web/src/lib/message.ts) |
| **EVM test network** (chain 945) | Holds the money, checks the rule and pays. | Nothing moves until it is back. | [HeatPay.sol](contracts/src/HeatPay.sol), [HeatRule.sol](contracts/src/HeatRule.sol) |

**AI never decides who gets paid.** It explains and compares. The decision is a few lines of public code that give the same answer every time:

```solidity
// HeatRule.sol: three days in a row above the limit, inside the 2 to 5 day window.
for (uint256 i; i < FORECAST_DAYS; ++i) {
    uint256 day = forecastDay + MIN_LEAD_DAYS + i;
    // Days before `earliestStart` cannot be part of a new spell.
    hotInARow = day >= earliestStart && highs[i] > limits[i] ? hotInARow + 1 : 0;
    if (hotInARow == HOT_DAYS) return day + 1 - HOT_DAYS;
}
```

## How often is it right?

We replayed archived Zeus forecasts through the rule and compared them with the temperatures that followed. A payment counts as right when at least 2 of its 3 days were hot.

| Test | Payments | Right | Heatwaves paid before they began |
| --- | ---: | ---: | ---: |
| 10 cities, June to December 2026 | 18 | **14** | 8 of 17 |
| 10 new towns, tried after the rule was fixed | 8 | **5** | 3 of 4 |

**Expect something nearer 5 of 8** until there is more data. In the first test, 7 of the 17 heatwaves were never paid. For six of the new towns we published the names before opening their data, so that we could not pick the ones that looked good.

[Every hit, false alarm and miss is on the site](https://heatpay-one.vercel.app/results). [The method, the data and its limits](heatwave-test/README.md) are in this project, and a test makes sure the contract pays on exactly the days the study says it should.

## Check it yourself

**The payment of 28 December 2026, from start to finish.** [The fund's page](https://heatpay-one.vercel.app/funds/2) reads it from the network.

| UTC | What happened | Transaction |
| --- | --- | --- |
| 27 Dec, 11:05:00 | An organisation opens a fund for Beitbridge | `0xf0d6d0e4d1dc20bf5eb3396751d64bafb8e37325b27386a18dde1c58558f70d7` |
| 27 Dec, 11:05:12 | 20 workers are added | `0x40aa6f8a4bcfb39a0fc7591acc36f546bc3368a1d255b878093e7734d3f93c09` |
| 27 Dec, 11:05:24 | The money is locked | `0x6eba656cf32722275c6126dc686642541caf45cf598e14275a4a3cd9916e7740` |
| 28 Dec, 06:09:36 | The day's Zeus forecast arrives | `0x43056238a76795773ba90ea486a97bd694a7dd4d7dbe2660f7bff0f39121b29f` |
| 28 Dec, 06:09:48 | The rule is met, and the money is unlocked | `0x8089f48c084dd426061ada2f63e905aa5d0d50ed4a21da42042b6c693551eed3` |
| 28 Dec, 06:10:12 | **All 20 workers are paid** | `0xbca26b3627a67499e99adf50c4b74b7b025b42671bc4ef11e00261d5802bd33f` |

This proves that the payment works, not that the forecast was right, because the money went out before the heat. The network fee for paying all 20 was 0.0064 test TAO.

**Unused money goes back.** On 30 December 2026 we ran a whole fund, from opening it to returning the last 20 test dollars: `0xfc85f7ce4de55cf05d0b389b1468bb69b72022eaf13004864123c56550b0ae75`. It ran on the replay contract, which is the same code with a calendar we can move.

You can look up any of these without trusting us. With [Foundry](https://getfoundry.sh) installed:

```sh
cast receipt 0xbca26b3627a67499e99adf50c4b74b7b025b42671bc4ef11e00261d5802bd33f --rpc-url https://test.chain.opentensor.ai
```

| Contract on chain 945 | Address |
| --- | --- |
| **HeatPay**: funds, the rule, forecasts and payments | `0x5b54d1c28556ff330e602a6ce5fec6aa3f13daf4` |
| **TestDollar**: free test money with no value | `0x3604dd6729f6f907e23e80c26c851cc122bde4be` |
| **ReplayHeatPay**: the same rules, for past events only | `0x1c4b0dadc6fc1f0c9b207c295ef1cd24bcbbba02` |

They are also in [`deployments.json`](deployments.json).

## What the contract guarantees

These rules are enforced on the network, not only on the website.

- **Locked means locked.** Once a fund is active, nobody can change its rule, limits, amount or list of workers, including the organisation and us.
- **Everyone or no one.** Money is released only when there is enough to pay every worker, so the first names on the list have no advantage.
- **Each worker is paid once per payout.** Another payout needs another hot spell, starting more than 7 days after the last one that was paid.
- **One bad wallet cannot block the rest.** If a payment to someone is refused, it is kept for them and the others are still paid.
- **Promised money stays promised.** It leaves the fund's balance when the rule is met, so it can never be refunded to the organisation.
- **No waiting for us.** Once a forecast is in, anyone can ask the contract to check the rule and pay. No special key is needed.
- **Nobody is in charge.** The contract has no owner, no pause switch and no upgrades. The only special key can submit one forecast per town per day. It cannot take money or change a fund.

## Who pays, and where we start

**The money already exists.** The World Food Programme alone paid out [more than $35 million ahead of disasters in 2025](https://www.wfp.org/publications/anticipatory-action-year-focus-2025). The demand is growing too: in India, heat cover for women in informal work went [from 21,000 people in 2023 to 250,000 in 2025](https://social-justice-coalition.ilo.org/node/773).

**Who would use it.** NGOs, unions, cooperatives and employers that already support their members with cash. They bring the money, the list and the trust. HeatPay brings the forecast, the rule and the payment. The plan is to charge the organisation a small fee, and never the worker.

**Where we want to start.** One market association or cooperative in northern Nigeria, with 50 to 200 workers, before the hot season of March to May. HeatPay already covers Kano, Katsina, Sokoto, Maiduguri and Yola, and its messages are ready in Hausa.

**How it grows.** A new town needs a small file of past temperatures, not a new product, and one organisation can bring hundreds of workers at once.

## Architecture

![How HeatPay fits together. The money path: the organisation locks money in HeatPay.sol on Bittensor's EVM. Zeus, subnet 18, gives the forecast to a daily job on GitHub Actions, which sends the daily highs to the contract. The contract checks the rule and pays the workers' wallets. The message path: Desearch, subnet 22, finds weather warnings, Chutes, subnet 64, compares them with the forecast, and the website shows them beside what the contract did, and alerts the workers' phones. The message path can never start or stop a payment.](docs/images/architecture.webp)

There is no database of funds or payments. The network holds the truth, and the website reads it from there.

**One morning, step by step**

```mermaid
sequenceDiagram
    participant Job as Daily job
    participant Zeus as Zeus (SN18)
    participant Contract as HeatPay.sol
    participant Workers as Workers' wallets
    participant Site as Website
    participant Phone as Workers' phones
    Job->>Zeus: What is today's forecast?
    Zeus-->>Job: Temperatures for the coming days
    Job->>Contract: Daily highs + a fingerprint of the full reply
    Job->>Contract: Is the rule met?
    alt Three unusual days in a row
        Contract->>Contract: Set the money aside for every worker
        Job->>Contract: Pay them
        Contract->>Workers: The same amount each
        Site->>Contract: Who was paid?
        Site->>Phone: You have been paid. Please stay home
    else Not met
        Contract-->>Job: Nothing moves
    end
```

**Who can do what**

| Who | Can | Cannot |
| --- | --- | --- |
| **The organisation** | Open a fund, add money, take back what is unused after the last day | Change a locked fund, or take the money out early |
| **Our daily job** | Submit one forecast per town per day | Take money, change a fund, or replace a forecast it has sent |
| **Anyone** | Ask the contract to check the rule and pay, and read every step | Make it pay without a forecast that meets the rule |
| **The AI and the search** | Explain, compare and link to official warnings | Start, stop or change a payment |
| **Our server** | Send alerts, and help new organisations with network fees | See workers' names or phone numbers |

**Where to look in the code**

| File or folder | What it does |
| --- | --- |
| [`contracts/src/HeatPay.sol`](contracts/src/HeatPay.sol) | The whole life of a fund: open, lock, forecast, pay, refund |
| [`contracts/src/HeatRule.sol`](contracts/src/HeatRule.sol) | The heat rule, on its own so that it is easy to check |
| [`contracts/test/`](contracts/test) | Contract tests. [`Season.t.sol`](contracts/test/Season.t.sol) replays a whole season of forecasts |
| [`web/src/lib/`](web/src/lib) | Forecasts, warnings, messages, alerts and talking to the network |
| [`web/src/app/`](web/src/app) | The screens: [start a fund](web/src/app/start), [a fund's page](web/src/app/funds), [a worker's page](web/src/app/w), [results](web/src/app/results) |
| [`heatwave-test/`](heatwave-test) | The study behind the rule, with its data |
| [`docs/OPERATING.md`](docs/OPERATING.md) | Running your own copy: the daily job, alerts, hosting and deploying |

**Built with** Solidity 0.8.24, Foundry and OpenZeppelin, Next.js 16, React 19, TypeScript and viem.

## Run it yourself

### Try the live app

Nothing to install, and no wallet needed.

1. Open [heatpay-one.vercel.app/start](https://heatpay-one.vercel.app/start) and pick a town.
2. Press **Use 20 made-up workers**, then **Lock it and start watching**.
3. Choose **A test wallet**. The site makes one for you and pays the network fees. Locking takes one to two minutes.
4. Open one of the workers' links, on your phone if you like, and change the language.
5. To see money move without waiting for a heatwave, open [the replay](https://heatpay-one.vercel.app/replay) or [the fund that paid on 28 December](https://heatpay-one.vercel.app/funds/2).

### Run the website on your computer

You need [Git](https://git-scm.com) and [Node.js 24](https://nodejs.org). No keys, no wallet and no account.

```sh
git clone https://github.com/EcstaceeLOR/Heatpay.git
cd Heatpay/web
npm ci
npm run dev
```

Open http://localhost:3000. The first page can take a minute while it is prepared.

Your copy reads the live contracts, so you see the real funds, today's forecasts and the real payments. Some things need your own keys, and are off without them:

| To use this on your copy | Add this to `web/.env.local` |
| --- | --- |
| Open a fund with a test wallet | `GAS_PRIVATE_KEY`, a wallet with a little test TAO |
| Weather warnings beside a fund | `DESEARCH_API_KEY` and `CHUTES_API_KEY` |
| Fetch and submit forecasts | `ZEUS_API_KEY` and `FORECASTER_PRIVATE_KEY`, with your own contract |

Every setting is explained in [`.env.example`](.env.example) and [the operating guide](docs/OPERATING.md#settings).

### Run the tests

```sh
# The app. From Heatpay/web:
npm test

# The contracts. From Heatpay, with Foundry installed (https://getfoundry.sh):
git submodule update --init --recursive
cd contracts
forge test
```

There are 62 contract tests and 224 app tests. All of them run on every push, together with a check that the published results still match the data.

### Deploy your own

```sh
cd contracts
forge build
cd ../web
npm run deploy -- TestDollar
npm run deploy -- HeatPay <token address> <forecaster address>
npm run try-testnet          # a whole fund with 101 made-up workers
```

You need a wallet with test TAO, and its key in `contracts/.env`. [The operating guide](docs/OPERATING.md) covers this, the daily job, alerts and hosting.

### If something goes wrong

| What you see | What to do |
| --- | --- |
| PowerShell says that scripts are disabled | Type `npm.cmd` instead of `npm`. |
| "Opening funds is not switched on here" | Your copy has no `GAS_PRIVATE_KEY`. Use the live app, or add one. |
| `npm ci` warns about the version of Node.js | Install Node.js 24. |
| `forge test` cannot find OpenZeppelin or forge-std | Run `git submodule update --init --recursive` first. |
| A page says it could not reach the network | The public test network is sometimes slow. Wait a moment and reload. |
| A fund's page has no weather warnings | Your copy has no Desearch or Chutes key. Payments and proof still show. |

## Ready for real money?

Not yet. This is where it stands.

| Area | Where it stands |
| --- | --- |
| ✅ **Runs by itself** | A new forecast for 14 towns every morning, with several tries and a second timer as a backup. |
| ✅ **Handles a real group** | We paid 101 workers from one fund on the test network. |
| ✅ **Low fees** | Paying 20 workers cost 0.0064 test TAO. |
| ✅ **No admin keys** | Nothing to hand over, and nothing to steal except the right to submit forecasts. |
| ✅ **Works with real phones** | Real testers received the alerts on their own phones. |
| ⬜ **Outside audit** | The contracts have tests and our own review only. |
| ⬜ **A real digital dollar** | The contract accepts a standard token, chosen when it is deployed. Today it is test money. |
| ⬜ **Turning it into cash** | Workers would need a licensed payment company to turn digital dollars into mobile money. We have not built that link. |
| ⬜ **Text messages** | Alerts need a smartphone with internet. |
| ⬜ **More than one messenger** | One key of ours delivers the forecast. Several independent ones would be safer. |

**What comes next:** a first group in northern Nigeria using test money beside real weather, asking them what a day's work is worth, then an audit, a cash-out partner and text messages.

## What to know before trusting it

**About the protection**

- **It covers unusual heat, not all dangerous heat.** A hot day that is normal for the season can still harm people, and it does not trigger a payment.
- **It makes mistakes.** Some payments are false alarms, and some heatwaves are missed. [See every result](https://heatpay-one.vercel.app/results).
- **You trust us to deliver the forecast honestly and on time.** If none arrives, nobody is paid. The daily highs are public on the network, with a fingerprint of Zeus's full reply, so anyone can compare them with the [forecast archive](https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts) later.
- **Weather warnings are found by a search and compared by an AI,** so they can be wrong. They never affect a payment.

**About this test version**

- **It has not been audited.** Do not use it with real money.
- **Wallet addresses, amounts and payments are public.** Names and phone numbers stay in the organisation's browser, unless it sends a link with WhatsApp.
- **A test wallet's key lives in the browser.** If the browser's data and the saved key file are both lost, unused money cannot be taken back.
- **We pay the network fees only for funds with up to 100 workers,** oldest first. A bigger fund still works, but someone else must send its payments.
- **The wallet that helps new organisations with fees holds little.** If someone uses it up, the site cannot open new funds until we refill it. Funds that are already locked are still paid, from another wallet.

## Credits and licence

Weather forecasts are powered by [Zeus](https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts), whose archive is shared under CC BY-SA 4.0. Past temperatures are ERA5 (Copernicus Climate Change Service), through [Open-Meteo](https://open-meteo.com/), CC BY 4.0. [Full data credits](heatwave-test/README.md#data-credits).

The code is under the [Apache 2.0](LICENSE) licence.
