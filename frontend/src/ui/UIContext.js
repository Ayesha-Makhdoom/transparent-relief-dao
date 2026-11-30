import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [receiptHash, setReceiptHash] = useState(null);
  const seq = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const scheduleDismiss = useCallback((id, ms) => {
    setTimeout(() => dismiss(id), ms);
  }, [dismiss]);

  const pushToast = useCallback((toast) => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-4), { id, ...toast }]);
    if (toast.status === "success" || toast.status === "info") scheduleDismiss(id, 7000);
    return id;
  }, [scheduleDismiss]);

  const updateToast = useCallback((id, patch) => {
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    if (patch.status === "success" || patch.status === "info") scheduleDismiss(id, 8000);
  }, [scheduleDismiss]);

  const value = useMemo(() => ({
    toasts, pushToast, updateToast, dismiss,
    receiptHash, openReceipt: setReceiptHash, closeReceipt: () => setReceiptHash(null),
  }), [toasts, pushToast, updateToast, dismiss, receiptHash]);

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export const useUI = () => useContext(UIContext);
