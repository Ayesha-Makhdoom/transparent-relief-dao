import React, { useState } from "react";
import { ethers } from "ethers";
import { useWallet } from "../wallet/WalletContext";
import { acceptsDonations, campaignStatus } from "../data/ReliefData";
import { CHAIN } from "../contract/config";
import { Eth, Field, Icon, Spinner, TxLink } from "./common";

const PRESETS = ["0.05", "0.1", "0.5", "1"];

export function validateAmount(raw, balance) {
  const v = (raw || "").trim();
  if (!v) return { error: "Enter an amount." };
  if (!/^\d*\.?\d*$/.test(v) || v === ".") return { error: "Use numbers only, e.g. 0.25" };
  let wei;
  try { wei = ethers.parseEther(v); } catch { return { error: "Too many decimal places (max 18)." }; }
  if (wei <= 0n) return { error: "Amount must be greater than zero." };
  if (balance !== null && balance !== undefined && wei > balance) {
    return { error: "Insufficient balance — this is more than your wallet holds." };
  }
  return { wei };
}

export default function DonateForm({ campaign = null, compact = false }) {
  const { account, connectWallet, wrongNetwork, switchNetwork, walletBalance, sendTx, hasWallet } = useWallet();
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [receipt, setReceipt] = useState(null);

  const closed = campaign && !acceptsDonations(campaign);
  const { error, wei } = validateAmount(amount, walletBalance);
  const showError = touched && error;

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    setSubmitError(null);
    if (error || closed) return;
    setBusy(true);
    try {
      const label = campaign ? `Donate to “${campaign.title}”` : "Donate to the general relief pool";
      const r = await sendTx(label, (c) => campaign ? c.donateToCampaign(campaign.id, { value: wei }) : c.donate({ value: wei }));
      setReceipt({ hash: r.hash, block: r.blockNumber, amount: wei });
      setAmount("");
      setTouched(false);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (receipt) {
    return (
      <div className="donate-done" data-testid="donation-success">
        <div className="done-mark"><Icon name="check" size={22} /></div>
        <h4>Donation recorded on-chain</h4>
        <p><Eth value={receipt.amount} /> confirmed in block <span className="mono">#{receipt.block}</span>.</p>
        <p className="done-hash">Receipt: <TxLink hash={receipt.hash} /></p>
        <button className="btn btn-ghost btn-sm" onClick={() => setReceipt(null)}>Make another donation</button>
      </div>
    );
  }

  return (
    <form className={`donate-form ${compact ? "compact" : ""}`} onSubmit={submit} noValidate data-testid="donate-form">
      {closed && (
        <div className="notice notice-muted"><Icon name="clock" /> This campaign is {campaignStatus(campaign).label.toLowerCase()} and not accepting donations.</div>
      )}
      <Field label="Amount" htmlFor={`amt-${campaign ? campaign.id : "pool"}`} error={showError ? error : null}
        hint={account && walletBalance !== null ? <>Wallet balance: <Eth value={walletBalance} /></> : "Paid in ETH from your connected wallet."}>
        <div className="amount-input">
          <input
            id={`amt-${campaign ? campaign.id : "pool"}`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={amount}
            disabled={closed || busy}
            onChange={(e) => { setAmount(e.target.value.replace(",", ".")); setSubmitError(null); }}
            onBlur={() => setTouched(true)}
            data-testid="amount-input"
          />
          <span className="amount-unit">ETH</span>
        </div>
      </Field>
      <div className="presets">
        {PRESETS.map((p) => (
          <button type="button" key={p} className={`chip ${amount === p ? "is-on" : ""}`} disabled={closed || busy} onClick={() => { setAmount(p); setTouched(true); }}>{p}</button>
        ))}
      </div>

      {submitError && <div className="notice notice-error" role="alert" data-testid="donate-error"><Icon name="alert" /> {submitError}</div>}

      {!account ? (
        <button type="button" className="btn btn-accent btn-block" onClick={connectWallet}>
          {hasWallet ? "Connect wallet to donate" : "Install MetaMask to donate"}
        </button>
      ) : wrongNetwork ? (
        <button type="button" className="btn btn-ink btn-block" onClick={switchNetwork}>Switch to {CHAIN.name}</button>
      ) : (
        <button type="submit" className="btn btn-accent btn-block" disabled={busy || closed} data-testid="donate-submit">
          {busy ? <><Spinner small /> Waiting for confirmation…</> : <>Donate{wei && !error ? <> <Eth value={wei} /></> : ""}</>}
        </button>
      )}
      <p className="fine">Funds go straight to the ReliefFund smart contract. Gas is paid by you; the contract takes no fee.</p>
    </form>
  );
}
