# HeatPay

**HeatPay pays outdoor workers before a heatwave arrives, so they can afford to stay home.**

An NGO or cooperative locks money in a fund, sets a heat rule for a city and adds its workers. When the forecast meets the rule, a smart contract pays every worker, days before the heat.

**See it live: [heatpay-one.vercel.app](https://heatpay-one.vercel.app)**. It runs on Bittensor's EVM test network, with test money only. Start with the [replay of a real heatwave](https://heatpay-one.vercel.app/replay) or [how often the rule was right](https://heatpay-one.vercel.app/results).

**First payout from a live forecast: 28 December 2026.** That morning's Zeus forecast for Beitbridge, Zimbabwe, showed three days above the town's limit, starting on 30 December. The contract unlocked the money and paid all 20 (made-up) workers 36 seconds after the forecast was sent. [See the fund and its transactions](https://heatpay-one.vercel.app/funds/2). This shows that the payment works, not that the forecast was right, because the money went out before the heat. For that, see [how often the rule was right](https://heatpay-one.vercel.app/results).

**Unused money goes back.** On 30 December 2026 we ran a whole fund on the test network, from opening it to returning the last 20 test dollars (transaction `0xfc85f7ce4de55cf05d0b389b1468bb69b72022eaf13004864123c56550b0ae75`). It ran on the replay contract, which is the same code with a calendar we can move.

## How it works

1. An organisation picks a town, an amount for each worker and an end date, adds the workers' wallet addresses, and locks the money. After that nobody can change the rule, the amount or the list.
2. Every morning our job reads that day's forecast from Zeus. It sends the town's daily highs to the contract, with a fingerprint of the full reply.
3. The contract applies the rule itself: three days in a row above the town's limit, starting 2 to 5 days ahead. The limit is 35°C, or the hottest 5% of days for that time of year if that is higher (2016 to 2025).
4. If the rule is met, the contract pays every worker the same amount, up to 100 in one transaction. Our job asks for this at once, but anyone can.
5. Each worker's phone tells them that the money has arrived and which days to stay home.

| Part of Bittensor | What it does here | If it fails | Code |
|---|---|---|---|
| **Zeus** (subnet 18) | Gives the forecast. Nothing else can release money. | No payment until a forecast arrives. The job tries several times each morning. | [zeus.ts](web/src/lib/zeus.ts), [daily.ts](web/src/lib/daily.ts) |
| **Desearch** (subnet 22) | Finds warnings from national weather services, and local news, about the same days. Each fund's page links to them. | Payments are not affected. | [warnings.ts](web/src/lib/warnings.ts) |
| **Chutes** (subnet 64) | Runs the AI that compares those warnings with the forecast, and words the worker's message in English. Our code fills in the amount, town and days, and checks the wording. | Workers read a fixed message. Payments are not affected. | [warnings.ts](web/src/lib/warnings.ts), [message.ts](web/src/lib/message.ts) |
| **EVM test network** (chain 945) | Holds the money, checks the rule and pays. | Nothing moves until it is back. | [HeatPay.sol](contracts/src/HeatPay.sol), [HeatRule.sol](contracts/src/HeatRule.sol) |

## Set up

You need [Node.js](https://nodejs.org) 24 and [Foundry](https://getfoundry.sh).

```
git clone --recurse-submodules https://github.com/EcstaceeLOR/Heatpay.git
cd Heatpay
```

**Contracts**

```
cd contracts
forge test
```

**App**

```
cd web
npm ci
npm run dev
```

Then open http://localhost:3000. Other checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

Settings are listed in `.env.example`. Copy the file to `web/.env.local` and `contracts/.env`, and never commit the copies.

**Deploying to the test network**

You need a wallet with test TAO and its key in `contracts/.env`. Build the contracts first, then:

```
cd web
npm run deploy -- TestDollar
npm run deploy -- HeatPay <token address> <forecaster address>
```

Then `npm run try-testnet` runs a whole fund: create, add 101 workers, pay in, trigger and pay everyone. It uses made-up forecast numbers for a made-up city, and also needs `FORECASTER_PRIVATE_KEY` in `web/.env.local`. `npm run try-testnet -- whole` does the same with 3 workers on the replay contract, and takes back the unused money too.

**The daily job**

```
npm run daily -- --dry-run   # look only, send nothing
npm run daily                # submit today's forecast and pay every fund that meets the rule
```

GitHub runs it every morning ([daily.yml](.github/workflows/daily.yml)), between about 01:30 and 07:30 UTC, while Zeus still offers the 00 UTC forecast our rule was tested on. There are five tries, because GitHub can start late or skip one. The first three fail quietly. If something is still wrong at the fourth (05:17 UTC), GitHub sends an email while there is time to run it by hand. It also does so when the forecast wallet is running low on network fees.

GitHub's own timer is not reliable, and did not start the job on 29 December 2026. So the live site also asks GitHub to start it, once between 03:00 and 04:00 UTC and once between 05:00 and 06:00. That is what ran it that morning ([vercel.json](web/vercel.json)). This needs `CRON_SECRET` and `DAILY_JOB_TOKEN` in Vercel's settings, and is off without them. The token can only start and stop jobs in this repository.

It needs two repository secrets, `ZEUS_API_KEY` and `FORECASTER_PRIVATE_KEY`. Zeus's exact replies are saved with each run, locked so that only the holder of `.local/forecast-lock.key` can read them. To open one:

```
gh run download <run id>
openssl cms -decrypt -binary -inform DER -inkey .local/forecast-lock.key -in forecasts-*/forecasts.locked | tar -xz -C .local
```

To run it by hand instead, it needs `ZEUS_API_KEY`, `BITTENSOR_RPC_URL` and `FORECASTER_PRIVATE_KEY` in `web/.env.local`. If it fails, run it again: it carries on without submitting or paying twice.

After the funds, the job also submits a forecast for every other town, so each one has a chart on its own page (`/towns/kano`). It stops doing this while the wallet holds less than twice the fees that the funds with money left could need.

A fund locked while unusual heat is already in the forecast does not have to wait for the morning. Its page has a button that pays the workers at once, with fees from `GAS_PRIVATE_KEY`, for up to 30 workers. Anyone can press it, because the contract checks the rule.

`npm run demo-fund -- beitbridge` creates a test fund with 20 made-up workers.

**The replay**

```
npm run replay             # the Tunis heatwave of August 2026, start to finish
npm run replay -- --save   # the same, and show this run on the /replay page
```

It sends the archived forecasts of 20 and 21 August 2026 through a separate contract, `ReplayHeatPay`, and pays 20 made-up workers. That contract is `HeatPay` with one difference: its owner can set the calendar, to past days only. Deploy your own with `npm run deploy -- ReplayHeatPay <token address> <your address>`. It needs `DEPLOYER_PRIVATE_KEY` in `contracts/.env`, and about 0.02 test TAO a run.

## Starting a fund on the site

An organisation can pay in two ways:

- **Its own wallet app,** such as MetaMask. The page adds the test network, offers free test dollars, and the person confirms each step in the wallet. The last one sends the money. Only that wallet can take back what is not used.
- **A test wallet.** The browser makes a key for the organisation and keeps it. There is nothing to install or confirm.

To find a fund again, press "Connect wallet" on the front page. It lists every locked fund that wallet opened, with the money left in each. This list comes from the network, so it also works on another computer. A test wallet's funds are listed by themselves, in the browser that made it. An organisation can start another fund without losing the links of the first.

The workers' names and phone numbers stay in the browser, and our server never receives them. It only sends the wallet a little test TAO for network fees, from `GAS_PRIVATE_KEY` in `web/.env.local`. Use a separate wallet with a small balance for that: about 0.01 test TAO opens a fund for 20 workers. Without the key, the page says that opening funds is not switched on.

This is for the test network only. Real money would need a proper wallet for the organisation.

## Telling workers they have been paid

Once a fund is locked, the organisation sends each worker their own link. A button beside each name opens the organisation's own WhatsApp with the message written, so our server never sees the number.

The worker opens the link and taps "Tell me when I am paid". Their phone then shows an alert when the money arrives, even with the page closed. On an iPhone they must first add the page to their home screen. A phone without internet gets the alert when it is back online.

A worker's page opens in English. One tap changes it to Hausa or French, the phone remembers the choice, and the alerts follow it. Speakers of both languages have checked the wording in [workerText.ts](web/src/lib/workerText.ts) and [message.ts](web/src/lib/message.ts), so have any change checked too.

If the organisation's WhatsApp is only on its phone, a code on the same screen opens the list there. The names and numbers are in the part of the link after the `#`, which browsers never send to a server.

For this, a phone's own push service (Google, Apple, Mozilla or Microsoft) gives us an address for that phone. We keep it with the worker's wallet address in a private Vercel Blob store, never with a name or phone number, and delete it two weeks after the fund ends. The live site looks for workers to tell at about 04:00, 06:00 and 08:00 UTC, after the daily job ([vercel.json](web/vercel.json)). It decides from the network who has been paid, and tells each phone once. It needs `CRON_SECRET`, `ALERTS_PUBLIC_KEY` and `ALERTS_PRIVATE_KEY` (make the pair with `npx web-push generate-vapid-keys`) and a connected Blob store. Without the keys, the button does not appear.

To try it with real people, put one person on each line of a file (name, phone, wallet address):

```
npm run test-fund -- open ../.local/friends.txt   # a fund for a made-up town, and a file with everyone's link
npm run test-fund -- pay 4                        # a made-up forecast, real test payments, then the alerts
```

## Putting it online

The site runs on [Vercel](https://vercel.com), with `web` as its root directory. Every push to `main` updates it. It needs `GAS_PRIVATE_KEY`, `DESEARCH_API_KEY` and `CHUTES_API_KEY` in the project's settings, for Production only. Never give it the forecaster's or the deployer's key: the site does not use them. The hourly limit on the fee wallet is counted on the network, so it holds however many servers there are.

## Live contracts

On Bittensor's EVM test network, chain 945:

| Contract | Address |
|---|---|
| HeatPay | `0x5b54d1c28556ff330e602a6ce5fec6aa3f13daf4` |
| TestDollar | `0x3604dd6729f6f907e23e80c26c851cc122bde4be` |
| ReplayHeatPay (past events only) | `0x1c4b0dadc6fc1f0c9b207c295ef1cd24bcbbba02` |

They are also in `deployments.json`. We use this script because Foundry's `forge script` cannot simulate Bittensor's network.

## Known limits

**About the protection**
- It covers unusual heat, not all dangerous heat. On past forecasts, 4 of 18 payouts were false alarms and 7 heatwaves were missed. On ten more towns, tried after the rule was fixed, 3 of 8 payouts were false alarms. [See every result](https://heatpay-one.vercel.app/results).
- Users trust our server to deliver Zeus's forecast honestly and on time. The key that does this can only submit forecasts, one per city per day. It cannot take money or change a fund. If no forecast arrives, nobody is paid.
- The daily highs are public on the network, with a fingerprint of Zeus's full reply, so anyone can compare them with the [forecast archive](https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts) later.

**About this test version**
- The contracts have tests and our own review, but no outside audit. Do not use them with real money.
- Wallet addresses, amounts and payments are public. Names and phone numbers stay in the organisation's browser unless it sends a link with WhatsApp, and its key stays there too: if both the browser and the saved key file are lost, unused money cannot be taken back.
- Anyone can open a fund, so we pay the network fees only for funds with up to 100 workers, oldest first. A bigger fund still works, but someone else must send its payments.
- The wallet that helps new organisations with fees holds little. Someone could use it up, and then the site cannot open new funds or pay early until we refill it. Funds that are already locked are still paid by the morning job, which has its own wallet.
- Alerts need a smartphone with internet, and the worker must turn them on. Text messages would reach everyone, but we do not send any yet. Without an alert, a worker is still paid.
- Weather warnings are found by a search and compared by an AI, so they can be wrong. They never affect a payment.

## Folders

- `contracts/`: smart contracts (Solidity 0.8.24, EVM target Cancun, which Bittensor's docs require)
- `web/`: the screens and server code (Next.js, TypeScript)
- `heatwave-test/`: the forecast test behind the heat rule

Test tokens only. No real money, and demo workers are made up.
