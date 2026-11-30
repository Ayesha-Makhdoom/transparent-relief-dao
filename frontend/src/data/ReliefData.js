import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CONTRACT_ADDRESS, DEPLOY_BLOCK } from "../contract/config";
import { readProvider, readContract, iface } from "../lib/chain";
import { parseError } from "../lib/errors";
import { useWallet } from "../wallet/WalletContext";
import { sameAddr } from "../lib/format";

const DataContext = createContext(null);
const POLL_MS = 2500;

const EVENT_KIND = {
  DonationReceived: "donation",
  CampaignDonationReceived: "donation",
  VictimVerified: "allocation",
  CampaignBeneficiaryAdded: "allocation",
  FundsClaimed: "claim",
  CampaignFundsClaimed: "claim",
  CampaignCreated: "campaign",
  CampaignStatusChanged: "campaign",
  AdminTransferred: "governance",
};

function normaliseCampaign(c) {
  return {
    id: Number(c.id),
    title: c.title,
    description: c.description,
    category: c.category || "General",
    location: c.location,
    goal: c.goal,
    raised: c.raised,
    allocated: c.allocated,
    claimed: c.claimed,
    deadline: Number(c.deadline),
    createdAt: Number(c.createdAt),
    donorCount: Number(c.donorCount),
    beneficiaryCount: Number(c.beneficiaryCount),
    active: c.active,
  };
}

function normaliseLog(log, parsed) {
  const a = parsed.args;
  const name = parsed.name;
  const ev = {
    key: `${log.transactionHash}-${log.index}`,
    name,
    kind: EVENT_KIND[name] || "other",
    txHash: log.transactionHash,
    blockNumber: log.blockNumber,
    logIndex: log.index,
    campaignId: null,
    actor: null,
    amount: null,
    timestamp: null,
    meta: {},
  };
  switch (name) {
    case "DonationReceived": ev.actor = a.donor; ev.amount = a.amount; break;
    case "CampaignDonationReceived": ev.actor = a.donor; ev.amount = a.amount; ev.campaignId = Number(a.campaignId); break;
    case "VictimVerified": ev.actor = a.victim; ev.amount = a.allocation; break;
    case "CampaignBeneficiaryAdded": ev.actor = a.beneficiary; ev.amount = a.amount; ev.campaignId = Number(a.campaignId); break;
    case "FundsClaimed": ev.actor = a.victim; ev.amount = a.amount; break;
    case "CampaignFundsClaimed": ev.actor = a.beneficiary; ev.amount = a.amount; ev.campaignId = Number(a.campaignId); break;
    case "CampaignCreated": ev.campaignId = Number(a.campaignId); ev.amount = a.goal; ev.meta = { title: a.title }; break;
    case "CampaignStatusChanged": ev.campaignId = Number(a.campaignId); ev.meta = { active: a.active }; break;
    case "AdminTransferred": ev.actor = a.newAdmin; ev.meta = { previous: a.previousAdmin }; break;
    default: break;
  }
  return ev;
}

const EMPTY = {
  status: "loading",
  error: null,
  admin: null,
  totals: null,
  campaigns: [],
  events: [],
  blockNumber: null,
  updatedAt: null,
};

export function ReliefDataProvider({ children }) {
  const { txCounter, account } = useWallet();
  const [state, setState] = useState(EMPTY);
  const inFlight = useRef(false);
  const lastBlock = useRef(-1);
  const logCursor = useRef(DEPLOY_BLOCK - 1);
  const eventsRef = useRef([]);
  const tsCache = useRef(new Map());

  const load = useCallback(async (force = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const bn = await readProvider.getBlockNumber();

      // Chain was reset (e.g. hardhat node restarted) - start over
      if (bn < lastBlock.current) {
        logCursor.current = DEPLOY_BLOCK - 1;
        eventsRef.current = [];
        tsCache.current.clear();
        lastBlock.current = -1;
      }
      if (!force && bn === lastBlock.current) return;

      const code = await readProvider.getCode(CONTRACT_ADDRESS);
      if (!code || code === "0x") {
        setState({ ...EMPTY, status: "not-deployed", blockNumber: bn });
        lastBlock.current = bn;
        return;
      }

      const [admin, totalDonated, totalAllocated, totalClaimed, balance, available,
        campaignUnallocated, generalDonated, rawCampaigns] = await Promise.all([
        readContract.admin(),
        readContract.totalDonated(),
        readContract.totalAllocated(),
        readContract.totalClaimed(),
        readContract.getContractBalance(),
        readContract.getAvailableFunds(),
        readContract.campaignUnallocated(),
        readContract.generalDonated(),
        readContract.getCampaigns(),
      ]);

      // Incrementally fetch new event logs
      if (bn > logCursor.current) {
        const logs = await readProvider.getLogs({
          address: CONTRACT_ADDRESS,
          fromBlock: logCursor.current + 1,
          toBlock: bn,
        });
        const fresh = [];
        for (const log of logs) {
          let parsed = null;
          try { parsed = iface.parseLog(log); } catch { /* not ours */ }
          if (parsed) fresh.push(normaliseLog(log, parsed));
        }
        const needTs = [...new Set(fresh.map((e) => e.blockNumber))].filter((b) => !tsCache.current.has(b));
        const blocks = await Promise.all(needTs.map((b) => readProvider.getBlock(b)));
        blocks.forEach((blk) => blk && tsCache.current.set(blk.number, blk.timestamp));
        fresh.forEach((e) => { e.timestamp = tsCache.current.get(e.blockNumber) || null; });
        eventsRef.current = [...fresh.reverse(), ...eventsRef.current];
        logCursor.current = bn;
      }

      lastBlock.current = bn;
      setState({
        status: "ready",
        error: null,
        admin,
        totals: { totalDonated, totalAllocated, totalClaimed, balance, available, campaignUnallocated, generalDonated },
        campaigns: rawCampaigns.map(normaliseCampaign),
        events: eventsRef.current,
        blockNumber: bn,
        updatedAt: Date.now(),
      });
    } catch (err) {
      setState((s) => ({ ...s, status: s.status === "ready" ? "ready" : "error", error: parseError(err), stale: true }));
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    load(true);
    const t = setInterval(() => load(false), POLL_MS);
    const onFocus = () => load(true);
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [load]);

  useEffect(() => { if (txCounter > 0) load(true); }, [txCounter, load]);

  const derived = useMemo(() => {
    const donors = new Set();
    const beneficiaries = new Set();
    for (const e of state.events) {
      if (e.kind === "donation") donors.add(e.actor.toLowerCase());
      if (e.kind === "allocation") beneficiaries.add(e.actor.toLowerCase());
    }
    return { donorCount: donors.size, beneficiaryCount: beneficiaries.size };
  }, [state.events]);

  const isAdmin = sameAddr(account, state.admin);

  const value = useMemo(() => ({ ...state, ...derived, isAdmin, refresh: () => load(true) }),
    [state, derived, isAdmin, load]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export const useRelief = () => useContext(DataContext);

export function campaignStatus(c) {
  const now = Math.floor(Date.now() / 1000);
  if (!c.active) return { key: "paused", label: "Paused" };
  if (now > c.deadline) return { key: "ended", label: "Ended" };
  if (c.raised >= c.goal) return { key: "funded", label: "Goal reached" };
  return { key: "open", label: "Open" };
}

export function acceptsDonations(c) {
  const s = campaignStatus(c).key;
  return s === "open" || s === "funded";
}
