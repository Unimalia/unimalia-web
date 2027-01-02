"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { normalizeScanResult } from "@/lib/normalizeScanResult";

type Props = {
  onScan: (code: string) => Promise<void> | void;
  disabled?: boolean;
};

function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      aria-label="loading"
    />
  );
}

export default function UsbScannerMode({ onScan, disabled = false }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [buffer, setBuffer] = useState("");
  const [isProcessingLocal, setIsProcessingLocal] = useState(false);

  const placeholder = useMemo(
    () => "Collega il lettore USB e scansiona: il codice verrà scritto qui e invierà ENTER.",
    []
  );

  const restoreFocusAfterScan = useRef(false);
  const busy = disabled || isProcessingLocal;

  // A keyboard-wedge reader types into the focused input. Focus it initially,
  // but never take keyboard focus away from the adjacent manual field or buttons.
  useEffect(() => {
    if (!inputRef.current?.disabled) inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (busy || !restoreFocusAfterScan.current) return;
    restoreFocusAfterScan.current = false;
    const input = inputRef.current;
    if (input && (document.activeElement === document.body || document.activeElement === input)) {
      input.focus();
    }
  }, [busy]);

  async function handleEnter() {
    if (disabled || isProcessingLocal) return;

    const code = normalizeScanResult(buffer);
    if (!code) return;

    try {
      restoreFocusAfterScan.current = true;
      setIsProcessingLocal(true);
      await onScan(code);
    } finally {
      setIsProcessingLocal(false);
      setBuffer("");
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border p-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="text-sm font-medium">🔫 Lettore esterno (USB)</div>
          {busy ? (
            <div className="text-xs opacity-70 flex items-center gap-2">
              <Spinner />
              <span>elaborazione…</span>
            </div>
          ) : null}
        </div>

        <input
          ref={inputRef}
          className="w-full rounded-xl border px-3 py-2 outline-none"
          placeholder={placeholder}
          value={buffer}
          onChange={(e) => setBuffer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleEnter();
            }
          }}
          inputMode="none"
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
        />

        <div className="text-xs opacity-70 mt-2">
          Stato: {busy ? "elaborazione..." : "in attesa di scansione. Seleziona questo campo prima di usare il lettore."}
        </div>
      </div>
    </div>
  );
}