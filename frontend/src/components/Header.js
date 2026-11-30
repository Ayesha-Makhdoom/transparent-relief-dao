import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useWallet } from "../wallet/WalletContext";
import { useRelief } from "../data/ReliefData";
import { Icon, Eth, CopyButton } from "./common";
import { shortAddr } from "../lib/format";
import { CHAIN } from "../contract/config";

export function Logo() {
  return (
    <Link to="/" className="brand" aria-label="Transparent Relief home">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <rect x="1" y="1" width="30" height="30" rx="7" fill="var(--ink)" />
        <path d="M9 11h14M16 11v12" stroke="var(--paper)" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="23" cy="22" r="3" fill="var(--accent-bright)" />
      </svg>
      <span className="brand-name">Transparent Relief</span>
      <span className="brand-tag">DAO</span>
    </Link>
  );
}

function WalletButton() {
  const { account, connectWallet, disconnect, connecting, walletBalance, wrongNetwork, hasWallet } = useWallet();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!account) {
    return (
      <button className="btn btn-ink btn-sm" onClick={connectWallet} disabled={connecting} data-testid="connect-wallet">
        <Icon name="wallet" size={15} />
        {connecting ? "Connecting…" : hasWallet ? <span>Connect<span className="hide-sm"> wallet</span></span> : "Get MetaMask"}
      </button>
    );
  }

  return (
    <div className="wallet-menu" ref={ref}>
      <button className={`wallet-chip ${wrongNetwork ? "is-wrong" : ""}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="wallet-chip">
        <span className="wallet-dot" />
        <span className="mono">{shortAddr(account)}</span>
        {walletBalance !== null && !wrongNetwork && <span className="wallet-bal"><Eth value={walletBalance} decimals={3} /></span>}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-head">
            <span className="eyebrow">Connected · {CHAIN.name}</span>
            <span className="mono menu-addr">{account} <CopyButton text={account} /></span>
          </div>
          <Link to="/account" className="menu-item" onClick={() => setOpen(false)}>My wallet &amp; claims</Link>
          <button className="menu-item" onClick={() => { setOpen(false); disconnect(); }} data-testid="disconnect">Disconnect</button>
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const { isAdmin } = useRelief();
  const [mobile, setMobile] = useState(false);
  const loc = useLocation();
  useEffect(() => setMobile(false), [loc.pathname]);

  const links = [
    ["/campaigns", "Campaigns"],
    ["/dashboard", "Dashboard"],
    ["/ledger", "Ledger"],
    ["/donate", "Donate"],
  ];
  if (isAdmin) links.push(["/admin", "Admin"]);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Logo />
        <nav className={`nav ${mobile ? "is-open" : ""}`} aria-label="Main">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>{label}</NavLink>
          ))}
          <NavLink to="/account" className={({ isActive }) => `nav-link nav-mobile-only ${isActive ? "active" : ""}`}>My wallet</NavLink>
        </nav>
        <div className="header-actions">
          <WalletButton />
          <button className="icon-btn menu-toggle" onClick={() => setMobile((m) => !m)} aria-label="Toggle menu" aria-expanded={mobile}>
            <Icon name={mobile ? "x" : "menu"} size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}
