import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { ethers } from "ethers";
import { CONTRACT_ADDRESS, CONTRACT_ABI, CHAIN_ID, CHAIN, RPC_URL } from "../contract/config";
import { readProvider } from "../lib/chain";
import { parseError } from "../lib/errors";
import { useUI } from "../ui/UIContext";

const WalletContext = createContext(null);
const DISCONNECT_KEY = "trd:disconnected";

export const WalletProvider = ({ children }) => {
  const { pushToast, updateToast } = useUI();
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [walletBalance, setWalletBalance] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [txCounter, setTxCounter] = useState(0);
  const hasWallet = typeof window !== "undefined" && !!window.ethereum;

  const wrongNetwork = !!account && chainId !== null && chainId !== CHAIN_ID;

  // Restore an existing authorisation silently and follow wallet events
  useEffect(() => {
    const eth = window.ethereum;
    if (!eth) return;

    const onAccounts = (accs) => {
      if (localStorage.getItem(DISCONNECT_KEY) === "1") return setAccount(null);
      setAccount(accs && accs.length ? ethers.getAddress(accs[0]) : null);
    };
    const onChain = (hex) => setChainId(Number(hex));

    eth.request({ method: "eth_chainId" }).then(onChain).catch(() => {});
    eth.request({ method: "eth_accounts" }).then(onAccounts).catch(() => {});

    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => {
      eth.removeListener?.("accountsChanged", onAccounts);
      eth.removeListener?.("chainChanged", onChain);
    };
  }, []);

  const refreshBalance = useCallback(async () => {
    if (!account) return setWalletBalance(null);
    try {
      setWalletBalance(await readProvider.getBalance(account));
    } catch {
      setWalletBalance(null);
    }
  }, [account]);

  useEffect(() => {
    refreshBalance();
    const t = setInterval(refreshBalance, 5000);
    return () => clearInterval(t);
  }, [refreshBalance, txCounter]);

  const connectWallet = useCallback(async () => {
    if (!window.ethereum) {
      pushToast({ status: "error", title: "No wallet found", message: "Install MetaMask to donate or manage the fund. You can still browse every record without one." });
      return;
    }
    setConnecting(true);
    try {
      localStorage.removeItem(DISCONNECT_KEY);
      const accs = await window.ethereum.request({ method: "eth_requestAccounts" });
      setAccount(ethers.getAddress(accs[0]));
      setChainId(Number(await window.ethereum.request({ method: "eth_chainId" })));
    } catch (err) {
      pushToast({ status: "error", title: "Wallet not connected", message: parseError(err) });
    } finally {
      setConnecting(false);
    }
  }, [pushToast]);

  const disconnect = useCallback(async () => {
    localStorage.setItem(DISCONNECT_KEY, "1");
    setAccount(null);
    try {
      await window.ethereum?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
    } catch {
      /* older wallets don't support revoking; local disconnect is enough */
    }
  }, []);

  const switchNetwork = useCallback(async () => {
    const hexId = "0x" + CHAIN_ID.toString(16);
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
    } catch (err) {
      const code = err?.code ?? err?.data?.originalError?.code;
      if (code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{
              chainId: hexId,
              chainName: CHAIN.name,
              rpcUrls: [RPC_URL],
              nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
              blockExplorerUrls: CHAIN.explorer ? [CHAIN.explorer] : undefined,
            }],
          });
        } catch (addErr) {
          pushToast({ status: "error", title: "Couldn't add network", message: parseError(addErr) });
        }
      } else {
        pushToast({ status: "error", title: "Network not switched", message: parseError(err) });
      }
    }
  }, [pushToast]);

  /**
   * Sends a contract transaction through the user's wallet and reports each
   * real stage: awaiting signature -> pending (hash) -> confirmed / failed.
   * Returns the mined receipt. Throws an Error with a readable message.
   */
  const sendTx = useCallback(async (label, call) => {
    if (!window.ethereum) throw new Error("Install MetaMask to send transactions.");
    if (!account) throw new Error("Connect your wallet first.");
    if (wrongNetwork) throw new Error(`Switch your wallet to ${CHAIN.name} first.`);

    const id = pushToast({ status: "wallet", title: label, message: "Confirm the transaction in your wallet…" });
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

      const tx = await call(contract);
      updateToast(id, { status: "pending", message: "Submitted. Waiting for the block to be mined…", hash: tx.hash });

      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) throw new Error("Transaction reverted on-chain.");

      updateToast(id, { status: "success", message: `Confirmed in block #${receipt.blockNumber}.`, hash: receipt.hash });
      setTxCounter((n) => n + 1);
      return receipt;
    } catch (err) {
      const message = parseError(err);
      updateToast(id, { status: "error", message });
      throw new Error(message);
    }
  }, [account, wrongNetwork, pushToast, updateToast]);

  const value = useMemo(() => ({
    hasWallet, account, chainId, wrongNetwork, walletBalance, connecting, txCounter,
    connectWallet, disconnect, switchNetwork, sendTx, refreshBalance,
  }), [hasWallet, account, chainId, wrongNetwork, walletBalance, connecting, txCounter,
    connectWallet, disconnect, switchNetwork, sendTx, refreshBalance]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
};

export const useWallet = () => useContext(WalletContext);
