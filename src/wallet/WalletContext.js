import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import { CONTRACT_ADDRESS, CONTRACT_ABI } from "../contract/config";

const WalletContext = createContext(null);

export const WalletProvider = ({ children }) => {
  const [account, setAccount] = useState(null);
  const [contract, setContract] = useState(null);
  const [balance, setBalance] = useState("0");
  const [isAdmin, setIsAdmin] = useState(false);

  const fetchBalance = useCallback(async () => {
    if (!contract) return;
    try {
      const bal = await contract.getContractBalance();
      setBalance(ethers.formatEther(bal));
    } catch (err) {
      console.error("Balance fetch failed:", err);
    }
  }, [contract]);

  const connectWallet = async () => {
    if (!window.ethereum) throw new Error("MetaMask not installed. Please install it.");
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const c = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

    setAccount(accounts[0]);
    setContract(c);
    await fetchBalance();

    try {
      const adminAddr = await c.admin();
      setIsAdmin(adminAddr.toLowerCase() === accounts[0].toLowerCase());
    } catch { setIsAdmin(false); }
  };

  useEffect(() => {
    if (window.ethereum) {
      window.ethereum.request({ method: "eth_accounts" }).then((accounts) => {
        if (accounts.length > 0) connectWallet();
      });
    }
  }, []);

  const parseError = (err) => {
    if (err?.code === "ACTION_REJECTED") return "❌ You rejected the transaction in MetaMask.";
    if (err?.reason) return `❌ ${err.reason}`;
    return `❌ ${err?.message || "Transaction failed."}`;
  };

  const donate = async (amountInEth) => {
    if (!contract) throw new Error("Please connect your wallet first.");
    try {
      const value = ethers.parseEther(amountInEth.toString());
      const tx = await contract.donate({ value });
      const receipt = await tx.wait();
      await fetchBalance();
      return receipt;
    } catch (err) { throw new Error(parseError(err)); }
  };

  const addVictim = async (victimAddress) => {
    if (!contract) throw new Error("Please connect your wallet first.");
    try {
      const tx = await contract.addVictim(victimAddress);
      const receipt = await tx.wait();
      return receipt;
    } catch (err) { throw new Error(parseError(err)); }
  };

  const claimFunds = async () => {
    if (!contract) throw new Error("Please connect your wallet first.");
    try {
      const tx = await contract.claimFunds();
      const receipt = await tx.wait();
      await fetchBalance();
      return receipt;
    } catch (err) { throw new Error(parseError(err)); }
  };

  return (
    <WalletContext.Provider value={{ account, contract, balance, isAdmin, connectWallet, donate, addVictim, claimFunds }}>
      {children}
    </WalletContext.Provider>
  );
};

export const useWallet = () => useContext(WalletContext);