import { ethers } from "ethers";
import { validateAmount } from "../components/DonateForm";
import { parseError } from "./errors";
import { formatEth, pct } from "./format";

describe("validateAmount", () => {
  it("rejects empty, non-numeric, zero and over-precise input", () => {
    expect(validateAmount("", null).error).toMatch(/Enter an amount/);
    expect(validateAmount("abc", null).error).toMatch(/numbers only/);
    expect(validateAmount("0", null).error).toMatch(/greater than zero/);
    expect(validateAmount("0.0000000000000000001", null).error).toMatch(/decimal places/);
  });
  it("blocks amounts above the wallet balance", () => {
    expect(validateAmount("2", ethers.parseEther("1")).error).toMatch(/Insufficient balance/);
  });
  it("returns wei for valid amounts", () => {
    expect(validateAmount("0.25", ethers.parseEther("1")).wei).toBe(ethers.parseEther("0.25"));
  });
});

describe("parseError", () => {
  it("maps wallet rejection and insufficient funds", () => {
    expect(parseError({ code: "ACTION_REJECTED" })).toMatch(/rejected/);
    expect(parseError({ code: 4001 })).toMatch(/rejected/);
    expect(parseError({ code: "INSUFFICIENT_FUNDS" })).toMatch(/enough ETH/);
  });
  it("extracts revert reasons", () => {
    expect(parseError({ reason: "Only admin can perform this action" })).toBe("Only admin can perform this action");
    expect(parseError({ info: { error: { message: "VM Exception: reverted with reason string 'Campaign has ended'" } } })).toBe("Campaign has ended");
  });
});

describe("format", () => {
  it("formats ETH and percentages", () => {
    expect(formatEth(ethers.parseEther("1234.5"))).toBe("1,234.5");
    expect(pct(ethers.parseEther("1"), ethers.parseEther("4"))).toBe(25);
  });
});
