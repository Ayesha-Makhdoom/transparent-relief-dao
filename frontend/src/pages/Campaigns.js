import React, { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useRelief, campaignStatus } from "../data/ReliefData";
import { CampaignRow } from "../components/CampaignList";
import { Empty, Icon, Spinner } from "../components/common";
import { pct } from "../lib/format";

const STATUSES = [["all", "All"], ["open", "Open"], ["funded", "Goal reached"], ["ended", "Ended"], ["paused", "Paused"]];
const SORTS = [["raised", "Most raised"], ["newest", "Newest"], ["ending", "Ending soon"], ["progress", "Closest to goal"]];

export default function Campaigns() {
  const { campaigns, status, isAdmin } = useRelief();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const cat = params.get("cat") || "all";
  const st = params.get("status") || "all";
  const sort = params.get("sort") || "raised";

  const set = (k, v, def) => {
    const next = new URLSearchParams(params);
    if (!v || v === def) next.delete(k); else next.set(k, v);
    setParams(next, { replace: true });
  };

  const categories = useMemo(() => [...new Set(campaigns.map((c) => c.category))].sort(), [campaigns]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = campaigns.filter((c) => {
      if (cat !== "all" && c.category !== cat) return false;
      if (st !== "all" && campaignStatus(c).key !== st) return false;
      if (needle && !(`${c.title} ${c.description} ${c.location} ${c.category}`.toLowerCase().includes(needle))) return false;
      return true;
    });
    const cmp = {
      raised: (a, b) => (b.raised > a.raised ? 1 : b.raised < a.raised ? -1 : 0),
      newest: (a, b) => b.createdAt - a.createdAt || b.id - a.id,
      ending: (a, b) => a.deadline - b.deadline,
      progress: (a, b) => pct(b.raised, b.goal) - pct(a.raised, a.goal),
    }[sort];
    return out.sort(cmp);
  }, [campaigns, q, cat, st, sort]);

  const filtered = q || cat !== "all" || st !== "all";

  return (
    <div className="container page">
      <div className="page-head row-between">
        <div>
          <p className="eyebrow">{campaigns.length} campaign{campaigns.length === 1 ? "" : "s"} on-chain</p>
          <h1>Relief campaigns</h1>
          <p className="muted measure">Each campaign holds its own funds. Money given to a campaign can only be allocated to that campaign's verified beneficiaries.</p>
        </div>
        {isAdmin && <Link to="/admin#create" className="btn btn-ink">New campaign</Link>}
      </div>

      <div className="filters" role="search">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Search by name, place or need…" value={q} onChange={(e) => set("q", e.target.value, "")} aria-label="Search campaigns" data-testid="campaign-search" />
        </label>
        <div className="chips" role="group" aria-label="Category">
          <button className={`chip ${cat === "all" ? "is-on" : ""}`} onClick={() => set("cat", "all", "all")}>All causes</button>
          {categories.map((c) => (
            <button key={c} className={`chip ${cat === c ? "is-on" : ""}`} onClick={() => set("cat", c, "all")} data-testid={`cat-${c}`}>{c}</button>
          ))}
        </div>
        <div className="selects">
          <label className="select"><span>Status</span>
            <select value={st} onChange={(e) => set("status", e.target.value, "all")} data-testid="status-filter">
              {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="select"><span>Sort</span>
            <select value={sort} onChange={(e) => set("sort", e.target.value, "raised")} data-testid="sort-select">
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
      </div>

      {status === "loading" ? (
        <div className="loading-block"><Spinner /> Loading campaigns from the chain…</div>
      ) : list.length ? (
        <>
          {filtered && <p className="result-count muted" data-testid="result-count">{list.length} result{list.length === 1 ? "" : "s"}</p>}
          <div className="camp-list">{list.map((c) => <CampaignRow key={c.id} c={c} />)}</div>
        </>
      ) : (
        <Empty
          title={filtered ? "No campaigns match those filters" : "No campaigns yet"}
          action={filtered ? <button className="btn btn-ghost btn-sm" onClick={() => setParams({}, { replace: true })}>Clear filters</button> :
            isAdmin ? <Link to="/admin#create" className="btn btn-ink btn-sm">Create the first campaign</Link> : null}
        >
          {filtered ? "Try a different search term or category." : "When the admin creates a campaign it will appear here automatically."}
        </Empty>
      )}
    </div>
  );
}
