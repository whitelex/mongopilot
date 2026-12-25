"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Modal } from "./Modal";

export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmTarget,
  confirmLabel = "Delete",
  busy = false,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmTarget?: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => Promise<void> | void;
}) {
  const [typed, setTyped] = useState("");
  const required = Boolean(confirmTarget);
  const canConfirm = !required || typed.trim() === confirmTarget;

  return (
    <Modal
      open={open}
      onClose={() => {
        setTyped("");
        onClose();
      }}
      title={title}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex gap-3 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3.5 text-sm text-[var(--danger)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="m-0 leading-relaxed">{description}</p>
        </div>

        {confirmTarget && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
              Type <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[var(--ink-primary)]">{confirmTarget}</code> to confirm
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={confirmTarget}
              autoFocus
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-mono text-[var(--ink-primary)] outline-none focus:border-[var(--danger)]"
            />
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              setTyped("");
              onClose();
            }}
            className="rounded-lg border border-[var(--border-color)] px-3.5 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm || busy}
            onClick={async () => {
              await onConfirm();
              setTyped("");
            }}
            className="rounded-lg bg-[#cf4a22] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:bg-[#b53d18] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
