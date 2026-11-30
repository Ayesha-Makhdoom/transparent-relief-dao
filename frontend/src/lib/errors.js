// Turns wallet / RPC / contract errors into a sentence a person can act on.
export function parseError(err) {
  if (!err) return "Unknown error";
  if (typeof err === "string") return err;

  const code = err.code ?? err?.info?.error?.code ?? err?.error?.code;
  if (code === "ACTION_REJECTED" || code === 4001) {
    return "You rejected the request in your wallet.";
  }
  if (code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(err.message || "")) {
    return "Your wallet doesn't have enough ETH to cover this amount plus gas.";
  }
  if (code === -32002) {
    return "A wallet request is already pending. Open MetaMask to continue.";
  }
  if (err.reason) return err.reason;

  const nested =
    err?.info?.error?.data?.message ||
    err?.info?.error?.message ||
    err?.error?.data?.message ||
    err?.error?.message ||
    err?.data?.message;
  if (nested) {
    const m = nested.match(/reverted with reason string '([^']+)'/);
    if (m) return m[1];
    return nested;
  }
  if (err.code === "NETWORK_ERROR" || err.code === "SERVER_ERROR") {
    return "Could not reach the blockchain node. Is it running?";
  }
  if (err.shortMessage) return err.shortMessage;
  return err.message || String(err);
}
