"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trash2, ChevronDown, ClipboardList, Receipt, FileText, CalendarCheck, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { BookingHeader } from "@/components/booking/booking-header";
import { OrdersTab } from "@/components/booking/orders-tab";
import { FolioTab } from "@/components/booking/folio-tab";
import { CostTab } from "@/components/booking/cost-tab";

export interface BookingData {
  id: string;
  booking_number: string;
  start_date: string;
  end_date: string;
  representative_name: string;
  representative_contact: string | null;
  special_notes: string | null;
  group_id: string | null;
  tour_type_id: string;
  status: string;
  created_by: string | null;
  is_custom: boolean;
  line_user_id: string | null;
  tour_types: { id: string; code: string; name: string } | null;
  groups: { id: string; group_number: string } | null;
  booking_guides: {
    id: string;
    guide_id: string;
    role: string;
    guides: { id: string; name: string; calendar_color: string };
  }[];
}

export default function BookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const isNew = id === "new";
  const supabase = createClient();

  const [booking, setBooking] = useState<BookingData | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sendingQuote, setSendingQuote] = useState(false);

  // Cost summary
  const [costPHP, setCostPHP] = useState(0);
  const [revenueTWD, setRevenueTWD] = useState(0);
  const [exchangeRate, setExchangeRate] = useState<number>(1.94);
  const [reimbursementCompleted, setReimbursementCompleted] = useState(false);

  useEffect(() => {
    if (!isNew) {
      fetchBooking();
      fetchCostSummary();
    }
  }, [id]);

  async function fetchBooking() {
    setLoading(true);
    const { data, error } = await supabase
      .from("bookings")
      .select(
        "*, tour_types(id, code, name), groups(id, group_number), booking_guides(id, guide_id, role, guides(id, name, calendar_color))"
      )
      .eq("id", id)
      .single();
    if (error) {
      toast.error("Booking not found");
    } else {
      setBooking(data as unknown as BookingData);
      if ((data as any).exchange_rate) setExchangeRate(Number((data as any).exchange_rate));
    }
    setLoading(false);
  }

  async function fetchCostSummary() {
    // Revenue (TWD) — sum of posted revenue folio lines (already net of discount)
    const { data: revLines } = await supabase
      .from("folio_lines")
      .select("amount")
      .eq("booking_id", id)
      .eq("type", "revenue")
      .eq("status", "posted");
    const rev = (revLines || []).reduce((s, l: any) => s + Number(l.amount), 0);
    setRevenueTWD(rev);

    // Cost (PHP) — split by bill.allocation_rule (booking | pax)
    const { data: allocs } = await supabase
      .from("bill_allocations")
      .select("bill_id, bills(amount, status, type, allocation_rule)")
      .eq("booking_id", id);

    const billIds = (allocs || []).map((a: any) => a.bill_id);
    const allocsByBill: Record<string, string[]> = {};
    if (billIds.length > 0) {
      const { data: allAllocs } = await supabase
        .from("bill_allocations")
        .select("bill_id, booking_id")
        .in("bill_id", billIds);
      (allAllocs || []).forEach((a: any) => {
        if (!allocsByBill[a.bill_id]) allocsByBill[a.bill_id] = [];
        allocsByBill[a.bill_id].push(a.booking_id);
      });
    }

    // Pax for all booking_ids referenced
    const allBookingIds = Array.from(new Set(Object.values(allocsByBill).flat()));
    const paxByBooking: Record<string, number> = {};
    if (allBookingIds.length > 0) {
      const { data: guests } = await supabase
        .from("guests")
        .select("booking_id")
        .eq("is_cancelled", false)
        .in("booking_id", allBookingIds);
      (guests || []).forEach((g: any) => { paxByBooking[g.booking_id] = (paxByBooking[g.booking_id] || 0) + 1; });
    }

    let totalCost = 0;
    let hasCompletedReimbursement = false;
    (allocs || []).forEach((a: any) => {
      const billAllocs = allocsByBill[a.bill_id] || [];
      const totalCount = billAllocs.length || 1;
      const totalPax = billAllocs.reduce((s, bid) => s + (paxByBooking[bid] || 0), 0);
      const myPax = paxByBooking[id] || 0;
      const rule = a.bills?.allocation_rule || "booking";
      const billAmt = Number(a.bills?.amount || 0);
      if (a.bills?.status === "completed") {
        if (rule === "pax" && totalPax > 0) {
          totalCost += billAmt * (myPax / totalPax);
        } else {
          totalCost += billAmt / totalCount;
        }
      }
      if (a.bills?.type === "Reimbursement" && a.bills?.status === "completed") {
        hasCompletedReimbursement = true;
      }
    });
    setCostPHP(Math.round(totalCost * 100) / 100);
    setReimbursementCompleted(hasCompletedReimbursement);
  }

  async function updateExchangeRate(rate: number) {
    setExchangeRate(rate);
    await supabase.from("bookings").update({ exchange_rate: rate }).eq("id", id);
  }

  async function handleStatusChange(newStatus: string) {
    if (!booking) return;

    if (newStatus === "completed" || newStatus === "cancelled") {
      const { data: folioLines } = await supabase
        .from("folio_lines")
        .select("type, amount, status")
        .eq("booking_id", id);

      if (folioLines) {
        const hasOnHold = folioLines.some(
          (l) => (l.type === "payment" || l.type === "refund") && l.status === "on_hold"
        );
        if (hasOnHold) {
          toast.error(`Cannot ${newStatus}: there are on-hold payments. Please confirm all payments first.`);
          return;
        }
        const totalRevenue = folioLines
          .filter((l) => l.type === "revenue" && l.status === "posted")
          .reduce((sum, l) => sum + Number(l.amount), 0);
        const totalSR = folioLines
          .filter((l) => (l.type === "payment" || l.type === "refund") && l.status === "posted")
          .reduce((sum, l) => sum + Number(l.amount), 0);
        if (totalRevenue <= 0) {
          toast.error("Cannot proceed: total revenue is zero or negative. Please check your revenue and discount entries.");
          return;
        }
        const balance = Math.round((totalRevenue - totalSR) * 100) / 100;
        if (balance !== 0) {
          toast.error(`Cannot ${newStatus}: balance is ${balance.toLocaleString()} (Revenue ${totalRevenue.toLocaleString()} − Remittance ${totalSR.toLocaleString()}). Please resolve before proceeding.`);
          return;
        }
      }
    }

    const { error } = await supabase.from("bookings").update({ status: newStatus }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    setBooking({ ...booking, status: newStatus });

    // Completed / Cancelled → create GL entry for revenue recognition (Situation A: individual)
    if (newStatus === "completed" || newStatus === "cancelled") {
      const { data: revTx } = await supabase
        .from("transaction_codes")
        .select("debit_account, debit_subaccount, credit_account, credit_subaccount")
        .eq("type", "revenue")
        .limit(1)
        .maybeSingle();

      // Posted payments/refunds for this booking
      const { data: payments } = await supabase
        .from("folio_lines")
        .select("id, amount, payment_date, created_at, type, transaction_codes(name)")
        .eq("booking_id", id)
        .in("type", ["payment", "refund"])
        .eq("status", "posted");

      // folio_line_ids already used in a previous revenue GL for this booking
      const { data: prevEntries } = await supabase
        .from("gl_entries")
        .select("id")
        .like("description", `%${booking.booking_number}%Revenue%`);
      const usedIds = new Set<string>();
      if (prevEntries && prevEntries.length > 0) {
        const { data: prevLines } = await supabase
          .from("gl_entry_lines")
          .select("folio_line_id")
          .in("gl_id", (prevEntries as any[]).map((e) => e.id))
          .not("folio_line_id", "is", null);
        (prevLines || []).forEach((l: any) => { if (l.folio_line_id) usedIds.add(l.folio_line_id); });
      }

      const newPayments = (payments as any[] || []).filter((p) => !usedIds.has(p.id));
      // Use signed amounts so refunds (negative) net out properly
      const bookingDelta = Math.round(newPayments.reduce((s: number, p: any) => s + Number(p.amount), 0) * 100) / 100;

      if (bookingDelta <= 0) {
        toast.info(`${booking.booking_number} ${newStatus} (revenue already fully recognized)`);
        return;
      }

      const dates = newPayments.map((p: any) => p.payment_date || p.created_at.slice(0, 10));
      const latestDate = dates.sort().pop() || new Date().toISOString().slice(0, 10);
      const description = `${booking.booking_number} Revenue`;

      type GlLine = { gl_id?: string; branch: string; account: string; sub_account: string; debit_amount: number | null; credit_amount: number | null; transaction_desc: string; folio_line_id?: string };
      const glLines: GlLine[] = [];
      // For each posted payment/refund:
      //   payment (positive amount) → Dr 20500 amount  (clear advance liability)
      //   refund (negative amount)  → Cr 20500 |amount| (re-create advance liability)
      for (const p of newPayments) {
        const payDate = p.payment_date || p.created_at.slice(0, 10);
        const amt = Number(p.amount);
        const isRefund = amt < 0;
        glLines.push({
          branch: "ENGO",
          account: revTx?.debit_account || "20500",
          sub_account: revTx?.debit_subaccount || "000-000-000",
          debit_amount: isRefund ? null : amt,
          credit_amount: isRefund ? Math.abs(amt) : null,
          transaction_desc: `${booking.booking_number} ${payDate} ${p.transaction_codes?.name || ""}`.trim(),
          folio_line_id: p.id,
        });
      }
      // Cr 40120 — single line for this booking (net revenue)
      glLines.push({
        branch: "ENGO",
        account: revTx?.credit_account || "40120",
        sub_account: revTx?.credit_subaccount || "000-000-000",
        debit_amount: null,
        credit_amount: bookingDelta,
        transaction_desc: description,
      });

      const { data: glData } = await supabase
        .from("gl_entries")
        .insert({ module: "GL", branch: "ENGO", date: latestDate, description, approval_type: "General", source: "individual", status: "pending" })
        .select("id")
        .single();

      if (glData) {
        const glLinesWithId = glLines.map((l) => ({ ...l, gl_id: glData.id }));
        await supabase.from("gl_entry_lines").insert(glLinesWithId);

        const erpRes = await fetch("/api/erp/gl", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: latestDate,
            description,
            lines: glLinesWithId.map((l) => ({
              account: l.account,
              sub_account: l.sub_account,
              debit_amount: l.debit_amount,
              credit_amount: l.credit_amount,
              transaction_desc: l.transaction_desc,
            })),
          }),
        });
        const erpData = await erpRes.json();
        if (!erpData.success) {
          toast.warning(`${newStatus} — ERP sync failed: ${erpData.error}`);
        } else {
          toast.success(`${booking.booking_number} ${newStatus}${erpData.batchNbr ? ` — GL ${erpData.batchNbr}` : ""}`);
        }
      }
    }
  }

  async function sendQuote() {
    if (!booking || sendingQuote) return;
    setSendingQuote(true);
    try {
      const res = await fetch("/api/quote/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: booking.id }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("報價已送出給客人！");
        setBooking({ ...booking, status: "quoted" });
      } else {
        toast.error(data.error || "送出失敗");
      }
    } catch {
      toast.error("送出失敗");
    } finally {
      setSendingQuote(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    const { error } = await supabase.from("bookings").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      setDeleting(false);
    } else {
      toast.success("Booking deleted");
      router.replace("/bookings");
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 md:gap-3">
          <a href="/bookings" className="text-sm text-[#6b7280] hover:text-[#111827]">
            &larr; Bookings
          </a>
          <span className="text-[#e5e7eb]">/</span>
          <h1 className="text-lg font-semibold text-[#111827]">
            {isNew ? "New Booking" : booking?.booking_number}
          </h1>
          {booking && (() => {
            const today = new Date().toISOString().slice(0, 10);
            const st = booking.status;
            const displayStatus =
              st === "draft" ? "draft" :
              st === "quoted" ? "quoted" :
              st === "completed" ? "completed" :
              st === "cancelled" ? "cancelled" :
              today >= booking.start_date ? "ongoing" : "open";
            const badgeClass =
              displayStatus === "draft"     ? "bg-gray-100 text-gray-600 hover:bg-gray-200 border-transparent" :
              displayStatus === "quoted"    ? "bg-purple-100 text-purple-700 hover:bg-purple-200 border-transparent" :
              displayStatus === "completed" ? "bg-green-100 text-green-700 hover:bg-green-200 border-transparent" :
              displayStatus === "cancelled" ? "bg-red-100 text-red-600 hover:bg-red-200 border-transparent" :
              displayStatus === "ongoing"   ? "bg-amber-100 text-amber-700 hover:bg-amber-200 border-transparent" :
              "bg-[#74a2b4] text-white hover:bg-[#628d9e] border-transparent";
            return (
              <DropdownMenu>
                <DropdownMenuTrigger className="flex items-center gap-1 rounded-full focus:outline-none">
                  <Badge variant="secondary" className={badgeClass}>
                    {displayStatus.charAt(0).toUpperCase() + displayStatus.slice(1)}
                    <ChevronDown className="ml-1 h-3 w-3 opacity-60" />
                  </Badge>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-44">
                  {st === "draft" && (
                    <DropdownMenuItem onClick={() => handleStatusChange("open")} className="text-[#74a2b4]">
                      ✓ 確認接單 (open)
                    </DropdownMenuItem>
                  )}
                  {st !== "completed" && st !== "cancelled" && (
                    <DropdownMenuItem onClick={() => handleStatusChange("completed")}>
                      ✓ completed
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => handleStatusChange("cancelled")} className={st === "cancelled" ? "font-semibold" : "text-red-500"}>
                    ✕ cancelled
                  </DropdownMenuItem>
                  {(st === "completed" || st === "cancelled") && (
                    <DropdownMenuItem onClick={() => handleStatusChange("open")} className="text-[#6b7280]">
                      ↩ revert to open
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            );
          })()}
          {!isNew && booking && (
            <Badge variant="secondary" className={
              reimbursementCompleted
                ? "bg-green-100 text-green-700 border-transparent"
                : "bg-red-100 text-red-600 border-transparent"
            }>
              {reimbursementCompleted ? "Reimbursement: Completed" : "Reimbursement: Not yet"}
            </Badge>
          )}
        </div>
        {!isNew && booking && (
          <div className="flex flex-wrap items-center gap-2">
            {booking.line_user_id && (booking.status === "draft" || booking.status === "open") && (
              <Button
                size="sm"
                disabled={sendingQuote}
                onClick={sendQuote}
                className="bg-purple-600 hover:bg-purple-700 text-white text-xs"
              >
                {sendingQuote ? "送出中..." : "確認報價"}
              </Button>
            )}
            <a
              href={`/api/pdf/${booking.id}?type=invoice`}
              target="_blank"
              className="flex items-center gap-1.5 rounded-md border border-[#e5e7eb] px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6] transition-colors"
            >
              <FileText className="h-3.5 w-3.5 text-[#74a2b4]" />
              Invoice
            </a>
            <a
              href={`/api/pdf/${booking.id}?type=confirmation`}
              target="_blank"
              className="flex items-center gap-1.5 rounded-md border border-[#e5e7eb] px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6] transition-colors"
            >
              <CalendarCheck className="h-3.5 w-3.5 text-[#74a2b4]" />
              Confirmation
            </a>
            <Button
              variant="ghost"
              size="sm"
              className="text-red-400 hover:text-red-600 hover:bg-red-50"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {booking?.booking_number}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Header (editable fields) */}
      <BookingHeader
        booking={booking}
        isNew={isNew}
        onSaved={(updated) => {
          if (isNew) {
            // Navigate to the new booking page so tabs render correctly
            router.replace(`/bookings/${updated.id}`);
          } else {
            setBooking(updated);
          }
        }}
      />

      {/* Cost Summary */}
      {!isNew && booking && (() => {
        const costTWD = exchangeRate > 0 ? Math.round((costPHP / exchangeRate) * 100) / 100 : 0;
        const grossProfit = Math.round((revenueTWD - costTWD) * 100) / 100;
        return (
          <div className="flex flex-wrap items-center gap-6 rounded-xl border border-[#e5e7eb] bg-white px-5 py-3 shadow-sm shadow-black/[0.03]">
            <div>
              <div className="text-[11px] font-medium uppercase text-[#9ca3af]">Revenue (TWD)</div>
              <div className="text-lg font-semibold text-[#111827] text-center">{revenueTWD.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase text-[#9ca3af]">Cost (PHP)</div>
              <div className="text-lg font-semibold text-[#111827] text-center">{costPHP.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase text-[#9ca3af]">Exchange Rate</div>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(Number(e.target.value))}
                onBlur={(e) => updateExchangeRate(Number(e.target.value) || 1.94)}
                className="w-24 rounded border border-[#e5e7eb] px-2 py-1 text-lg font-semibold text-[#111827] text-center"
              />
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase text-[#9ca3af]">Cost (TWD)</div>
              <div className="text-lg font-semibold text-[#111827] text-center">{costTWD.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase text-[#9ca3af]">Gross Profit (TWD)</div>
              <div className={`text-lg font-semibold text-center ${grossProfit >= 0 ? "text-green-600" : "text-red-600"}`}>
                {grossProfit.toLocaleString()}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Tabs — only show after booking is saved */}
      {!isNew && booking && (
        <Tabs defaultValue="orders" className="space-y-4">
          <TabsList>
            <TabsTrigger value="orders" className="flex items-center gap-1.5">
              <ClipboardList className="h-3.5 w-3.5" />Orders
            </TabsTrigger>
            <TabsTrigger value="folio" className="flex items-center gap-1.5">
              <Receipt className="h-3.5 w-3.5" />Folio
            </TabsTrigger>
            <TabsTrigger value="cost" className="flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5" />Cost
            </TabsTrigger>
          </TabsList>
          <TabsContent value="orders">
            <OrdersTab booking={booking} onRefresh={fetchBooking} />
          </TabsContent>
          <TabsContent value="folio">
            <FolioTab booking={booking} onRefresh={fetchBooking} />
          </TabsContent>
          <TabsContent value="cost">
            <CostTab booking={booking} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
