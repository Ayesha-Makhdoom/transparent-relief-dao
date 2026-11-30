import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useRelief, acceptsDonations } from "../data/ReliefData";
import DonateForm from "../components/DonateForm";
import { Eth, Icon, Progress } from "../components/common";
import { pct } from "../lib/format";

export default function Donate() {
  const { campaigns, totals } = useRelief();
  const [params, setParams] = useSearchParams();
  const open = campaigns.filter(acceptsDonations);
  const target = params.get("to") || "pool";
  const campaign = target === "pool" ? null : open.find((c) => String(c.id) === target) || null;

  const choose = (v) => setParams(v === "pool" ? {} : { to: v }, { replace: true });

  return (
    <div className="container page donate-page">
      <div className="page-head">
        <p className="eyebrow">Donate</p>
        <h1>Choose where your ETH goes</h1>
        <p className="muted measure">Earmark it for a campaign, or give to the general pool so the admin can direct it to wherever the need is greatest.</p>
      </div>

      <div className="donate-grid">
        <fieldset className="dest-list" data-testid="destination-list">
          <legend className="sr-only">Destination</legend>
          <label className={`dest ${target === "pool" ? "on" : ""}`}>
            <input type="radio" name="dest" value="pool" checked={target === "pool"} onChange={() => choose("pool")} />
            <div className="dest-body">
              <p className="dest-title">General relief pool</p>
              <p className="muted small">Flexible funds, allocated to verified victims as needs arise. Unallocated now: <Eth value={totals?.available} decimals={3} /></p>
            </div>
          </label>
          {open.map((c) => (
            <label key={c.id} className={`dest ${String(c.id) === target ? "on" : ""}`}>
              <input type="radio" name="dest" value={c.id} checked={String(c.id) === target} onChange={() => choose(String(c.id))} />
              <div className="dest-body">
                <p className="dest-title">{c.title}</p>
                <p className="muted small">{c.category} · {c.location} · {Math.round(pct(c.raised, c.goal))}% funded</p>
                <Progress value={c.raised} goal={c.goal} size="sm" />
              </div>
            </label>
          ))}
          {open.length === 0 && <p className="muted small">No campaigns are open right now.</p>}
        </fieldset>

        <div className="panel sticky">
          <p className="eyebrow">Donating to</p>
          <h3 data-testid="donate-target">{campaign ? campaign.title : "General relief pool"}</h3>
          {campaign && <Link to={`/campaigns/${campaign.id}`} className="link-arrow small">View campaign <Icon name="arrow" size={12} /></Link>}
          <DonateForm key={target} campaign={campaign} />
        </div>
      </div>
    </div>
  );
}
