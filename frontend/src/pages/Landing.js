import React from "react";
import { Link } from "react-router-dom";
import { useRelief, acceptsDonations } from "../data/ReliefData";
import { ethNumber, timeAgo, formatEth } from "../lib/format";
import { Address, CountUp, Icon, KindTag, TxLink, Spinner } from "../components/common";
import { CampaignRow } from "../components/CampaignList";
import { FundPosition } from "../components/Charts";
import { CONTRACT_ADDRESS, CHAIN } from "../contract/config";

function LiveLedger({ events, campaigns, blockNumber, status }) {
  const rows = events.filter((e) => e.kind !== "campaign" || e.name === "CampaignCreated").slice(0, 6);
  const describe = (e) => {
    const camp = e.campaignId !== null && campaigns[e.campaignId] ? campaigns[e.campaignId].title : "General pool";
    switch (e.kind) {
      case "donation": return <>donated <b className="num">{formatEth(e.amount, 3)} ETH</b> → {camp}</>;
      case "allocation": return <>allocated <b className="num">{formatEth(e.amount, 3)} ETH</b> from {camp}</>;
      case "claim": return <>claimed <b className="num">{formatEth(e.amount, 3)} ETH</b> from {camp}</>;
      case "campaign": return <>new campaign: {e.meta.title}</>;
      default: return e.name;
    }
  };
  return (
    <div className="ledger-card" aria-label="Live ledger">
      <div className="ledger-card-head">
        <span className="live"><span className="live-dot" />Live from {CHAIN.name}</span>
        <span className="mono muted">{blockNumber !== null ? `block #${blockNumber}` : ""}</span>
      </div>
      {status === "loading" && <div className="ledger-card-empty"><Spinner small /> Reading the chain…</div>}
      {status !== "loading" && rows.length === 0 && <div className="ledger-card-empty">No transactions yet. The first donation will appear here within seconds.</div>}
      <ol className="ledger-lines">
        {rows.map((e) => (
          <li key={e.key}>
            <KindTag kind={e.kind} />
            <div className="ledger-line-body">
              <p>{e.actor ? <Address value={e.actor} copy={false} /> : <span className="muted">Admin</span>} {describe(e)}</p>
              <p className="ledger-line-meta"><TxLink hash={e.txHash} /> · {timeAgo(e.timestamp)}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link to="/ledger" className="ledger-card-foot">Open the full ledger <Icon name="arrow" size={14} /></Link>
    </div>
  );
}

export default function Landing() {
  const { totals, campaigns, events, donorCount, blockNumber, status } = useRelief();
  const featured = campaigns.filter(acceptsDonations).sort((a, b) => (b.raised > a.raised ? 1 : -1)).slice(0, 3);
  const openCount = campaigns.filter(acceptsDonations).length;

  return (
    <div className="page-landing">
      <section className="hero container">
        <div className="hero-copy">
          <p className="eyebrow">Community-run disaster relief · on Ethereum</p>
          <h1 className="display">Relief money you can follow from <em>donor</em> to <em>doorstep</em>.</h1>
          <p className="lede">
            Every donation, allocation and payout is a public transaction on the ReliefFund contract.
            No spreadsheets to trust, no annual report to wait for — check any number on this site against the chain yourself.
          </p>
          <div className="hero-ctas">
            <Link to="/campaigns" className="btn btn-accent">Browse campaigns <Icon name="arrow" size={16} /></Link>
            <Link to="/ledger" className="btn btn-ghost">Audit the ledger</Link>
          </div>
          <dl className="hero-figs">
            <div><dt>Raised</dt><dd><CountUp value={ethNumber(totals?.totalDonated)} decimals={2} /> <span className="unit">ETH</span></dd></div>
            <div><dt>Paid out</dt><dd><CountUp value={ethNumber(totals?.totalClaimed)} decimals={2} /> <span className="unit">ETH</span></dd></div>
            <div><dt>Donors</dt><dd><CountUp value={donorCount} decimals={0} /></dd></div>
            <div><dt>Open campaigns</dt><dd><CountUp value={openCount} decimals={0} /></dd></div>
          </dl>
        </div>
        <LiveLedger events={events} campaigns={campaigns} blockNumber={blockNumber} status={status} />
      </section>

      <section className="section how">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">How the money moves</p>
            <h2>Three steps, all of them on the record.</h2>
          </div>
          <ol className="steps">
            <li>
              <span className="step-n">01</span>
              <h3>You donate</h3>
              <p>Give to a specific campaign or the general pool. ETH goes directly into the contract — nobody holds it in between.</p>
              <span className="step-fn mono">donateToCampaign()</span>
            </li>
            <li>
              <span className="step-n">02</span>
              <h3>Need is verified</h3>
              <p>Field coordinators verify affected households and the admin allocates a fixed amount to each beneficiary wallet. Campaign money can only go to that campaign.</p>
              <span className="step-fn mono">allocateFromCampaign()</span>
            </li>
            <li>
              <span className="step-n">03</span>
              <h3>Beneficiary claims</h3>
              <p>The beneficiary withdraws their allocation themselves. The contract blocks double claims and over-allocation by design.</p>
              <span className="step-fn mono">claimCampaignFunds()</span>
            </li>
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head row-between">
            <div>
              <p className="eyebrow">Accepting donations</p>
              <h2>Campaigns that need you now</h2>
            </div>
            <Link to="/campaigns" className="link-arrow">All campaigns <Icon name="arrow" size={14} /></Link>
          </div>
          {featured.length ? (
            <div className="camp-list">{featured.map((c) => <CampaignRow key={c.id} c={c} />)}</div>
          ) : (
            <p className="muted">{status === "loading" ? "Loading campaigns…" : "No campaigns are open right now. You can still give to the general relief pool."}</p>
          )}
        </div>
      </section>

      <section className="section section-split container">
        <div>
          <p className="eyebrow">Where the money is right now</p>
          <h2>Every wei, accounted for.</h2>
          <p className="muted measure">
            The contract balance always equals what's unallocated, what's earmarked for campaigns, and what's owed to verified
            beneficiaries. This breakdown is read directly from the contract every few seconds.
          </p>
          <Link to="/dashboard" className="link-arrow">Open the dashboard <Icon name="arrow" size={14} /></Link>
        </div>
        <FundPosition totals={totals} />
      </section>

      <section className="cta-band">
        <div className="container cta-inner">
          <div>
            <h2>Give once. Watch it land.</h2>
            <p>Start with as little as 0.01 ETH. Your donation shows up in the public ledger the moment it's mined.</p>
          </div>
          <div className="cta-actions">
            <Link to="/donate" className="btn btn-paper">Donate now</Link>
            <span className="mono cta-contract">Contract {CONTRACT_ADDRESS.slice(0, 10)}…{CONTRACT_ADDRESS.slice(-6)}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
