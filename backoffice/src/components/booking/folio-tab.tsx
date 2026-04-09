"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { BookingData } from "@/app/(app)/bookings/[id]/page";

interface FolioLine {
  id: string;
  type: string;
  amount: number;
  status: string;
  reference_number: string | null;
  description: string | null;
  created_by: string | null;
  posted_by: string | null;
  posted_at: string | null;
  created_at: string;
  transaction_codes: { code: string; name: string; type: string } | null;
  sales_remittances: { remittance_number: string } | null;
}

interface TransactionCode {
  id: string;
  code: string;
  name: string;
  type: string;
}

interface Remittance {
  id: string;
  remittance_number: string;
}

type ModalType = "payment" | "revenue" | "refund" | null;

export function FolioTab({ booking, onRefresh }: { booking: BookingData; onRefresh: () => void }) {
  const supabase = createClient();
  const [lines, setLines] = useState<FolioLine[]>([]);
  const [txCodes, setTxCodes] = useState<TransactionCode[]>([]);
  const [remittances, setRemittances] = useState<Remittance[]>([]);
  const [modalType, setModalType] = useState<ModalType>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [form, setForm] = useState({
    transaction_code_id: "",
    remittance_id: "",
    amount: "",
    reference_number: "",
    description: "",
    reason: "",
  });

  const fetchFolio = useCallback(async () => {
    const { data } = await supabase
      .from("folio_lines")
      .select("*, transaction_codes(code, name, type), sales_remittances(remittance_number)")
      .eq("booking_id", booking.id)
      .order("created_at", { ascending: false });
    setLines((data as unknown as FolioLine[]) || []);
  }, [booking.id]);

  useEffect(() => {
    fetchFolio();
    supabase.from("transaction_codes").select("id, code, name, type").eq("active", true).order("code")
      .then(({ data }) => setTxCodes(data || []));
    supabase.from("sales_remittances").select("id, remittance_number").eq("status", "open").order("remittance_number")
      .then(({ data }) => setRemittances(data || []));
  }, [fetchFolio]);

  function resetForm() {
    setForm({ transaction_code_id: "", remittance_id: "", amount: "", reference_number: "", description: "", reason: "" });
  }

  function openModal(type: ModalType) {
    resetForm();
    setModalType(type);
  }

  async function handlePost() {
    if (!form.amount || parseFloat(form.amount) <= 0) {
      toast.error("Amount must be greater than 0"); return;
    }
    if (!form.transaction_code_id) {
      toast.error("Please select a transaction code"); return;
    }
    setSaving(true);

    const amount = parseFloat(form.amount);
    let description = form.description;
    if (modalType === "refund" && form.reason) {
      description = `[REFUND Reason: ${form.reason}]${form.description ? ` ${form.description}` : ""}`;
    }
    if (modalType === "revenue" && form.reason) {
      description = `[REVENUE: ${form.reason}]${form.description ? ` ${form.description}` : ""}`;
    }

    const { error } = await supabase.from("folio_lines").insert({
      booking_id: booking.id,
      type: modalType === "refund" ? "refund" : modalType!,
      amount: modalType === "refund" ? -Math.abs(amount) : amount,
      status: "pending",
      transaction_code_id: form.transaction_code_id,
      remittance_id: form.remittance_id || null,
      reference_number: form.reference_number || null,
      description: description || null,
    });

    if (error) toast.error(error.message);
    else {
      toast.success(`${modalType === "payment" ? "Payment" : modalType === "revenue" ? "Revenue" : "Refund"} added (pending)`);
      setModalType(null);
      fetchFolio();
    }
    setSaving(false);
  }

  async function handleConfirmPost(line: FolioLine) {
    const { error } = await supabase
      .from("folio_lines")
      .update({ status: "posted", posted_at: new Date().toISOString() })
      .eq("id", line.id);
    if (error) toast.error(error.message);
    else { toast.success("Posted"); fetchFolio(); }
  }

  async function handleVoid(line: FolioLine) {
    if (!confirm("Void this entry?")) return;
    const { error } = await supabase
      .from("folio_lines")
      .update({ status: "void" })
      .eq("id", line.id);
    if (error) toast.error(error.message);
    else { toast.success("Voided"); fetchFolio(); }
  }

  // Separate revenue vs payment lines
  const revenueLines = lines.filter((l) => l.type === "revenue");
  const paymentLines = lines.filter((l) => l.type === "payment" || l.type === "refund");

  const totalRevenue = revenueLines
    .filter((l) => l.status === "posted")
    .reduce((sum, l) => sum + Number(l.amount), 0);
  const totalPayment = paymentLines
    .filter((l) => l.status === "posted")
    .reduce((sum, l) => sum + Number(l.amount), 0);
  const balance = totalRevenue - totalPayment;

  const paymentCodes = txCodes.filter((c) => c.type === "payment");
  const revenueCodes = txCodes.filter((c) => c.type === "revenue");

  function renderLine(line: FolioLine) {
    return (
      <div
        key={line.id}
        className={`flex items-start justify-between rounded-lg border p-3 ${
          line.status === "void"
            ? "border-red-200 bg-red-50/50 opacity-60"
            : line.status === "pending"
              ? "border-amber-200 bg-amber-50/50"
              : "border-[#e5e7eb] bg-white"
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">
              {line.transaction_codes?.code || "N/A"}
            </span>
            <Badge
              variant={line.status === "posted" ? "default" : line.status === "pending" ? "outline" : "destructive"}
              className="text-[10px]"
            >
              {line.status}
            </Badge>
            {line.type === "refund" && (
              <Badge variant="destructive" className="text-[10px]">Refund</Badge>
            )}
          </div>
          <div className="text-xs text-[#6b7280]">
            {line.transaction_codes?.name}
            {line.reference_number && <span className="ml-2">Ref: {line.reference_number}</span>}
          </div>
          {line.description && <div className="text-xs text-[#9ca3af]">{line.description}</div>}
          <div className="text-[10px] text-[#9ca3af]">
            {new Date(line.created_at).toLocaleString()}
            {line.sales_remittances && <span className="ml-2">SR: {line.sales_remittances.remittance_number}</span>}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={`text-sm font-semibold ${Number(line.amount) < 0 ? "text-red-600" : "text-[#111827]"}`}>
            {Number(line.amount) < 0 ? "-" : ""}{Math.abs(Number(line.amount)).toLocaleString()}
          </span>
          {line.status === "pending" && (
            <div className="flex gap-1">
              <button onClick={() => handleConfirmPost(line)} className="rounded bg-green-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-green-700">
                Post
              </button>
              <button onClick={() => handleVoid(line)} className="rounded bg-red-500 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-red-600">
                Void
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary bar */}
      <div className="flex items-center gap-6 rounded-xl border border-[#e5e7eb] bg-white px-5 py-3 shadow-sm shadow-black/[0.03]">
        <div>
          <div className="text-[11px] font-medium uppercase text-[#9ca3af]">Revenue (Posted)</div>
          <div className="text-lg font-semibold text-[#111827]">{totalRevenue.toLocaleString()}</div>
        </div>
        <div className="text-xl text-[#e5e7eb]">-</div>
        <div>
          <div className="text-[11px] font-medium uppercase text-[#9ca3af]">Payments (Posted)</div>
          <div className="text-lg font-semibold text-[#111827]">{totalPayment.toLocaleString()}</div>
        </div>
        <div className="text-xl text-[#e5e7eb]">=</div>
        <div>
          <div className="text-[11px] font-medium uppercase text-[#9ca3af]">Balance</div>
          <div className={`text-lg font-semibold ${balance > 0 ? "text-amber-600" : balance < 0 ? "text-red-600" : "text-green-600"}`}>
            {balance.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Two columns */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Left: Revenue */}
        <div className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] shadow-sm shadow-black/[0.03]">
          <div className="flex items-center justify-between border-b border-[#e5e7eb] px-4 py-3">
            <h3 className="text-sm font-semibold text-[#111827]">Revenue</h3>
            <button onClick={() => openModal("revenue")} className="rounded-md bg-[#74a2b4] px-3 py-1 text-xs font-medium text-white hover:bg-[#628d9e]">
              + Add Revenue
            </button>
          </div>
          <div className="space-y-2 p-4">
            {revenueLines.length === 0 ? (
              <p className="text-center text-xs text-[#9ca3af]">No revenue entries</p>
            ) : revenueLines.map(renderLine)}
          </div>
        </div>

        {/* Right: Payment */}
        <div className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] shadow-sm shadow-black/[0.03]">
          <div className="flex items-center justify-between border-b border-[#e5e7eb] px-4 py-3">
            <h3 className="text-sm font-semibold text-[#111827]">Payments</h3>
            <div className="flex gap-2">
              <button onClick={() => openModal("payment")} className="rounded-md bg-[#74a2b4] px-3 py-1 text-xs font-medium text-white hover:bg-[#628d9e]">
                + Payment
              </button>
              <button onClick={() => openModal("refund")} className="rounded-md border border-red-300 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50">
                + Refund
              </button>
            </div>
          </div>
          <div className="space-y-2 p-4">
            {paymentLines.length === 0 ? (
              <p className="text-center text-xs text-[#9ca3af]">No payment entries</p>
            ) : paymentLines.map(renderLine)}
          </div>
        </div>
      </div>

      {/* Add Modal */}
      <Dialog open={!!modalType} onOpenChange={(open) => { if (!open) setModalType(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {modalType === "payment" ? "Add Payment" : modalType === "revenue" ? "Add Revenue" : "Add Refund"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Sales Remittance</Label>
              <Select value={form.remittance_id} onValueChange={(v) => setForm((p) => ({ ...p, remittance_id: v ?? "" }))}>
                <SelectTrigger><SelectValue placeholder="Select open remittance..." /></SelectTrigger>
                <SelectContent>
                  {remittances.map((r) => (
                    <SelectItem key={r.id} value={r.id}>{r.remittance_number}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{modalType === "revenue" ? "Revenue Code *" : "Payment Method *"}</Label>
              <Select value={form.transaction_code_id} onValueChange={(v) => setForm((p) => ({ ...p, transaction_code_id: v ?? "" }))}>
                <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  {(modalType === "revenue" ? revenueCodes : paymentCodes).map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.code} - {c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Amount *</Label>
              <Input type="number" step="0.01" min="0.01" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} placeholder="0.00" />
            </div>
            {modalType === "refund" && (
              <div className="space-y-1.5">
                <Label>Reason for Refund *</Label>
                <Input value={form.reason} onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))} placeholder="e.g. Weather cancellation" />
              </div>
            )}
            {modalType === "revenue" && (
              <div className="space-y-1.5">
                <Label>Reason</Label>
                <Input value={form.reason} onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))} placeholder="Optional reconciliation note" />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Reference No.</Label>
              <Input value={form.reference_number} onChange={(e) => setForm((p) => ({ ...p, reference_number: e.target.value }))} placeholder="Check #, auth code, etc." />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <button onClick={() => setModalType(null)} className="rounded-md border border-[#e5e7eb] px-4 py-2 text-sm hover:bg-[#f3f4f6]">Cancel</button>
            <button onClick={handlePost} disabled={saving}
              className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${
                modalType === "refund" ? "bg-red-500 hover:bg-red-600" : "bg-[#74a2b4] hover:bg-[#628d9e]"
              }`}>
              {saving ? "Saving..." : modalType === "refund" ? "Add Refund" : "Add"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
