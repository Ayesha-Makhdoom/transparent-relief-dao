import artifact from "./ReliefFund.json";
import deployment from "./deployment.json";

// Written automatically by `npm run deploy:local` (scripts/deploy.js).
// Env vars can override for testnet builds.
export const CONTRACT_ADDRESS =
  process.env.REACT_APP_CONTRACT_ADDRESS || deployment.address;

export const CONTRACT_ABI = artifact.abi;

export const CHAIN_ID = Number(process.env.REACT_APP_CHAIN_ID || deployment.chainId || 31337);

export const DEPLOY_BLOCK = Number(process.env.REACT_APP_DEPLOY_BLOCK || deployment.deployBlock || 0);

const CHAINS = {
  31337: {
    name: "Hardhat Local",
    rpc: "http://127.0.0.1:8545",
    explorer: null,
  },
  11155111: {
    name: "Sepolia",
    rpc: "https://rpc.sepolia.org",
    explorer: "https://sepolia.etherscan.io",
  },
};

export const CHAIN = CHAINS[CHAIN_ID] || { name: `Chain ${CHAIN_ID}`, rpc: "", explorer: null };

export const RPC_URL = process.env.REACT_APP_RPC_URL || CHAIN.rpc;
