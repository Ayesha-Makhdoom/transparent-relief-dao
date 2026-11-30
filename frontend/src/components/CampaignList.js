import React from "react";
import { Link } from "react-router-dom";
import { campaignStatus } from "../data/ReliefData";
import { daysLeft, formatEth, pct } from "../lib/format";
import { Icon, Progress, StatusPill } from "./common";

const CAT_COLORS = {
  Shelter: "#b45b2a", Water: "#2d6aa3", Medical: "#b23a48", Food: "#8a6a12",
  Education: "#5b4b9a", General: "#3f4a46",
};

export function CategoryMark({ category }) {
  const color = CAT_COLORS[category] || CAT_COLORS.General;
  return <span className="cat-mark" style={{ "--cat": color }}>{(category || "G").slice(0, 2)}</span>;
}

export function CampaignRow({ c }) {
  const status = campaignStatus(c);
  const left = daysLeft(c.deadline);
  return (
    <Link to={`/campaigns/${c.id}`} className="camp-row" data-testid="campaign-row">
      <CategoryMark category={c.category} />
      <div className="camp-main">
        <div className="camp-meta">
          <span className="camp-cat">{c.category}</span>
          {c.location && <span className="camp-loc"><Icon name="pin" size={12} />{c.location}</span>}
        </div>
        <h3 className="camp-title">{c.title}</h3>
        <Progress value={c.raised} goal={c.goal} size="sm" label={`${c.title} funding progress`} />
      </div>
      <div className="camp-figs">
        <div><span className="num fig-strong">{formatEth(c.raised, 2)}</span><span className="fig-sub"> / {formatEth(c.goal, 2)} ETH</span></div>
        <div className="fig-sub">{Math.round(pct(c.raised, c.goal))}% · {c.donorCount} donor{c.donorCount === 1 ? "" : "s"}</div>
      </div>
      <div className="camp-side">
        <StatusPill status={status} />
        <span className="fig-sub">{status.key === "open" || status.key === "funded" ? `${left} day${left === 1 ? "" : "s"} left` : status.key === "ended" ? "Closed for donations" : "Admin paused"}</span>
      </div>
      <span className="camp-arrow"><Icon name="arrow" /></span>
    </Link>
  );
}
