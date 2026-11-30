import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ethers } from "ethers";
import { useRelief, campaignStatus } from "../data/ReliefData";
import { useWallet } from "../wallet/WalletContext";
import { Address, Eth, Field, Icon, Spinner, StatusPill } from "../components/common";
import { formatEth } from "../lib/format";

const CATEGORIES = ["Shelter", "Food", "Water", "Medical", "Education", "General"];

function toDateInput(d) {
  return d.toISOString().slice(0, 10);
}

function CreateCampaign() {
  const { sendTx } = useWallet();
  const blank = { title: "", description: "", category: "Shelter", location: "", goal: "", deadline: toDateInput(new Date(Date.now() + 30 * 86400000)) };
  const [f, setF] = useState(blank);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const upd = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const n = {};
    if (!f.title.trim()) n.title = "Give the campaign a title.";
    else if (f.title.trim().length > 120) n.title = "Keep the title under 120 characters.";
    if (f.description.length > 2000) n.description = "Description must be under 2000 characters.";
    if (!f.location.trim()) n.location = "Where is the relief needed?";
    let goal = 0n;
    try { goal = ethers.parseEther(f.goal.trim() || "x"); } catch { n.goal = "Enter a goal in ETH, e.g. 10"; }
    if (!n.goal && goal <= 0n) n.goal = "Goal must be greater than zero.";
    const deadline = Math.floor(new Date(`${f.deadline}T23:59:59`).getTime() / 1000);
    if (!f.deadline || Number.isNaN(deadline)) n.deadline = "Pick an end date.";
    else if (deadline <= Date.now() / 1000) n.deadline = "End date must be in the future.";
    setErrs(n); setMsg(null);
    if (Object.keys(n).length) return;

    setBusy(true);
    try {
      const r = await sendTx(`Create campaign “${f.title.trim()}”`, (c) =>
        c.createCampaign(f.title.trim(), f.description.trim(), f.category, f.location.trim(), goal, deadline));
      setMsg({ ok: true, text: `Campaign created in block #${r.blockNumber}.` });
      setF(blank);
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally { setBusy(false); }
  };

  return (
    <section className="panel" id="create">
      <div className="panel-head"><h3>Create a campaign</h3><span className="muted small">createCampaign()</span></div>
      <form onSubmit={submit} noValidate className="form-cols" data-testid="create-campaign-form">
        <Field label="Title" htmlFor="c-title" error={errs.title}>
          <input id="c-title" className="input" value={f.title} onChange={upd("title")} placeholder="e.g. Flood shelters for Jacobabad" data-testid="c-title" />
        </Field>
        <Field label="Location" htmlFor="c-loc" error={errs.location}>
          <input id="c-loc" className="input" value={f.location} onChange={upd("location")} placeholder="District, region" data-testid="c-location" />
        </Field>
        <Field label="Category" htmlFor="c-cat">
          <select id="c-cat" className="input" value={f.category} onChange={upd("category")}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Funding goal" htmlFor="c-goal" error={errs.goal}>
          <div className="amount-input">
            <input id="c-goal" inputMode="decimal" value={f.goal} onChange={upd("goal")} placeholder="10" data-testid="c-goal" />
            <span className="amount-unit">ETH</span>
          </div>
        </Field>
        <Field label="Accept donations until" htmlFor="c-deadline" error={errs.deadline}>
          <input id="c-deadline" type="date" className="input" value={f.deadline} onChange={upd("deadline")} data-testid="c-deadline" />
        </Field>
        <Field label="Description" htmlFor="c-desc" error={errs.description} hint={`${f.description.length}/2000`}>
          <textarea id="c-desc" className="input" rows={4} value={f.description} onChange={upd("description")} placeholder="What will the money pay for, and how will beneficiaries be verified?" data-testid="c-desc" />
        </Field>
        <div className="form-actions">
          <button className="btn btn-ink" type="submit" disabled={busy} data-testid="c-submit">{busy ? <><Spinner small /> Creating…</> : "Publish campaign on-chain"}</button>
          {msg && <p className={msg.ok ? "ok-text" : "error-text"} role="status" data-testid="create-msg">{msg.text}</p>}
        </div>
      </form>
    </section>
  );
}

