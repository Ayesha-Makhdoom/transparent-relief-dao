import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ethers } from "ethers";
import { useRelief, campaignStatus } from "../data/ReliefData";
import { useWallet } from "../wallet/WalletContext";
import { daysLeft, formatDate, pct, sameAddr, timeAgo } from "../lib/format";
import { Address, Empty, Eth, Field, Icon, Progress, Spinner, StatusPill, TxLink } from "../components/common";
import { CategoryMark } from "../components/CampaignList";
import DonateForm from "../components/DonateForm";

function ClaimBanner({ campaign, allocation }) {
  const { sendTx } = useWallet();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const claim = async () => {
    setBusy(true); setErr(null);
    try { await sendTx(`Claim from “${campaign.title}”`, (c) => c.claimCampaignFunds(campaign.id)); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="claim-banner" data-testid="claim-banner">
      <div>
        <p className="eyebrow">You're a verified beneficiary</p>
        <p><Eth value={allocation.amount} /> has been allocated to your wallet from this campaign.</p>
        {err && <p className="error-text">{err}</p>}
      </div>
      <button className="btn btn-accent" onClick={claim} disabled={busy} data-testid="claim-btn">{busy ? <><Spinner small /> Claiming…</> : "Claim funds"}</button>
    </div>
  );
}

function AdminPanel({ campaign }) {
  const { sendTx } = useWallet();
  const [addr, setAddr] = useState("");
  const [amt, setAmt] = useState("");
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(null);
  const [submitErr, setSubmitErr] = useState(null);
  const unallocated = campaign.raised - campaign.allocated;

  const allocate = async (e) => {
    e.preventDefault();
    const next = {};
    if (!ethers.isAddress(addr.trim())) next.addr = "Enter a valid 0x wallet address.";
    let wei = 0n;
    try { wei = ethers.parseEther((amt || "").trim() || "x"); } catch { next.amt = "Enter a valid ETH amount."; }
    if (!next.amt && wei <= 0n) next.amt = "Amount must be greater than zero.";
    if (!next.amt && wei > unallocated) next.amt = "More than this campaign's unallocated funds.";
    setErrs(next); setSubmitErr(null);
    if (Object.keys(next).length) return;
    setBusy("allocate");
    try {
      await sendTx("Allocate campaign funds", (c) => c.allocateFromCampaign(campaign.id, ethers.getAddress(addr.trim()), wei));
      setAddr(""); setAmt("");
    } catch (err) { setSubmitErr(err.message); }
    finally { setBusy(null); }
  };

  const toggle = async () => {
    setBusy("toggle"); setSubmitErr(null);
    try { await sendTx(campaign.active ? "Pause campaign" : "Resume campaign", (c) => c.setCampaignActive(campaign.id, !campaign.active)); }
    catch (err) { setSubmitErr(err.message); }
    finally { setBusy(null); }
  };

  return (
    <section className="panel admin-panel" data-testid="campaign-admin">
      <div className="panel-head">
        <h3><Icon name="shield" /> Admin controls</h3>
        <button className="btn btn-ghost btn-sm" onClick={toggle} disabled={!!busy} data-testid="toggle-campaign">
          {busy === "toggle" ? <Spinner small /> : null}{campaign.active ? "Pause donations" : "Resume donations"}
        </button>
      </div>
      <form onSubmit={allocate} noValidate className="form-grid">
        <Field label="Beneficiary wallet" htmlFor="ben-addr" error={errs.addr}>
          <input id="ben-addr" className="input mono" placeholder="0x…" value={addr} onChange={(e) => setAddr(e.target.value)} data-testid="alloc-address" />
        </Field>
        <Field label="Allocation" htmlFor="ben-amt" error={errs.amt} hint={<>Unallocated: <Eth value={unallocated} /></>}>
          <div className="amount-input">
            <input id="ben-amt" inputMode="decimal" placeholder="0.00" value={amt} onChange={(e) => setAmt(e.target.value)} data-testid="alloc-amount" />
            <span className="amount-unit">ETH</span>
          </div>
        </Field>
        <button className="btn btn-ink" type="submit" disabled={!!busy} data-testid="alloc-submit">{busy === "allocate" ? <><Spinner small /> Allocating…</> : "Allocate to beneficiary"}</button>
      </form>
      {submitErr && <div className="notice notice-error" role="alert"><Icon name="alert" /> {submitErr}</div>}
    </section>
  );
}

export default function CampaignDetail() {
  const { id } = useParams();
  const { campaigns, events, status, isAdmin } = useRelief();
  const { account } = useWallet();
  const [tab, setTab] = useState("donations");
  const campaign = campaigns.find((c) => String(c.id) === id);

  const { donations, allocations, claims } = useMemo(() => {
    const mine = events.filter((e) => e.campaignId === Number(id));
    return {
      donations: mine.filter((e) => e.kind === "donation"),
      allocations: mine.filter((e) => e.kind === "allocation"),
      claims: mine.filter((e) => e.kind === "claim"),
    };
  }, [events, id]);

  if (status === "loading") return <div className="container page"><div className="loading-block"><Spinner /> Loading campaign…</div></div>;
  if (!campaign) {
    return (
      <div className="container page">
        <Empty title="Campaign not found" action={<Link className="btn btn-ghost btn-sm" to="/campaigns">Back to campaigns</Link>}>
          There's no campaign #{id} on this contract.
        </Empty>
      </div>
    );
  }

  const st = campaignStatus(campaign);
  const left = daysLeft(campaign.deadline);
  const claimedBy = new Set(claims.map((c) => c.actor.toLowerCase()));
  const myAlloc = account && allocations.find((a) => sameAddr(a.actor, account));
  const canClaim = myAlloc && !claimedBy.has(account.toLowerCase());

  return (
    <div className="container page">
      <Link to="/campaigns" className="back-link"><Icon name="back" size={14} /> All campaigns</Link>

      <div className="detail-grid">
        <div className="detail-main">
          <div className="detail-head">
            <CategoryMark category={campaign.category} />
            <div>
              <p className="eyebrow">{campaign.category} · Campaign #{campaign.id}</p>
              <h1 data-testid="campaign-title">{campaign.title}</h1>
              <p className="detail-sub">
                {campaign.location && <span><Icon name="pin" size={13} /> {campaign.location}</span>}
                <span><Icon name="clock" size={13} /> {st.key === "open" || st.key === "funded" ? `${left} day${left === 1 ? "" : "s"} left · ends ${formatDate(campaign.deadline)}` : `Ended ${formatDate(campaign.deadline)}`}</span>
                <StatusPill status={st} />
              </p>
            </div>
          </div>

          <div className="detail-progress">
            <div className="row-between">
              <p className="big-fig"><Eth value={campaign.raised} decimals={3} /></p>
              <p className="muted">of <Eth value={campaign.goal} decimals={2} /> goal · <b className="num">{Math.round(pct(campaign.raised, campaign.goal))}%</b></p>
            </div>
            <Progress value={campaign.raised} goal={campaign.goal} size="lg" />
            <dl className="detail-stats">
              <div><dt>Donors</dt><dd className="num">{campaign.donorCount}</dd></div>
              <div><dt>Allocated</dt><dd><Eth value={campaign.allocated} decimals={3} /></dd></div>
              <div><dt>Paid out</dt><dd><Eth value={campaign.claimed} decimals={3} /></dd></div>
              <div><dt>Beneficiaries</dt><dd className="num">{campaign.beneficiaryCount}</dd></div>
            </dl>
          </div>

          {canClaim && <ClaimBanner campaign={campaign} allocation={myAlloc} />}

          <section className="prose">
            <h2>About this campaign</h2>
            <p>{campaign.description || "No description provided."}</p>
            <p className="muted small">Created {formatDate(campaign.createdAt, true)}</p>
          </section>

          {isAdmin && <AdminPanel campaign={campaign} />}

          <section className="detail-tabs">
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === "donations"} className={tab === "donations" ? "on" : ""} onClick={() => setTab("donations")}>Donations <span className="count">{donations.length}</span></button>
              <button role="tab" aria-selected={tab === "beneficiaries"} className={tab === "beneficiaries" ? "on" : ""} onClick={() => setTab("beneficiaries")} data-testid="tab-beneficiaries">Beneficiaries <span className="count">{allocations.length}</span></button>
            </div>
            {tab === "donations" ? (
              donations.length ? (
                <div className="table-scroll"><table className="table">
                  <thead><tr><th>Donor</th><th className="r">Amount</th><th>When</th><th>Transaction</th></tr></thead>
                  <tbody>
                    {donations.map((d) => (
                      <tr key={d.key}><td><Address value={d.actor} /></td><td className="r"><Eth value={d.amount} /></td><td className="muted">{timeAgo(d.timestamp)}</td><td><TxLink hash={d.txHash} /></td></tr>
                    ))}
                  </tbody>
                </table></div>
              ) : <Empty title="No donations yet">Be the first to give to this campaign.</Empty>
            ) : (
              allocations.length ? (
                <div className="table-scroll"><table className="table">
                  <thead><tr><th>Beneficiary</th><th className="r">Allocated</th><th>Status</th><th>Transaction</th></tr></thead>
                  <tbody>
                    {allocations.map((a) => {
                      const done = claimedBy.has(a.actor.toLowerCase());
                      const claimEv = claims.find((c) => sameAddr(c.actor, a.actor));
                      return (
                        <tr key={a.key}>
                          <td><Address value={a.actor} /></td>
                          <td className="r"><Eth value={a.amount} /></td>
                          <td>{done ? <span className="pill pill-open"><span className="pill-dot" />Claimed</span> : <span className="pill pill-funded"><span className="pill-dot" />Awaiting claim</span>}</td>
                          <td><TxLink hash={(claimEv || a).txHash} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table></div>
              ) : <Empty title="No allocations yet">Funds stay in the contract until verified beneficiaries are added.</Empty>
            )}
          </section>
        </div>

        <aside className="detail-side">
          <div className="panel sticky">
            <h3>Support this campaign</h3>
            <DonateForm campaign={campaign} />
          </div>
        </aside>
      </div>
    </div>
  );
}
