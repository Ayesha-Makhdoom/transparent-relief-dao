import React, { useEffect } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import Header, { Logo } from "./components/Header";
import { Toasts, ReceiptDrawer, Banners } from "./components/Overlays";
import Landing from "./pages/Landing";
import Campaigns from "./pages/Campaigns";
import CampaignDetail from "./pages/CampaignDetail";
import Dashboard from "./pages/Dashboard";
import Donate from "./pages/Donate";
import Ledger from "./pages/Ledger";
import Admin from "./pages/Admin";
import Account from "./pages/Account";
import { CHAIN, CONTRACT_ADDRESS } from "./contract/config";
import { Empty } from "./components/common";
import "./styles.css";

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <Logo />
          <p className="muted small footer-note">An open, on-chain relief fund. Every figure on this site is read from the contract — nothing is entered by hand.</p>
        </div>
        <nav className="footer-links" aria-label="Footer">
          <Link to="/campaigns">Campaigns</Link>
          <Link to="/dashboard">Dashboard</Link>
          <Link to="/ledger">Public ledger</Link>
          <Link to="/donate">Donate</Link>
          <Link to="/account">My wallet</Link>
        </nav>
        <div className="footer-chain small">
          <p className="eyebrow">Network</p>
          <p>{CHAIN.name}</p>
          <p className="mono muted break">{CONTRACT_ADDRESS}</p>
        </div>
      </div>
    </footer>
  );
}

function NotFound() {
  return (
    <div className="container page">
      <Empty title="Page not found" action={<Link to="/" className="btn btn-ghost btn-sm">Go home</Link>}>
        That address doesn't exist on this site.
      </Empty>
    </div>
  );
}

export default function App() {
  return (
    <div className="app">
      <ScrollTop />
      <Header />
      <Banners />
      <main className="main">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/campaigns" element={<Campaigns />} />
          <Route path="/campaigns/:id" element={<CampaignDetail />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/donate" element={<Donate />} />
          <Route path="/ledger" element={<Ledger />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/account" element={<Account />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <Toasts />
      <ReceiptDrawer />
    </div>
  );
}
