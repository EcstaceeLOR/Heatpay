# HeatPay

**HeatPay pays outdoor workers before a heatwave arrives, so they can afford to stay home.**

An NGO or cooperative locks money in a fund, sets a heat rule for a city and adds its workers. When the forecast meets the rule, a smart contract pays every worker, days before the heat.

Working so far: the [forecast test](heatwave-test/README.md). The rest is tracked in [issues](https://github.com/EcstaceeLOR/Heatpay/issues).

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

Settings are listed in `.env.example`. Nothing needs them yet. When it does, copy the file to `web/.env.local` and `contracts/.env`, and never commit the copies.

## Folders

- `contracts/`: smart contracts (Solidity 0.8.24, EVM target Cancun, which Bittensor's docs require)
- `web/`: the screens and server code (Next.js, TypeScript)
- `heatwave-test/`: the forecast test behind the heat rule

Test tokens only. No real money, and demo workers are made up.