function ManageCampaigns() {
  const { campaigns } = useRelief();
  const { sendTx } = useWallet();
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);

  const toggle = async (c) => {
    setBusy(c.id); setErr(null);
    try { await sendTx(c.active ? `Pause “${c.title}”` : `Resume “${c.title}”`, (k) => k.setCampaignActive(c.id, !c.active)); }
    catch (e) { setErr(e.message); }
    finally { setBusy(null); }
  };

  return (
    <section className="panel span-2">
      <div className="panel-head"><h3>Campaigns</h3><span className="muted small">Pause, resume, or open a campaign to allocate funds</span></div>
      {err && <div className="notice notice-error"><Icon name="alert" /> {err}</div>}
      {campaigns.length === 0 ? <p className="muted">No campaigns yet.</p> : (
        <div className="table-scroll">
          <table className="table" data-testid="manage-table">
            <thead><tr><th>#</th><th>Campaign</th><th>Status</th><th className="r">Raised</th><th className="r">Unallocated</th><th></th></tr></thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td className="mono muted">{c.id}</td>
                  <td className="ellipsis"><Link to={`/campaigns/${c.id}`}>{c.title}</Link></td>
                  <td><StatusPill status={campaignStatus(c)} /></td>
                  <td className="r num">{formatEth(c.raised, 3)}</td>
                  <td className="r num">{formatEth(c.raised - c.allocated, 3)}</td>
                  <td className="r nowrap">
                    <button className="btn btn-ghost btn-xs" onClick={() => toggle(c)} disabled={busy !== null} data-testid={`toggle-${c.id}`}>
                      {busy === c.id ? <Spinner small /> : c.active ? "Pause" : "Resume"}
                    </button>
                    <Link className="btn btn-ghost btn-xs" to={`/campaigns/${c.id}`}>Allocate</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function VerifyVictim() {
  const { totals } = useRelief();
  const { sendTx } = useWallet();
  const [addr, setAddr] = useState("");
  const [amt, setAmt] = useState("");
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const n = {};
    if (!ethers.isAddress(addr.trim())) n.addr = "Enter a valid 0x wallet address.";
    let wei = 0n;
    try { wei = ethers.parseEther(amt.trim() || "x"); } catch { n.amt = "Enter a valid ETH amount."; }
    if (!n.amt && wei <= 0n) n.amt = "Amount must be greater than zero.";
    if (!n.amt && totals && wei > totals.available) n.amt = "More than the general pool's unallocated funds.";
    setErrs(n); setMsg(null);
    if (Object.keys(n).length) return;
    setBusy(true);
    try {
      const r = await sendTx("Verify victim & allocate", (c) => c.addVictim(ethers.getAddress(addr.trim()), wei));
      setMsg({ ok: true, text: `Victim verified in block #${r.blockNumber}.` });
      setAddr(""); setAmt("");
    } catch (err) { setMsg({ ok: false, text: err.message }); }
    finally { setBusy(false); }
  };

  return (
    <section className="panel">
      <div className="panel-head"><h3>General pool: verify a victim</h3><span className="muted small">addVictim()</span></div>
      <p className="muted small">Unallocated in the general pool: <Eth value={totals?.available} /></p>
      <form onSubmit={submit} noValidate className="form-grid" data-testid="verify-form">
        <Field label="Victim wallet" htmlFor="v-addr" error={errs.addr}>
          <input id="v-addr" className="input mono" value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="0x…" data-testid="v-addr" />
        </Field>
        <Field label="Allocation" htmlFor="v-amt" error={errs.amt}>
          <div className="amount-input">
            <input id="v-amt" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="0.00" data-testid="v-amt" />
            <span className="amount-unit">ETH</span>
          </div>
        </Field>
        <button className="btn btn-ink" disabled={busy} data-testid="v-submit">{busy ? <><Spinner small /> Sending…</> : "Verify & allocate"}</button>
      </form>
      {msg && <p className={msg.ok ? "ok-text" : "error-text"} role="status" data-testid="verify-msg">{msg.text}</p>}
    </section>
  );
}

function TransferAdmin() {
  const { sendTx } = useWallet();
  const [addr, setAddr] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(null);
    if (!ethers.isAddress(addr.trim())) return setErr("Enter a valid 0x wallet address.");
    if (confirm !== "TRANSFER") return setErr("Type TRANSFER to confirm.");
    setBusy(true);
    try { await sendTx("Transfer admin role", (c) => c.transferAdmin(ethers.getAddress(addr.trim()))); setAddr(""); setConfirm(""); }
    catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  };

  return (
    <section className="panel panel-danger">
      <div className="panel-head"><h3>Hand over admin</h3><span className="muted small">transferAdmin()</span></div>
      <p className="muted small">Moves all admin rights to another wallet (for example a multisig). You will lose access to this page immediately.</p>
      <form onSubmit={submit} noValidate className="form-grid">
        <Field label="New admin wallet" htmlFor="t-addr"><input id="t-addr" className="input mono" value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="0x…" /></Field>
        <Field label="Type TRANSFER to confirm" htmlFor="t-confirm"><input id="t-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
        <button className="btn btn-danger" disabled={busy}>{busy ? <Spinner small /> : "Transfer admin"}</button>
      </form>
      {err && <p className="error-text" role="alert">{err}</p>}
    </section>
  );
}

export default function Admin() {
  const { account, connectWallet } = useWallet();
  const { admin, isAdmin, status } = useRelief();
  const loc = useLocation();

  useEffect(() => {
    if (isAdmin && loc.hash) document.querySelector(loc.hash)?.scrollIntoView({ behavior: "smooth" });
  }, [isAdmin, loc.hash]);

  if (!account) {
    return (
      <div className="container page narrow gate" data-testid="admin-gate">
        <Icon name="shield" size={28} />
        <h1>Admin console</h1>
        <p className="muted">Connect the admin wallet to create campaigns and allocate funds.</p>
        <button className="btn btn-ink" onClick={connectWallet}>Connect wallet</button>
      </div>
    );
  }
  if (status === "loading") return <div className="container page"><div className="loading-block"><Spinner /> Checking permissions…</div></div>;
  if (!isAdmin) {
    return (
      <div className="container page narrow gate" data-testid="admin-denied">
        <Icon name="shield" size={28} />
        <h1>Restricted</h1>
        <p className="muted">Only the contract admin can manage campaigns and funds. The contract rejects these calls from any other wallet.</p>
        <dl className="kv">
          <dt>Admin</dt><dd><Address value={admin} /></dd>
          <dt>You</dt><dd><Address value={account} /></dd>
        </dl>
        <Link to="/campaigns" className="btn btn-ghost">Browse campaigns</Link>
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="page-head">
        <p className="eyebrow">Signed in as admin</p>
        <h1>Admin console</h1>
        <p className="muted measure">Every action here is a transaction signed by your wallet and recorded in the public ledger.</p>
      </div>
      <div className="admin-grid">
        <CreateCampaign />
        <VerifyVictim />
        <ManageCampaigns />
        <TransferAdmin />
      </div>
    </div>
  );
}
