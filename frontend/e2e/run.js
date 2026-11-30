/* End-to-end test of the Transparent Relief DApp.
 *
 * Requires: `npm run chain`, `npm run deploy:local`, `npm run seed:local`
 * and `npm start` (http://localhost:3000) to be running.
 *
 * MetaMask can't be automated headlessly, so this injects a minimal EIP-1193
 * test wallet that forwards every RPC call to the real Hardhat node using its
 * unlocked dev accounts. Every transaction is genuinely mined; each step then
 * verifies state ON-CHAIN through an independent RPC connection.
 */
const { chromium } = require("playwright");
const { ethers } = require("ethers");
const path = require("path");
const fs = require("fs");
const deployment = require("../src/contract/deployment.json");
const { abi } = require("../src/contract/ReliefFund.json");

const APP = process.env.APP_URL || "http://localhost:3000";
const RPC = "http://127.0.0.1:8545";
const SHOTS = process.env.SHOT_DIR || path.join(__dirname, "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

const node = new ethers.JsonRpcProvider(RPC, 31337, { staticNetwork: true });
const fund = new ethers.Contract(deployment.address, abi, node);
const eth = (v) => ethers.parseEther(v);

const results = [];
const consoleErrors = [];

async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    results.push({ name, status: "PASS", ms: Date.now() - t });
    console.log(`PASS  ${name}`);
  } catch (e) {
    results.push({ name, status: "FAIL", ms: Date.now() - t, error: e.message.split("\n")[0] });
    console.log(`FAIL  ${name}\n      ${e.message.split("\n").slice(0, 3).join("\n      ")}`);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
// Retries an async check until it passes (UI re-renders are async)
async function eventually(fn, msg, timeout = 5000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { if (await fn()) return; } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(msg + (last ? ` (${last.message})` : ""));
}
const rowCount = (page, n) => eventually(async () => (await page.getByTestId("campaign-row").count()) === n, `expected ${n} campaign rows`);

/* ---------- injected test wallet ---------- */
function walletInitScript() {
  const listeners = {};
  // Like MetaMask, the connection survives page reloads (kept in sessionStorage)
  const saved = JSON.parse(sessionStorage.getItem("__testWallet") || "{}");
  const state = { account: null, connected: false, chainId: "0x7a69", ...saved, rejectNext: false };
  const save = () => sessionStorage.setItem("__testWallet", JSON.stringify({ account: state.account, connected: state.connected, chainId: state.chainId }));
  const emit = (ev, data) => { save(); (listeners[ev] || []).forEach((f) => f(data)); };
  window.__wallet = {
    setAccount(a) { state.account = a; save(); if (state.connected) emit("accountsChanged", [a]); },
    setChain(hex) { state.chainId = hex; emit("chainChanged", hex); },
    rejectNext() { state.rejectNext = true; },
  };
  window.ethereum = {
    isMetaMask: true,
    on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); },
    removeListener(ev, f) { listeners[ev] = (listeners[ev] || []).filter((x) => x !== f); },
    async request({ method, params }) {
      switch (method) {
        case "eth_chainId": return state.chainId;
        case "net_version": return String(parseInt(state.chainId, 16));
        case "eth_accounts": return state.connected && state.account ? [state.account] : [];
        case "eth_requestAccounts":
          if (state.rejectNext) { state.rejectNext = false; throw Object.assign(new Error("User rejected the request."), { code: 4001 }); }
          state.connected = true; emit("accountsChanged", [state.account]); return [state.account];
        case "wallet_revokePermissions": state.connected = false; save(); return null;
        case "wallet_switchEthereumChain":
          state.chainId = params[0].chainId; emit("chainChanged", state.chainId); return null;
        case "eth_sendTransaction":
          if (state.rejectNext) { state.rejectNext = false; throw Object.assign(new Error("User rejected the request."), { code: 4001 }); }
          if (state.chainId !== "0x7a69") throw new Error("wrong chain");
          return window.__rpc(method, params);
        default:
          return window.__rpc(method, params);
      }
    },
  };
}

async function newPage(browser, { wallet = true, viewport = { width: 1366, height: 900 } } = {}) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(`[${page.url()}] ${m.text()}`); });
  page.on("pageerror", (e) => consoleErrors.push(`[pageerror ${page.url()}] ${e.message}`));
  if (wallet) {
    await page.exposeFunction("__rpc", async (method, params) => {
      const res = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      const j = await res.json();
      if (j.error) { const err = new Error(j.error.message); err.code = j.error.code; err.data = j.error.data; throw err; }
      return j.result;
    });
    await page.addInitScript(walletInitScript);
  }
  return { ctx, page };
}

