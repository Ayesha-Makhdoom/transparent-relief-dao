import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ethers } from "ethers";
import { useRelief } from "../data/ReliefData";
import { formatDate, formatEth } from "../lib/format";
import { Address, CopyButton, Empty, Eth, ExplorerLink, Icon, KindTag, Spinner, TxLink } from "../components/common";
import { CHAIN, CONTRACT_ADDRESS, DEPLOY_BLOCK } from "../contract/config";

const KINDS = [["all", "All events"], ["donation", "Donations"], ["allocation", "Allocations"], ["claim", "Payouts"], ["campaign", "Campaign admin"], ["governance", "Governance"]];
const PAGE = 20;

function describe(e, campaigns) {
  const camp = e.campaignId !== null ? campaigns[e.campaignId]?.title || `Campaign #${e.campaignId}` : "General pool";
  switch (e.name) {
    case "CampaignCreated": return `Created “${e.meta.title}”`;
    case "CampaignStatusChanged": return `${e.meta.active ? "Resumed" : "Paused"} ${camp}`;
    case "AdminTransferred": return "Admin role transferred";
    default: return camp;
  }
}

export default function Ledger() {
  const { events, campaigns, totals, admin, status } = useRelief();
  const [kind, setKind] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return events.filter((e) => {
      if (kind !== "all" && e.kind !== kind) return false;
      if (!needle) return true;
      return (e.actor || "").toLowerCase().includes(needle) ||
        e.txHash.toLowerCase().includes(needle) ||
        describe(e, campaigns).toLowerCase().includes(needle);
    });
  }, [events, kind, q, campaigns]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const rows = list.slice(cur * PAGE, cur * PAGE + PAGE);

  const exportCsv = () => {
    const head = ["block", "timestamp", "event", "account", "campaign_id", "amount_eth", "tx_hash"];
    const lines = list.map((e) => [
      e.blockNumber, e.timestamp ? new Date(e.timestamp * 1000).toISOString() : "", e.name, e.actor || "",
      e.campaignId ?? "", e.amount !== null ? ethers.formatEther(e.amount) : "", e.txHash,
    ].join(","));
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `relief-ledger-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const outstanding = totals ? totals.totalAllocated - totals.totalClaimed : 0n;
  const reconciled = totals ? totals.available + totals.campaignUnallocated + outstanding === totals.balance : false;

  return (
    <div className="container page">
      <div className="page-head">
        <p className="eyebrow">Transparency</p>
        <h1>Public ledger</h1>
        <p className="muted measure">Every event the ReliefFund contract has emitted, read straight from {CHAIN.name}. Click any hash to pull its receipt from the chain and verify it.</p>
      </div>

      <div className="recon">
        <div className="recon-contract">
          <p className="eyebrow">Contract</p>
          <p className="mono break">{CONTRACT_ADDRESS} <CopyButton text={CONTRACT_ADDRESS} /> <ExplorerLink address={CONTRACT_ADDRESS} /></p>
          <p className="muted small">Admin <Address value={admin} /> · deployed at block #{DEPLOY_BLOCK}</p>
        </div>
        <div className="recon-math" data-testid="reconciliation">
          <p className="eyebrow">Reconciliation</p>
          <p className="recon-eq">
            <span><Eth value={totals?.available} decimals={3} /><small>pool</small></span><b>+</b>
            <span><Eth value={totals?.campaignUnallocated} decimals={3} /><small>earmarked</small></span><b>+</b>
            <span><Eth value={outstanding} decimals={3} /><small>owed</small></span><b>=</b>
            <span><Eth value={totals?.balance} decimals={3} /><small>balance</small></span>
          </p>
          <p className={`recon-status ${reconciled ? "ok" : ""}`}>
            <Icon name={reconciled ? "check" : "clock"} size={14} /> {totals ? (reconciled ? "Balanced to the wei" : "Mismatch — check contract") : "Waiting for data"}
          </p>
        </div>
      </div>

      <div className="filters">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Search address, tx hash or campaign…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} aria-label="Search ledger" data-testid="ledger-search" />
        </label>
        <div className="chips" role="group" aria-label="Event type">
          {KINDS.map(([v, l]) => (
            <button key={v} className={`chip ${kind === v ? "is-on" : ""}`} onClick={() => { setKind(v); setPage(0); }} data-testid={`kind-${v}`}>{l}</button>
          ))}
        </div>
        <button className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={!list.length} data-testid="export-csv"><Icon name="download" size={14} /> Export CSV</button>
      </div>

      {status === "loading" ? <div className="loading-block"><Spinner /> Reading events…</div> : rows.length ? (
        <>
          <div className="table-scroll">
            <table className="table ledger-table" data-testid="ledger-table">
              <thead><tr><th>Block</th><th>Time</th><th>Event</th><th>Account</th><th>Detail</th><th className="r">Amount</th><th>Transaction</th></tr></thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.key}>
                    <td className="mono muted">#{e.blockNumber}</td>
                    <td className="nowrap muted">{formatDate(e.timestamp, true)}</td>
                    <td><KindTag kind={e.kind} /></td>
                    <td>{e.actor ? <Address value={e.actor} /> : <span className="muted">—</span>}</td>
                    <td className="ellipsis">{e.campaignId !== null ? <Link to={`/campaigns/${e.campaignId}`}>{describe(e, campaigns)}</Link> : describe(e, campaigns)}</td>
                    <td className="r num nowrap">{e.amount !== null && e.name !== "CampaignCreated" ? `${formatEth(e.amount, 4)} ETH` : e.name === "CampaignCreated" ? <span className="muted">goal {formatEth(e.amount, 2)}</span> : "—"}</td>
                    <td><TxLink hash={e.txHash} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <span className="muted small">{list.length} event{list.length === 1 ? "" : "s"} · page {cur + 1} of {pages}</span>
            <div>
              <button className="btn btn-ghost btn-sm" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Previous</button>
              <button className="btn btn-ghost btn-sm" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} data-testid="next-page">Next</button>
            </div>
          </div>
        </>
      ) : <Empty title={events.length ? "Nothing matches" : "No events yet"}>{events.length ? "Try another filter or search term." : "The ledger fills in as soon as the first transaction is mined."}</Empty>}
    </div>
  );
}
