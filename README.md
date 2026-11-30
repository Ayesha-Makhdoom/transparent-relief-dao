# Transparent Relief DAO

An on-chain disaster relief fund. Donors give ETH to a specific campaign or to a general pool, the admin allocates funds to verified beneficiaries, and beneficiaries claim the money themselves. Every step is a public transaction, and every figure in the app is read from the contract.

## What's inside

| Path | What it is |
|---|---|
| `contracts/ReliefFund.sol` | The fund contract: general pool (`donate`, `addVictim`, `claimFunds`) plus earmarked campaigns (`createCampaign`, `donateToCampaign`, `allocateFromCampaign`, `claimCampaignFunds`, `setCampaignActive`, `transferAdmin`) |
| `test/` | Hardhat contract tests |
| `scripts/deploy.js` | Deploys the contract and writes the address and ABI into `src/contract/` |
| `scripts/seed.js` | Optional: fills a **local** chain with sample campaigns and donations, all sent as real transactions |
| `src/` | React front end (ethers v6, react-router) |
| `e2e/run.js` | Browser end-to-end test (Playwright) that checks every result on-chain |

### Fund accounting

Money given to a campaign can only be allocated to that campaign's beneficiaries. The contract keeps this true at all times:

```
balance = general pool (unallocated) + campaign funds (unallocated) + allocated but not yet claimed
```

The Ledger page checks this equation live.

## Run it locally

You need Node 18+ and MetaMask. Open three terminals in this folder:

```bash
npm install

# terminal 1: local blockchain (chain id 31337)
npm run chain

# terminal 2: deploy, then (optionally) add sample data
npm run deploy:local
npm run seed:local

# terminal 3: the app
npm start            # http://localhost:3000
```

### MetaMask setup (test funds only)

1. Add the network: RPC `http://127.0.0.1:8545`, chain ID `31337`, currency `ETH`. The app's **Switch network** button can add it for you.
2. Import Hardhat test accounts using the private keys printed by `npm run chain`. **These keys are public. Never send real funds to them.**
   - Account #0 is the **admin** (create campaigns, allocate funds).
   - After seeding, account #6 can claim from campaign #2, and account #7 can claim from the general pool.
3. Each time you restart `npm run chain`, use MetaMask's *Settings → Advanced → Clear activity tab data*, so nonces reset.

## Tests

```bash
npm run test:contracts                   # Hardhat contract tests
CI=true npm test -- --watchAll=false     # front-end unit tests
npm run test:e2e                         # browser E2E (needs chain + deploy + seed + npm start running)
```

The E2E suite snapshots the chain before it runs and reverts it afterwards (set `KEEP_STATE=1` to keep the changes). MetaMask itself can't be automated headlessly, so the suite injects a minimal EIP-1193 wallet that forwards calls to the Hardhat node's unlocked test accounts. Every transaction is really mined and checked through a separate RPC connection.

## Deploying to a testnet

```bash
# add a sepolia network with your RPC URL and a test-only private key to hardhat.config.js, then:
npx hardhat run scripts/deploy.js --network sepolia
REACT_APP_RPC_URL=https://your-sepolia-rpc npm run build
```

`deploy.js` records the chain ID and deploy block, and the app adds Etherscan links when it runs on Sepolia.
