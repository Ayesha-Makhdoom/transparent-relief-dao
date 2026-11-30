import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRelief } from "../data/ReliefData";
import { useWallet } from "../wallet/WalletContext";
import { readContract } from "../lib/chain";
import { sameAddr, timeAgo } from "../lib/format";
import { Address, Empty, Eth, Icon, KindTag, Spinner, TxLink } from "../components/common";

export default function Account() {
  const { account, connectWallet, walletBalance, sendTx, txCounter } = useWallet();
  const { events, campaigns, blockNumber } = useRelief();
  const [pool, setPool] = useState(null);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);

  // General-pool status comes straight from contract storage
  useEffect(() => {
    if (!account) return;
    let off = false;
    Promise.all([readContract.verifiedVictims(account), readContract.allocations(account), readContract.hasClaimed(account)])
      .then(([verified, amount, claimed]) => !off && setPool({ verified, amount, claimed }))
      .catch(() => !off && setPool(null));
    return () => { off = true; };
  }, [account, blockNumber, txCounter]);

  const mine = useMemo(() => events.filter((e) => sameAddr(e.actor, account)), [events, account]);
  const donations = mine.filter((e) => e.kind === "donation");
  const given = donations.reduce((s, e) => s + e.amount, 0n);
  const campAllocs = mine.filter((e) => e.name === "CampaignBeneficiaryAdded");
  const campClaims = new Set(mine.filter((e) => e.name === "CampaignFundsClaimed").map((e) => e.campaignId));

  const claim = async (key, label, fn) => {
    setBusy(key); setErr(null);
    try { await sendTx(label, fn); } catch (e) { setErr(e.message); } finally { setBusy(null); }
  };

  if (!account) {
    return (
      <div className="container page narrow gate">
        <Icon name="wallet" size={28} />
        <h1>Your wallet</h1>
        <p className="muted">Connect to see your donations and claim any relief allocated to you.</p>
        <button className="btn btn-ink" onClick={connectWallet}>Connect wallet</button>
      </div>
    );
  }

  const hasAnyAlloc = (pool && pool.verified) || campAllocs.length > 0;

  return (
    <div className="container page">
      <div className="page-head">
        <p className="eyebrow">Your wallet</p>
        <h1 className="mono acct-addr"><Address value={account} chars={6} /></h1>
        <p className="muted">Balance: <Eth value={walletBalance} /> · You've given <Eth value={given} /> across {donations.length} donation{donations.length === 1 ? "" : "s"}.</p>
      </div>

      <section className="panel" data-testid="claims-panel">
        <div className="panel-head"><h3>Relief allocated to you</h3></div>
        {err && <div className="notice notice-error" role="alert"><Icon name="alert" /> {err}</div>}
        {!pool && <p className="muted"><Spinner small /> Checking the contract…</p>}
        {pool && !hasAnyAlloc && <p className="muted">No allocations for this wallet. If you were affected, a coordinator must verify you first.</p>}
        <ul className="claims">
          {pool && pool.verified && (
            <li>
              <div><p className="claim-title">General relief pool</p><p className="muted small">Verified victim allocation</p></div>
              <Eth value={pool.amount} />
              {pool.claimed ? <span className="pill pill-open"><span className="pill-dot" />Claimed</span> : (
                <button className="btn btn-accent btn-sm" disabled={busy !== null} onClick={() => claim("pool", "Claim general-pool relief", (c) => c.claimFunds())} data-testid="claim-pool">
                  {busy === "pool" ? <Spinner small /> : "Claim"}
                </button>
              )}
            </li>
          )}
          {campAllocs.map((a) => {
            const c = campaigns[a.campaignId];
            const done = campClaims.has(a.campaignId);
            return (
              <li key={a.key}>
                <div><p className="claim-title"><Link to={`/campaigns/${a.campaignId}`}>{c?.title || `Campaign #${a.campaignId}`}</Link></p><p className="muted small">Allocated {timeAgo(a.timestamp)} · <TxLink hash={a.txHash} /></p></div>
                <Eth value={a.amount} />
                {done ? <span className="pill pill-open"><span className="pill-dot" />Claimed</span> : (
                  <button className="btn btn-accent btn-sm" disabled={busy !== null} onClick={() => claim(a.key, `Claim from “${c?.title}”`, (k) => k.claimCampaignFunds(a.campaignId))} data-testid={`claim-campaign-${a.campaignId}`}>
                    {busy === a.key ? <Spinner small /> : "Claim"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel">
        <div className="panel-head"><h3>Your activity</h3><Link to="/donate" className="link-arrow">Donate <Icon name="arrow" size={14} /></Link></div>
        {mine.length ? (
          <div className="table-scroll"><table className="table">
            <thead><tr><th>Event</th><th>Destination</th><th className="r">Amount</th><th>When</th><th>Tx</th></tr></thead>
            <tbody>
              {mine.map((e) => (
                <tr key={e.key}>
                  <td><KindTag kind={e.kind} /></td>
                  <td className="ellipsis">{e.campaignId !== null ? campaigns[e.campaignId]?.title : "General pool"}</td>
                  <td className="r">{e.amount !== null ? <Eth value={e.amount} /> : "—"}</td>
                  <td className="muted">{timeAgo(e.timestamp)}</td>
                  <td><TxLink hash={e.txHash} /></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : <Empty title="No activity yet" action={<Link to="/campaigns" className="btn btn-ghost btn-sm">Find a campaign</Link>}>Your donations and claims will be listed here.</Empty>}
      </section>
    </div>
  );
}
