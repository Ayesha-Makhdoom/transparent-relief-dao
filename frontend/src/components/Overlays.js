import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useUI } from "../ui/UIContext";
import { useWallet } from "../wallet/WalletContext";
import { useRelief } from "../data/ReliefData";
import { readProvider, iface } from "../lib/chain";
import { parseError } from "../lib/errors";
import { formatDate, formatEth } from "../lib/format";
import { CHAIN, CONTRACT_ADDRESS, RPC_URL } from "../contract/config";
import { Icon, Spinner, Address, CopyButton, ExplorerLink } from "./common";

export function Toasts() {
  const { toasts, dismiss, openReceipt } = useUI();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.status}`} data-testid={`toast-${t.status}`} data-toast-id={t.id}>
          <div className="toast-icon">
            {t.status === "wallet" || t.status === "pending" ? <Spinner small /> :
              <Icon name={t.status === "success" ? "check" : t.status === "error" ? "alert" : "shield"} size={16} />}
          </div>
          <div className="toast-body">
            <p className="toast-title">{t.title}</p>
            <p className="toast-msg">{t.message}</p>
            {t.hash && (
              <button className="toast-hash mono" onClick={() => openReceipt(t.hash)}>
                {t.hash.slice(0, 14)}…{t.hash.slice(-6)} · verify
              </button>
            )}
          </div>
          <button className="icon-btn toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss"><Icon name="x" size={14} /></button>
        </div>
      ))}
    </div>
  );
}

export function ReceiptDrawer() {
  const { receiptHash, closeReceipt } = useUI();
  const { campaigns } = useRelief();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!receiptHash) return;
    let cancelled = false;
    setData(null);
    setError(null);
    (async () => {
      try {
        const [tx, receipt] = await Promise.all([
          readProvider.getTransaction(receiptHash),
          readProvider.getTransactionReceipt(receiptHash),
        ]);
        if (!tx || !receipt) throw new Error("Transaction not found on this chain.");
        const block = await readProvider.getBlock(receipt.blockNumber);
        const latest = await readProvider.getBlockNumber();
        let method = null;
        try { method = iface.parseTransaction({ data: tx.data, value: tx.value })?.name; } catch { /* plain transfer */ }
        const logs = receipt.logs.map((l) => { try { return iface.parseLog(l); } catch { return null; } }).filter(Boolean);
        if (!cancelled) setData({ tx, receipt, block, method, logs, confirmations: latest - receipt.blockNumber + 1 });
      } catch (err) {
        if (!cancelled) setError(parseError(err));
      }
    })();
    return () => { cancelled = true; };
  }, [receiptHash]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && closeReceipt();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeReceipt]);

  if (!receiptHash) return null;

  const fmtArg = (v) => {
    if (typeof v === "bigint") return v > 10n ** 12n ? `${formatEth(v, 6)} ETH` : v.toString();
    if (typeof v === "string" && ethers.isAddress(v)) return <Address value={v} />;
    return String(v);
  };

  return (
    <div className="drawer-backdrop" onClick={closeReceipt}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Transaction receipt" data-testid="receipt-drawer">
        <div className="drawer-head">
          <div>
            <p className="eyebrow">On-chain receipt</p>
            <h3>Transaction verification</h3>
          </div>
          <button className="icon-btn" onClick={closeReceipt} aria-label="Close"><Icon name="x" size={18} /></button>
        </div>
        <div className="drawer-hash mono">{receiptHash} <CopyButton text={receiptHash} /></div>

        {error && <div className="notice notice-error"><Icon name="alert" /> {error}</div>}
        {!data && !error && <div className="drawer-loading"><Spinner /> Reading from {CHAIN.name}…</div>}

        {data && (
          <>
            <div className={`verify-stamp ${data.receipt.status === 1 ? "ok" : "bad"}`} data-testid="receipt-status">
              <Icon name={data.receipt.status === 1 ? "check" : "x"} size={18} />
              {data.receipt.status === 1 ? "Success — included in the chain" : "Reverted"}
            </div>
            <dl className="kv">
              <dt>Block</dt><dd className="mono">#{data.receipt.blockNumber} <span className="muted">({data.confirmations} confirmation{data.confirmations === 1 ? "" : "s"})</span></dd>
              <dt>Time</dt><dd>{formatDate(data.block?.timestamp, true)}</dd>
              <dt>From</dt><dd><Address value={data.tx.from} /></dd>
              <dt>To</dt><dd>{data.tx.to?.toLowerCase() === CONTRACT_ADDRESS.toLowerCase() ? <span>ReliefFund contract</span> : <Address value={data.tx.to} />}</dd>
              <dt>Function</dt><dd className="mono">{data.method ? `${data.method}()` : "transfer"}</dd>
              <dt>Value</dt><dd className="mono">{formatEth(data.tx.value, 6)} ETH</dd>
              <dt>Gas used</dt><dd className="mono">{data.receipt.gasUsed.toString()}</dd>
              <dt>Fee</dt><dd className="mono">{formatEth(data.receipt.fee, 8)} ETH</dd>
            </dl>
            {data.logs.length > 0 && (
              <div className="drawer-logs">
                <p className="eyebrow">Events emitted</p>
                {data.logs.map((l, i) => (
                  <div className="log" key={i}>
                    <p className="log-name mono">{l.name}</p>
                    <dl className="kv kv-tight">
                      {l.fragment.inputs.map((inp, j) => (
                        <React.Fragment key={j}>
                          <dt>{inp.name}</dt>
                          <dd>{inp.name === "campaignId" && campaigns[Number(l.args[j])] ? `#${l.args[j]} · ${campaigns[Number(l.args[j])].title}` : fmtArg(l.args[j])}</dd>
                        </React.Fragment>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            )}
            <p className="drawer-foot muted">Data fetched live from <span className="mono">{RPC_URL}</span>. <ExplorerLink hash={receiptHash} /></p>
          </>
        )}
      </aside>
    </div>
  );
}

export function Banners() {
  const { wrongNetwork, switchNetwork, chainId } = useWallet();
  const { status, error } = useRelief();
  return (
    <>
      {wrongNetwork && (
        <div className="banner banner-warn" data-testid="wrong-network">
          <div className="container banner-inner">
            <span><Icon name="alert" /> Your wallet is on chain {chainId}. This fund lives on <b>{CHAIN.name}</b>.</span>
            <button className="btn btn-sm btn-ink" onClick={switchNetwork} data-testid="switch-network">Switch network</button>
          </div>
        </div>
      )}
      {status === "error" && (
        <div className="banner banner-error">
          <div className="container banner-inner">
            <span><Icon name="alert" /> Can't reach the blockchain at <span className="mono">{RPC_URL}</span>. {error}</span>
          </div>
        </div>
      )}
      {status === "not-deployed" && (
        <div className="banner banner-error">
          <div className="container banner-inner">
            <span><Icon name="alert" /> No ReliefFund contract at <span className="mono">{CONTRACT_ADDRESS}</span> on {CHAIN.name}. Run <span className="mono">npm run deploy:local</span>.</span>
          </div>
        </div>
      )}
    </>
  );
}
