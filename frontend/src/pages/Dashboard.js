import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useRelief, acceptsDonations } from "../data/ReliefData";
import { ethNumber, formatEth, timeAgo } from "../lib/format";
import { Address, CountUp, Empty, Icon, KindTag, TxLink } from "../components/common";
import { CumulativeChart, CampaignBars, FundPosition } from "../components/Charts";

function Kpi({ label, value, unit = "ETH", decimals = 3, note }) {
  return (
    <div className="kpi">
      <dt>{label}</dt>
      <dd><CountUp value={value} decimals={decimals} />{unit && <span className="unit"> {unit}</span>}</dd>
      {note && <p className="kpi-note">{note}</p>}
    </div>
  );
}

export default function Dashboard() {
  const { totals, campaigns, events, donorCount, beneficiaryCount, blockNumber, updatedAt } = useRelief();
  const navigate = useNavigate();
  const donations = events.filter((e) => e.kind === "donation");
  const avg = donations.length ? ethNumber(totals?.totalDonated) / donations.length : 0;
  const paidRatio = totals && totals.totalDonated > 0n ? (ethNumber(totals.totalClaimed) / ethNumber(totals.totalDonated)) * 100 : 0;

  return (
    <div className="container page">
      <div className="page-head row-between">
        <div>
          <p className="eyebrow">Fund overview</p>
          <h1>Dashboard</h1>
        </div>
        <p className="live muted" data-testid="live-indicator"><span className="live-dot" />Synced at block #{blockNumber ?? "—"} {updatedAt ? `· ${new Date(updatedAt).toLocaleTimeString()}` : ""}</p>
      </div>

      <dl className="kpis">
        <Kpi label="Total raised" value={ethNumber(totals?.totalDonated)} note={`${donations.length} donations · avg ${avg.toFixed(3)} ETH`} />
        <Kpi label="Contract balance" value={ethNumber(totals?.balance)} note="Held by the smart contract" />
        <Kpi label="Allocated" value={ethNumber(totals?.totalAllocated)} note={`${beneficiaryCount} beneficiar${beneficiaryCount === 1 ? "y" : "ies"} verified`} />
        <Kpi label="Paid out" value={ethNumber(totals?.totalClaimed)} note={`${paidRatio.toFixed(1)}% of all donations`} />
        <Kpi label="Donors" value={donorCount} unit="" decimals={0} note={`${campaigns.filter(acceptsDonations).length} campaigns open`} />
      </dl>

      <div className="dash-grid">
        <section className="panel span-2">
          <div className="panel-head">
            <h3>Cumulative donations</h3>
            <span className="muted small">Every donation event since deployment</span>
          </div>
          <CumulativeChart events={events} />
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Raised by campaign</h3><span className="muted small">ETH</span></div>
          <CampaignBars campaigns={campaigns} onSelect={(c) => navigate(`/campaigns/${c.id}`)} />
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Fund position</h3><span className="muted small">Current contract balance</span></div>
          <FundPosition totals={totals} />
        </section>

        <section className="panel span-2">
          <div className="panel-head">
            <h3>Recent activity</h3>
            <Link to="/ledger" className="link-arrow">Full ledger <Icon name="arrow" size={14} /></Link>
          </div>
          {events.length ? (
            <div className="table-scroll">
              <table className="table">
                <thead><tr><th>Type</th><th>Account</th><th>Destination</th><th className="r">Amount</th><th>When</th><th>Tx</th></tr></thead>
                <tbody>
                  {events.slice(0, 8).map((e) => (
                    <tr key={e.key}>
                      <td><KindTag kind={e.kind} /></td>
                      <td>{e.actor ? <Address value={e.actor} /> : <span className="muted">—</span>}</td>
                      <td className="ellipsis">{e.campaignId !== null && campaigns[e.campaignId] ? <Link to={`/campaigns/${e.campaignId}`}>{campaigns[e.campaignId].title}</Link> : e.kind === "governance" ? "Admin role" : "General pool"}</td>
                      <td className="r num">{e.amount !== null && e.kind !== "campaign" ? `${formatEth(e.amount, 3)} ETH` : "—"}</td>
                      <td className="muted">{timeAgo(e.timestamp)}</td>
                      <td><TxLink hash={e.txHash} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="No activity yet">Transactions will appear here as soon as they're mined.</Empty>}
        </section>
      </div>
    </div>
  );
}
