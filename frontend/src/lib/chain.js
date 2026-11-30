import { ethers } from "ethers";
import { CONTRACT_ADDRESS, CONTRACT_ABI, RPC_URL, CHAIN_ID } from "../contract/config";

// Read-only connection used for all public data, so visitors can audit the
// fund without installing a wallet.
export const readProvider = new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID, {
  staticNetwork: true,
  pollingInterval: 2000,
});

export const readContract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, readProvider);

export const iface = new ethers.Interface(CONTRACT_ABI);