async function connectAs(page, address) {
  await page.evaluate((a) => window.__wallet.setAccount(a), address);
  if (await page.getByTestId("connect-wallet").isVisible().catch(() => false)) {
    await page.getByTestId("connect-wallet").click();
  }
  await page.getByTestId("wallet-chip").waitFor({ timeout: 8000 });
}

async function waitToast(page, status, timeout = 20000) {
  const t = page.getByTestId(`toast-${status}`).last();
  await t.waitFor({ timeout });
  return (await t.innerText()).trim();
}
// Highest toast id currently on screen (toasts are numbered in creation order)
async function toastMark(page) {
  return page.evaluate(() => Math.max(0, ...[...document.querySelectorAll("[data-toast-id]")].map((e) => Number(e.dataset.toastId))));
}
// Click a button that sends a tx, then wait for a NEW success toast for it
async function clickTx(page, locator, timeout = 20000) {
  const mark = await toastMark(page);
  await locator.click();
  await page.waitForFunction(
    (m) => [...document.querySelectorAll("[data-testid=toast-success]")].some((e) => Number(e.dataset.toastId) > m),
    mark, { timeout });
}

async function goto(page, route) {
  await page.goto(APP + route, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
}

(async () => {
  const signers = await Promise.all([...Array(12).keys()].map(async (i) => (await node.getSigner(i)).getAddress()));
  const [ADMIN, DONOR, , DONOR3, , , BEN6, VICTIM7, BEN8, VICTIM9, OUTSIDER10] = signers;

  // Snapshot so the run is repeatable; reverted at the end
  const snapshot = await node.send("evm_snapshot", []);

  const browser = await chromium.launch();
  const { page } = await newPage(browser);

  /* ---------------- public pages, no wallet connected ---------------- */
  await step("Landing page renders live on-chain stats and ledger", async () => {
    await goto(page, "/");
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.locator(".ledger-lines li").first().waitFor({ timeout: 10000 });
    const total = await fund.totalDonated();
    assert(total > 0n, "seeded chain should have donations");
    await page.waitForTimeout(1200); // count-up animation
    const raised = await page.locator(".hero-figs dd").first().innerText();
    const expected = Number(ethers.formatEther(total)).toFixed(2);
    assert(raised.replace(/,/g, "").includes(String(Number(expected))), `hero shows ${raised}, chain says ${expected}`);
    await page.screenshot({ path: path.join(SHOTS, "desktop-landing.png"), fullPage: true });
  });

  await step("Every header nav link routes to its page", async () => {
    const map = { Campaigns: "Relief campaigns", Dashboard: "Dashboard", Ledger: "Public ledger", Donate: "Choose where your ETH goes" };
    for (const [link, heading] of Object.entries(map)) {
      await page.locator(".nav").getByRole("link", { name: link, exact: true }).click();
      await page.getByRole("heading", { level: 1, name: heading }).waitFor({ timeout: 5000 });
    }
    await page.locator(".site-header .brand").click();
    await page.waitForURL(APP + "/");
  });

  await step("Footer links route correctly", async () => {
    for (const [name, url] of [["Public ledger", "/ledger"], ["My wallet", "/account"], ["Campaigns", "/campaigns"]]) {
      await page.locator(".footer-links").getByRole("link", { name, exact: true }).click();
      await page.waitForURL(APP + url);
    }
  });

  await step("Landing CTAs (Browse campaigns, Audit ledger, Donate now) work", async () => {
    for (const [name, url] of [["Browse campaigns", "/campaigns"], ["Audit the ledger", "/ledger"], ["Donate now", "/donate"]]) {
      await goto(page, "/");
      await page.getByRole("link", { name }).first().click();
      await page.waitForURL(APP + url);
    }
  });

  await step("Unknown route shows 404 page", async () => {
    await goto(page, "/does-not-exist");
    await page.getByText("Page not found").waitFor();
  });

  await step("Campaign list matches on-chain campaign count", async () => {
    await goto(page, "/campaigns");
    await page.getByTestId("campaign-row").first().waitFor();
    const n = Number(await fund.campaignCount());
    assert((await page.getByTestId("campaign-row").count()) === n, "row count != campaignCount");
  });

  await step("Campaign search filters results", async () => {
    await page.getByTestId("campaign-search").fill("water");
    await rowCount(page, 1);
    assert((await page.getByTestId("campaign-row").first().innerText()).includes("Tharparkar"), "wrong match");
    assert(page.url().includes("q=water"), "search not reflected in URL");
    await page.getByTestId("campaign-search").fill("");
    await rowCount(page, Number(await fund.campaignCount()));
  });

  await step("Category chips and status filter work, with empty state + clear", async () => {
    await page.getByTestId("cat-Medical").click();
    await rowCount(page, 1);
    assert((await page.getByTestId("campaign-row").first().innerText()).includes("clinic"), "Medical filter shows wrong campaign");
    await page.getByTestId("status-filter").selectOption("paused");
    await page.getByText("No campaigns match those filters").waitFor();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await page.getByTestId("campaign-row").nth(4).waitFor();
  });

  await step("Sort by 'Ending soon' orders by deadline", async () => {
    await page.getByTestId("sort-select").selectOption("ending");
    await eventually(async () => (await page.getByTestId("campaign-row").first().innerText()).includes("Winter food rations"), "earliest deadline should be first");
  });

  await step("Campaign detail shows on-chain figures and tabs", async () => {
    await page.getByTestId("campaign-row").filter({ hasText: "Monsoon flood shelters" }).click();
    await page.getByTestId("campaign-title").waitFor();
    const c = await fund.getCampaign(0);
    const big = await page.locator(".big-fig").innerText();
    assert(big.includes(ethers.formatEther(c.raised).replace(/\.0$/, "")), `raised ${big} vs ${ethers.formatEther(c.raised)}`);
    await page.getByTestId("tab-beneficiaries").click();
    await page.getByText("Claimed").first().waitFor();
  });

  await step("Receipt drawer verifies a transaction on-chain", async () => {
    await page.locator(".tx-link").first().click();
    await page.getByTestId("receipt-status").waitFor({ timeout: 8000 });
    assert((await page.getByTestId("receipt-status").innerText()).includes("Success"), "receipt not success");
    await page.keyboard.press("Escape");
    await page.getByTestId("receipt-drawer").waitFor({ state: "detached" });
  });

  await step("Admin page shows connect gate without wallet", async () => {
    await goto(page, "/admin");
    await page.getByTestId("admin-gate").waitFor();
  });

  await step("Rejected wallet connection shows an error, stays disconnected", async () => {
    await page.evaluate((a) => { window.__wallet.setAccount(a); window.__wallet.rejectNext(); }, DONOR);
    await page.getByTestId("connect-wallet").click();
    const msg = await waitToast(page, "error");
    assert(/rejected/i.test(msg), msg);
    assert(await page.getByTestId("connect-wallet").isVisible(), "should still be disconnected");
  });

  /* ---------------- donor flows ---------------- */
  await step("Connect wallet (donor) shows address chip", async () => {
    await connectAs(page, DONOR);
    const chip = await page.getByTestId("wallet-chip").innerText();
    assert(chip.toLowerCase().includes(DONOR.slice(2, 6).toLowerCase()), chip);
  });

  await step("Non-admin is denied the admin console", async () => {
    await goto(page, "/admin");
    await page.getByTestId("admin-denied").waitFor();
    assert(!(await page.locator(".nav").getByRole("link", { name: "Admin" }).count()), "Admin link should be hidden");
  });

  await step("Donation form validation (empty, letters, zero, too many decimals)", async () => {
    await goto(page, "/campaigns/0");
    const input = page.getByTestId("amount-input");
    await input.waitFor();
    await page.getByTestId("donate-submit").click();
    await page.getByText("Enter an amount.").waitFor();
    await input.fill("abc");
    await page.getByText("Use numbers only").waitFor();
    await input.fill("0");
    await page.getByText("Amount must be greater than zero.").waitFor();
    await input.fill("0.0000000000000000001");
    await page.getByText("Too many decimal places").waitFor();
  });

  await step("Insufficient balance is blocked before sending", async () => {
    const before = await node.getTransactionCount(DONOR);
    await page.getByTestId("amount-input").fill("50000");
    await page.getByTestId("donate-submit").click();
    await page.getByText(/Insufficient balance/).waitFor();
    assert((await node.getTransactionCount(DONOR)) === before, "a tx was sent anyway");
  });

  await step("Rejected transaction shows error, nothing mined", async () => {
    const before = (await fund.getCampaign(0)).raised;
    await page.evaluate(() => window.__wallet.rejectNext());
    await page.getByTestId("amount-input").fill("0.1");
    await page.getByTestId("donate-submit").click();
    await page.getByTestId("donate-error").waitFor({ timeout: 10000 });
    assert(/rejected/i.test(await page.getByTestId("donate-error").innerText()), "wrong message");
    assert((await fund.getCampaign(0)).raised === before, "raised changed");
  });

  let donationHash;
  await step("Donate 0.5 ETH to a campaign — verified on-chain", async () => {
    const before = await fund.getCampaign(0);
    const contrib = await fund.campaignContributions(0, DONOR);
    await page.getByTestId("amount-input").fill("0.5");
    await page.getByTestId("donate-submit").click();
    await page.getByTestId("donation-success").waitFor({ timeout: 20000 });
    donationHash = await page.getByTestId("donation-success").locator(".tx-link").getAttribute("title");
    donationHash = donationHash.match(/0x[0-9a-f]{64}/i)[0];
    const receipt = await node.getTransactionReceipt(donationHash);
    assert(receipt && receipt.status === 1, "receipt not successful");
    const after = await fund.getCampaign(0);
    assert(after.raised - before.raised === eth("0.5"), "campaign.raised did not grow by 0.5");
    assert((await fund.campaignContributions(0, DONOR)) - contrib === eth("0.5"), "contribution mismatch");
    await waitToast(page, "success");
  });

  await step("New donation appears in the campaign's donation list (live)", async () => {
    await page.getByRole("button", { name: "Make another donation" }).click();
    await page.locator(".detail-tabs .tx-link").first().waitFor();
    const hashes = await page.locator(".detail-tabs .tx-link").evaluateAll((els) => els.map((e) => e.title));
    assert(hashes.some((h) => h.includes(donationHash)), "donation not listed");
  });

  await step("Donate 0.25 ETH to the general pool via Donate page — verified on-chain", async () => {
    const before = await fund.generalDonated();
    await goto(page, "/donate");
    await page.getByTestId("donate-target").waitFor();
    assert((await page.getByTestId("donate-target").innerText()).includes("General relief pool"), "default target");
    await page.getByTestId("amount-input").fill("0.25");
    await page.getByTestId("donate-submit").click();
    await page.getByTestId("donation-success").waitFor({ timeout: 20000 });
    assert((await fund.generalDonated()) - before === eth("0.25"), "generalDonated mismatch");
  });

  await step("Donate page: picking a campaign retargets the donation", async () => {
    await goto(page, "/donate");
    await page.getByTestId("destination-list").getByText("Clean water for Tharparkar").waitFor();
    await page.getByTestId("destination-list").getByText("Clean water for Tharparkar").click();
    await eventually(async () => (await page.getByTestId("donate-target").innerText()).includes("Tharparkar"), "target not switched");
    assert(page.url().includes("to=1"), "URL not updated");
  });

  await step("Wrong network: banner shown, Switch network fixes it", async () => {
    await page.evaluate(() => window.__wallet.setChain("0x1"));
    await page.getByTestId("wrong-network").waitFor();
    assert(await page.getByRole("button", { name: /Switch to Hardhat Local/ }).isVisible(), "form should offer network switch");
    await page.getByTestId("switch-network").click();
    await page.getByTestId("wrong-network").waitFor({ state: "detached" });
    await page.getByTestId("donate-submit").waitFor();
  });

  await step("Dashboard updates live when a donation is mined elsewhere", async () => {
    await goto(page, "/dashboard");
    await page.locator(".kpi dd").first().waitFor();
    await page.waitForTimeout(1500);
    const before = await page.getByTestId("live-indicator").innerText();
    const signer = await node.getSigner(3);
    const tx = await fund.connect(signer).donate({ value: eth("2") });
    await tx.wait();
    const target = Number(ethers.formatEther(await fund.totalDonated()));
    await page.waitForFunction((t) => {
      const v = document.querySelector(".kpi dd")?.innerText.replace(/[^0-9.]/g, "");
      return Math.abs(Number(v) - t) < 0.001;
    }, target, { timeout: 10000 });
    const afterInd = await page.getByTestId("live-indicator").innerText();
    assert(before !== afterInd, "block indicator didn't move");
    await page.screenshot({ path: path.join(SHOTS, "desktop-dashboard.png"), fullPage: true });
  });

  await step("Chart tooltip appears on hover", async () => {
    const box = await page.locator("svg.chart").boundingBox();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2);
    await page.locator(".chart-wrap .tooltip").waitFor({ timeout: 3000 });
  });

  /* ---------------- admin flows ---------------- */
  await step("Switching account to admin reveals Admin nav + console", async () => {
    await page.evaluate((a) => window.__wallet.setAccount(a), ADMIN);
    await page.locator(".nav").getByRole("link", { name: "Admin" }).waitFor();
    await page.locator(".nav").getByRole("link", { name: "Admin" }).click();
    await page.getByRole("heading", { name: "Admin console" }).waitFor();
  });

  await step("Create-campaign validation errors", async () => {
    await page.getByTestId("c-deadline").fill("2020-01-01");
    await page.getByTestId("c-submit").click();
    await page.getByText("Give the campaign a title.").waitFor();
    await page.getByText("Enter a goal in ETH").waitFor();
    await page.getByText("End date must be in the future.").waitFor();
    await page.getByText("Where is the relief needed?").waitFor();
  });

  await step("Admin creates a campaign — verified on-chain and listed", async () => {
    const n = await fund.campaignCount();
    const d = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    await page.getByTestId("c-title").fill("Heatwave cooling centres");
    await page.getByTestId("c-location").fill("Jacobabad");
    await page.getByTestId("c-goal").fill("6");
    await page.getByTestId("c-deadline").fill(d);
    await page.getByTestId("c-desc").fill("Water, shade and oral rehydration for outdoor workers.");
    await page.getByTestId("c-submit").click();
    await page.getByTestId("create-msg").filter({ hasText: "Campaign created" }).waitFor({ timeout: 20000 });
    assert((await fund.campaignCount()) === n + 1n, "campaignCount");
    const c = await fund.getCampaign(n);
    assert(c.title === "Heatwave cooling centres" && c.goal === eth("6") && c.location === "Jacobabad", "fields");
    await page.getByTestId("manage-table").getByText("Heatwave cooling centres").waitFor();
  });

  await step("Admin pauses and resumes a campaign — verified on-chain", async () => {
    const id = Number(await fund.campaignCount()) - 1;
    await clickTx(page, page.getByTestId(`toggle-${id}`));
    assert((await fund.getCampaign(id)).active === false, "not paused");
    await goto(page, `/campaigns/${id}`);
    await page.getByText("not accepting donations").waitFor();
    assert(await page.getByTestId("donate-submit").isDisabled(), "donate should be disabled");
    await page.getByTestId("toggle-campaign").click();
    await page.getByText("not accepting donations").waitFor({ state: "detached", timeout: 20000 });
    assert((await fund.getCampaign(id)).active === true, "not resumed");
  });

  await step("Allocate form validation (bad address, over-allocation)", async () => {
    await goto(page, "/campaigns/0");
    await page.getByTestId("alloc-address").fill("0x123");
    await page.getByTestId("alloc-amount").fill("9999");
    await page.getByTestId("alloc-submit").click();
    await page.getByText("Enter a valid 0x wallet address.").waitFor();
    await page.getByText("More than this campaign's unallocated funds.").waitFor();
  });

  await step("Admin allocates 0.3 ETH from campaign to beneficiary — verified on-chain", async () => {
    await page.getByTestId("alloc-address").fill(BEN8);
    await page.getByTestId("alloc-amount").fill("0.3");
    await clickTx(page, page.getByTestId("alloc-submit"));
    assert((await fund.campaignAllocations(0, BEN8)) === eth("0.3"), "allocation not stored");
  });

  await step("Contract revert surfaces readable error (verify an already-verified victim)", async () => {
    await goto(page, "/admin");
    await page.getByTestId("v-addr").fill(VICTIM7);
    await page.getByTestId("v-amt").fill("0.01");
    await page.getByTestId("v-submit").click();
    await page.getByTestId("verify-msg").waitFor({ timeout: 15000 });
    const m = await page.getByTestId("verify-msg").innerText();
    assert(m.includes("Victim already verified"), m);
  });

  await step("Admin verifies a new victim from the general pool — verified on-chain", async () => {
    await page.getByTestId("v-addr").fill(VICTIM9);
    await page.getByTestId("v-amt").fill("0.1");
    await page.getByTestId("v-submit").click();
    await page.getByTestId("verify-msg").filter({ hasText: "Victim verified" }).waitFor({ timeout: 20000 });
    assert(await fund.verifiedVictims(VICTIM9), "not verified");
    assert((await fund.allocations(VICTIM9)) === eth("0.1"), "allocation");
  });

  await step("Admin console reacts when account switches to non-admin", async () => {
    await page.evaluate((a) => window.__wallet.setAccount(a), OUTSIDER10);
    await page.getByTestId("admin-denied").waitFor();
  });

  await step("Unauthorized admin call is rejected by the contract", async () => {
    const outsider = await node.getSigner(10);
    let reverted = false;
    try { await fund.connect(outsider).createCampaign.staticCall("x", "", "", "", 1, Math.floor(Date.now() / 1000) + 9999); }
    catch (e) { reverted = /Only admin/.test(e.reason || e.message); }
    assert(reverted, "outsider createCampaign should revert");
  });

  /* ---------------- beneficiary flows ---------------- */
  await step("Beneficiary claims campaign funds from My wallet — verified on-chain", async () => {
    await page.evaluate((a) => window.__wallet.setAccount(a), BEN8);
    await goto(page, "/account");
    const before = await node.getBalance(BEN8);
    await clickTx(page, page.getByTestId("claim-campaign-0"));
    assert(await fund.campaignClaimed(0, BEN8), "not marked claimed");
    const [ev] = await fund.queryFilter(fund.filters.CampaignFundsClaimed(0, BEN8), 0);
    const rc = await node.getTransactionReceipt(ev.transactionHash);
    const after = await node.getBalance(BEN8, rc.blockNumber);
    const beforeExact = await node.getBalance(BEN8, rc.blockNumber - 1);
    assert(ev.args.amount === eth("0.3"), `event amount ${ev.args.amount}`);
    assert(after === beforeExact + eth("0.3") - rc.fee,
      `balance delta ${ethers.formatEther(after - beforeExact)} (fee ${ethers.formatEther(rc.fee)}; pre-click ${ethers.formatEther(before)})`);
    await page.getByTestId("claims-panel").getByText("Claimed").waitFor();
  });

  await step("Beneficiary claim banner on campaign page (seeded beneficiary #6)", async () => {
    await page.evaluate((a) => window.__wallet.setAccount(a), BEN6);
    await goto(page, "/campaigns/2");
    await page.getByTestId("claim-banner").waitFor();
    await page.getByTestId("claim-btn").click();
    await page.getByTestId("claim-banner").waitFor({ state: "detached", timeout: 20000 });
    assert(await fund.campaignClaimed(2, BEN6), "not claimed");
  });

  await step("Victim claims general-pool funds — verified on-chain", async () => {
    await page.evaluate((a) => window.__wallet.setAccount(a), VICTIM7);
    await goto(page, "/account");
    await clickTx(page, page.getByTestId("claim-pool"));
    assert(await fund.hasClaimed(VICTIM7), "hasClaimed false");
  });

  /* ---------------- ledger ---------------- */
  await step("Ledger reconciles balance to the wei", async () => {
    await goto(page, "/ledger");
    await page.getByTestId("reconciliation").getByText("Balanced to the wei").waitFor({ timeout: 8000 });
  });

  await step("Ledger filter, search and pagination", async () => {
    await page.getByTestId("kind-claim").click();
    const rows = await page.locator("[data-testid=ledger-table] tbody tr").count();
    const filter = fund.filters.FundsClaimed();
    const filter2 = fund.filters.CampaignFundsClaimed();
    const onchain = (await fund.queryFilter(filter, 0)).length + (await fund.queryFilter(filter2, 0)).length;
    assert(rows === onchain, `payout rows ${rows} vs on-chain ${onchain}`);
    await page.getByTestId("kind-all").click();
    await page.getByTestId("ledger-search").fill(BEN8.toLowerCase());
    const r2 = await page.locator("[data-testid=ledger-table] tbody tr").count();
    assert(r2 === 2, `expected allocation + claim rows for BEN8, got ${r2}`);
    await page.getByTestId("ledger-search").fill("");
    await page.getByTestId("next-page").click();
    await page.getByText("page 2 of").waitFor();
  });

  await step("Ledger CSV export downloads real rows", async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-csv").click()]);
    const file = await dl.path();
    const lines = fs.readFileSync(file, "utf8").trim().split("\n");
    const logs = await node.getLogs({ address: deployment.address, fromBlock: 0 });
    assert(lines.length - 1 === logs.length, `csv rows ${lines.length - 1} vs logs ${logs.length}`);
  });

  await step("Disconnect returns to Connect button", async () => {
    await page.getByTestId("wallet-chip").click();
    await page.getByTestId("disconnect").click();
    await page.getByTestId("connect-wallet").waitFor();
  });

  /* ---------------- no wallet installed ---------------- */
  await step("No MetaMask: site browsable, connect shows install message", async () => {
    const { ctx, page: p } = await newPage(browser, { wallet: false });
    await goto(p, "/campaigns/0");
    await p.getByTestId("campaign-title").waitFor();
    await p.getByTestId("connect-wallet").click();
    const msg = await waitToast(p, "error");
    assert(/Install MetaMask/i.test(msg), msg);
    await ctx.close();
  });

  /* ---------------- mobile ---------------- */
  await step("Mobile (390px): no horizontal overflow on any page", async () => {
    const { ctx, page: m } = await newPage(browser, { viewport: { width: 390, height: 844 } });
    for (const r of ["/", "/campaigns", "/campaigns/0", "/dashboard", "/donate", "/ledger", "/account", "/admin"]) {
      await goto(m, r);
      await m.waitForTimeout(600);
      const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(over <= 1, `${r} overflows by ${over}px`);
    }
    // and with a connected wallet (admin console, account with activity)
    await goto(m, "/");
    await connectAs(m, ADMIN);
    for (const r of ["/admin", "/campaigns/0"]) {
      await goto(m, r);
      await m.waitForTimeout(800);
      const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(over <= 1, `${r} (connected) overflows by ${over}px`);
    }
    await m.evaluate((a) => window.__wallet.setAccount(a), DONOR);
    await goto(m, "/account");
    await m.getByTestId("claims-panel").waitFor();
    await m.waitForTimeout(800);
    const overAcct = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overAcct <= 1, `/account (connected) overflows by ${overAcct}px`);
    await m.screenshot({ path: path.join(SHOTS, "mobile-account.png"), fullPage: true });
    await goto(m, "/");
    await m.waitForTimeout(1200);
    await m.screenshot({ path: path.join(SHOTS, "mobile-landing.png"), fullPage: true });
    await goto(m, "/campaigns");
    await m.screenshot({ path: path.join(SHOTS, "mobile-campaigns.png"), fullPage: true });
    await ctx.close();
  });

  await step("Mobile menu opens and navigates", async () => {
    const { ctx, page: m } = await newPage(browser, { viewport: { width: 390, height: 844 } });
    await goto(m, "/");
    assert(!(await m.locator(".nav").isVisible()), "nav should be collapsed");
    await m.getByRole("button", { name: "Toggle menu" }).click();
    await m.locator(".nav").getByRole("link", { name: "Ledger" }).click();
    await m.getByRole("heading", { name: "Public ledger" }).waitFor();
    assert(!(await m.locator(".nav").isVisible()), "menu should close after navigation");
    await ctx.close();
  });

  await step("Desktop screenshots of remaining pages", async () => {
    for (const [r, n] of [["/campaigns", "campaigns"], ["/campaigns/0", "campaign-detail"], ["/ledger", "ledger"], ["/donate", "donate"]]) {
      await goto(page, r);
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(SHOTS, `desktop-${n}.png`), fullPage: true });
    }
    await connectAs(page, ADMIN);
    await goto(page, "/admin");
    await page.getByRole("heading", { name: "Admin console" }).waitFor();
    await page.screenshot({ path: path.join(SHOTS, "desktop-admin.png"), fullPage: true });
  });

  await browser.close();
  if (!process.env.KEEP_STATE) await node.send("evm_revert", [snapshot]);

  const pass = results.filter((r) => r.status === "PASS").length;
  console.log(`\n${pass}/${results.length} passed`);
  const relevant = consoleErrors.filter((e) => !/fonts\.g(oogleapis|static)/.test(e));
  console.log(`Console errors: ${relevant.length}`);
  relevant.slice(0, 20).forEach((e) => console.log("  " + e));
  fs.writeFileSync(path.join(SHOTS, "results.json"), JSON.stringify({ results, consoleErrors: relevant }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
