# Running HeatPay

How to operate your own copy: the daily job, alerts, hosting and deploying. To only look around on your computer, the steps in the [README](../README.md#run-it-yourself) are enough, and need no keys.

**Contents:** [Settings](#settings) · [Deploying the contracts](#deploying-the-contracts) · [The daily job](#the-daily-job) · [Opening funds on the site](#opening-funds-on-the-site) · [Alerts on workers' phones](#alerts-on-workers-phones) · [The replay](#the-replay) · [Putting it online](#putting-it-online)

## Settings

Every setting is listed in [`.env.example`](../.env.example). Copy the file to `web/.env.local` and `contracts/.env`, and never commit the copies. Use wallets made only for testing.

| Setting | What it is for | Without it |
|---|---|---|
| `BITTENSOR_RPC_URL` | The network's address, for the scripts | The scripts stop and say so. The website has its own default |
| `DEPLOYER_PRIVATE_KEY` | Deploying contracts, the replay and test funds | You cannot deploy |
| `FORECASTER_PRIVATE_KEY` | Submitting forecasts. It can do nothing else | No forecasts, so no payments |
| `GAS_PRIVATE_KEY` | Network fees for people who open a fund on the site | Only wallets that already hold test TAO can open one |
| `ZEUS_API_KEY` | Forecasts from Zeus | No forecasts, so no payments |
| `DESEARCH_API_KEY`, `CHUTES_API_KEY` | Weather warnings, and the wording of messages | No warnings, and workers read a fixed message |
| `ALERTS_PUBLIC_KEY`, `ALERTS_PRIVATE_KEY` | Alerts on workers' phones | The alert button does not appear |
| `CRON_SECRET`, `DAILY_JOB_TOKEN` | Letting the live site start the daily job and the alerts | Only GitHub's own timer starts the job, and no alerts are sent |

## Deploying the contracts

You need a wallet with test TAO and its key in `contracts/.env`. Build the contracts first, then:

```sh
cd web
npm run deploy -- TestDollar
npm run deploy -- HeatPay <token address> <forecaster address>
```

We use this script because Foundry's `forge script` cannot simulate Bittensor's network. The addresses are written to [`deployments.json`](../deployments.json).

**Trying a whole fund on the network**

- `npm run try-testnet` creates a fund, adds 101 workers, pays in, triggers and pays everyone. It uses made-up forecast numbers for a made-up city, and also needs `FORECASTER_PRIVATE_KEY` in `web/.env.local`.
- `npm run try-testnet -- whole` does the same with 3 workers on the replay contract, and takes back the unused money too.
- `npm run demo-fund -- beitbridge` creates a test fund with 20 made-up workers.

## The daily job

```sh
npm run daily -- --dry-run   # look only, send nothing
npm run daily                # submit today's forecast and pay every fund that meets the rule
```

GitHub runs it every morning ([daily.yml](../.github/workflows/daily.yml)), between about 01:30 and 07:30 UTC, while Zeus still offers the 00 UTC forecast our rule was tested on. There are five tries, because GitHub can start late or skip one. The first three fail quietly. If something is still wrong at the fourth (05:17 UTC), GitHub sends an email while there is time to run it by hand. It also does so when the forecast wallet is running low on network fees.

GitHub's own timer is not reliable, and did not start the job on 29 December 2026. So the live site also asks GitHub to start it, once between 03:00 and 04:00 UTC and once between 05:00 and 06:00. That is what ran it that morning ([vercel.json](../web/vercel.json)). This needs `CRON_SECRET` and `DAILY_JOB_TOKEN` in Vercel's settings, and is off without them. The token can only start and stop jobs in this repository.

The job needs two repository secrets, `ZEUS_API_KEY` and `FORECASTER_PRIVATE_KEY`. Zeus's exact replies are saved with each run, locked so that only the holder of `.local/forecast-lock.key` can read them. To open one:

```sh
gh run download <run id>
openssl cms -decrypt -binary -inform DER -inkey .local/forecast-lock.key -in forecasts-*/forecasts.locked | tar -xz -C .local
```

To run it by hand instead, it needs `ZEUS_API_KEY`, `BITTENSOR_RPC_URL` and `FORECASTER_PRIVATE_KEY` in `web/.env.local`. If it fails, run it again: it carries on without submitting or paying twice.

After the funds, the job also submits a forecast for every other town, so each one has a chart on its own page (`/towns/kano`). It stops doing this while the wallet holds less than twice the fees that the funds with money left could need.

A fund locked while unusual heat is already in the forecast does not have to wait for the morning. Its page has a button that pays the workers at once, with fees from `GAS_PRIVATE_KEY`, for up to 30 workers. Anyone can press it, because the contract checks the rule.

## Opening funds on the site

An organisation can pay in two ways:

- **Its own wallet app,** such as MetaMask. The page adds the test network, offers free test dollars, and the person confirms each step in the wallet. The last one sends the money. Only that wallet can take back what is not used.
- **A test wallet.** The browser makes a key for the organisation and keeps it. There is nothing to install or confirm.

To find a fund again, press "Connect wallet" on the front page. It lists every locked fund that wallet opened, with the money left in each. This list comes from the network, so it also works on another computer. A test wallet's funds are listed by themselves, in the browser that made it. An organisation can start another fund without losing the links of the first.

The workers' names and phone numbers stay in the browser, and our server never receives them. It only sends the wallet a little test TAO for network fees, from `GAS_PRIVATE_KEY`. Use a separate wallet with a small balance for that: about 0.01 test TAO opens a fund for 20 workers.

This is for the test network only. Real money would need a proper wallet for the organisation.

## Alerts on workers' phones

Once a fund is locked, the organisation sends each worker their own link. A button beside each name opens the organisation's own WhatsApp with the message written, so our server never sees the number. If WhatsApp is only on the organisation's phone, a code on the same screen opens the list there. The names and numbers are in the part of the link after the `#`, which browsers never send to a server.

The worker opens the link and taps "Tell me when I am paid". Their phone then shows an alert when the money arrives, even with the page closed. On an iPhone they must first add the page to their home screen. A phone without internet gets the alert when it is back online.

A worker's page opens in English. One tap changes it to Hausa or French, the phone remembers the choice, and the alerts follow it. Speakers of both languages have checked the wording in [workerText.ts](../web/src/lib/workerText.ts) and [message.ts](../web/src/lib/message.ts), so have any change checked too.

For alerts, a phone's own push service (Google, Apple, Mozilla or Microsoft) gives us an address for that phone. We keep it with the worker's wallet address in a private Vercel Blob store, never with a name or phone number, and delete it two weeks after the fund ends. The live site looks for workers to tell at about 04:00, 06:00 and 08:00 UTC, after the daily job ([vercel.json](../web/vercel.json)). It decides from the network who has been paid, and tells each phone once.

This needs `CRON_SECRET`, `ALERTS_PUBLIC_KEY` and `ALERTS_PRIVATE_KEY` (make the pair with `npx web-push generate-vapid-keys`) and a connected Blob store.

To try it with real people, put one person on each line of a file (name, phone, wallet address):

```sh
npm run test-fund -- open ../.local/friends.txt   # a fund for a made-up town, and a file with everyone's link
npm run test-fund -- pay 4                        # a made-up forecast, real test payments, then the alerts
```

## The replay

```sh
npm run replay             # the Tunis heatwave of August 2026, start to finish
npm run replay -- --save   # the same, and show this run on the /replay page
```

It sends the archived forecasts of 20 and 21 August 2026 through a separate contract, `ReplayHeatPay`, and pays 20 made-up workers. That contract is `HeatPay` with one difference: its owner can set the calendar, to past days only. Deploy your own with `npm run deploy -- ReplayHeatPay <token address> <your address>`. It needs `DEPLOYER_PRIVATE_KEY` in `contracts/.env`, and about 0.02 test TAO a run.

## Putting it online

The site runs on [Vercel](https://vercel.com), with `web` as its root directory. Every push to `main` updates it. It needs `GAS_PRIVATE_KEY`, `DESEARCH_API_KEY` and `CHUTES_API_KEY` in the project's settings, for Production only. Never give it the forecaster's or the deployer's key: the site does not use them. The hourly limit on the fee wallet is counted on the network, so it holds however many servers there are.
