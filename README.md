# HeatPay

**HeatPay pays outdoor workers before a heatwave arrives, so they can afford to stay home.**

An NGO or cooperative locks money in a fund, sets a heat rule for a city and adds its workers. When the forecast meets the rule, a smart contract pays every worker, days before the heat.

Working so far: the [forecast test](heatwave-test/README.md), and the contracts, live on Bittensor's EVM test network. The rest is tracked in [issues](https://github.com/EcstaceeLOR/Heatpay/issues).

## Set up

You need [Node.js](https://nodejs.org) 22 or newer and [Foundry](https://getfoundry.sh).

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

Settings are listed in `.env.example`. They are only needed for deploying so far. Copy the file to `web/.env.local` and `contracts/.env`, and never commit the copies.

**Deploying to the test network**

You need a wallet with test TAO and its key in `contracts/.env`. Build the contracts first, then:

```
cd web
npm run deploy -- TestDollar
npm run deploy -- HeatPay <token address> <forecaster address>
```

Then `npm run try-testnet` runs a whole fund: create, add 101 workers, pay in, trigger and pay everyone. It uses made-up forecast numbers for a made-up city, and also needs `FORECASTER_PRIVATE_KEY` in `web/.env.local`.

**The daily job**

```
npm run daily -- --dry-run   # look only, send nothing
npm run daily                # submit today's forecast and pay every fund that meets the rule
```

Run it once a day between about 01:30 and 07:30 UTC, while Zeus still offers the 00 UTC forecast our rule was tested on. It needs `ZEUS_API_KEY`, `BITTENSOR_RPC_URL` and `FORECASTER_PRIVATE_KEY` in `web/.env.local`. If it fails, run it again: it carries on without submitting or paying twice.

`npm run demo-fund -- beitbridge` creates a test fund with 20 made-up workers.

**Live contracts (Bittensor EVM testnet, chain 945)**

| Contract | Address |
|---|---|
| HeatPay | `0x5b54d1c28556ff330e602a6ce5fec6aa3f13daf4` |
| TestDollar | `0x3604dd6729f6f907e23e80c26c851cc122bde4be` |

They are also in `deployments.json`. We use this script because Foundry's `forge script` cannot simulate Bittensor's network.

## Folders

- `contracts/`: smart contracts (Solidity 0.8.24, EVM target Cancun, which Bittensor's docs require)
- `web/`: the screens and server code (Next.js, TypeScript)
- `heatwave-test/`: the forecast test behind the heat rule

Test tokens only. No real money, and demo workers are made up.
