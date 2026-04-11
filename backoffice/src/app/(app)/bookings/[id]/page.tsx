"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trash2, ChevronDown, ClipboardList, Receipt, FileText, CalendarCheck } from "lucide-react";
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

  useEffect(() => {
    if (!isNew) fetchBooking();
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
    }
    setLoading(false);
  }

  async function handleStatusChange(newStatus: string) {
    if (!booking) return;
    const { error } = await supabase.from("bookings").update({ status: newStatus }).eq("id", id);
    if (error) toast.error(error.message);
    else setBooking({ ...booking, status: newStatus });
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
    <div className="space-y-5">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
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
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1 rounded-full focus:outline-none">
                    <Badge variant="secondary" className={badgeClass}>
                      {displayStatus}
                      <ChevronDown className="ml-1 h-3 w-3 opacity-60" />
                    </Badge>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-44">
                  {st === "draft" && (
                    <DropdownMenuItem onClick={() => handleStatusChange("open")} className="text-[#74a2b4]">
                      ✓ 確認接單 (open)
                    </DropdownMenuItem>
                  )}
                  {(st === "draft" || st === "open" || st === "quoted") && (
                    <DropdownMenuItem onClick={() => handleStatusChange("completed")} className={st === "completed" ? "font-semibold" : ""}>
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
        </div>
        {!isNew && booking && (
          <div className="flex items-center gap-2">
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
          </TabsList>
          <TabsContent value="orders">
            <OrdersTab booking={booking} onRefresh={fetchBooking} />
          </TabsContent>
          <TabsContent value="folio">
            <FolioTab booking={booking} onRefresh={fetchBooking} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
