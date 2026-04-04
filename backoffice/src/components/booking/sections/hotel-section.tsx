"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

interface Reservation {
  id: string;
  cloudbed_reservation_id: string;
  reservation_data: any;
  last_synced_at: string | null;
}

export function HotelSection({ bookingId }: { bookingId: string }) {
  const supabase = createClient();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [newResId, setNewResId] = useState("");
  const [adding, setAdding] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");

  const fetch = useCallback(async () => {
    const { data } = await supabase
      .from("hotel_reservations")
      .select("*")
      .eq("booking_id", bookingId)
      .order("created_at");
    setReservations((data as Reservation[]) || []);
  }, [bookingId]);

  useEffect(() => { fetch(); }, [fetch]);

  // Auto-switch to calendar if has reservations
  useEffect(() => {
    if (reservations.length > 0) setViewMode("calendar");
  }, [reservations.length]);

  async function addReservation() {
    if (!newResId.trim()) return;
    setAdding(true);
    const { error } = await supabase.from("hotel_reservations").insert({
      booking_id: bookingId,
      cloudbed_reservation_id: newResId.trim(),
    });
    if (error) toast.error(error.message);
    else { toast.success("Reservation added"); setNewResId(""); fetch(); }
    setAdding(false);
  }

  async function removeReservation(id: string) {
    if (!confirm("Remove this reservation?")) return;
    await supabase.from("hotel_reservations").delete().eq("id", id);
    fetch();
  }

  // Parse calendar data from reservation_data if available
  function renderCalendarView() {
    const hasData = reservations.some((r) => r.reservation_data);
    if (!hasData) {
      return (
        <div className="p-4 text-center text-sm text-muted-foreground">
          No reservation data synced yet. Add Cloudbed Reservation IDs and sync to see calendar view.
        </div>
      );
    }

    return (
      <div className="p-4">
        <div className="space-y-2">
          {reservations.map((r) => {
            const data = r.reservation_data || {};
            return (
              <div key={r.id} className="flex items-center justify-between rounded-lg border border-[#e5e7eb] p-3">
                <div>
                  <span className="text-sm font-medium">{r.cloudbed_reservation_id}</span>
                  {data.roomName && (
                    <span className="ml-2 text-xs text-[#6b7280]">Room: {data.roomName}</span>
                  )}
                  {data.startDate && data.endDate && (
                    <span className="ml-2 text-xs text-[#6b7280]">{data.startDate} ~ {data.endDate}</span>
                  )}
                </div>
                <span className="text-xs text-[#9ca3af]">
                  {r.last_synced_at ? `Synced: ${new Date(r.last_synced_at).toLocaleString()}` : "Not synced"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
      <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-3">
        <h3 className="text-sm font-semibold text-[#111827]">Hotel Reservations</h3>
        <div className="flex gap-1 rounded-md border border-[#e5e7eb] p-0.5">
          <button
            onClick={() => setViewMode("list")}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              viewMode === "list" ? "bg-[#74a2b4] text-white" : "text-[#6b7280] hover:text-[#111827]"
            }`}
          >
            IDs
          </button>
          <button
            onClick={() => setViewMode("calendar")}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              viewMode === "calendar" ? "bg-[#74a2b4] text-white" : "text-[#6b7280] hover:text-[#111827]"
            }`}
          >
            Calendar
          </button>
        </div>
      </div>

      {viewMode === "list" ? (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cloudbed Reservation ID</TableHead>
                <TableHead>Last Synced</TableHead>
                <TableHead className="w-[80px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {reservations.length === 0 ? (
                <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">No reservations</TableCell></TableRow>
              ) : reservations.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-sm">{r.cloudbed_reservation_id}</TableCell>
                  <TableCell className="text-xs text-[#6b7280]">
                    {r.last_synced_at ? new Date(r.last_synced_at).toLocaleString() : "Not synced"}
                  </TableCell>
                  <TableCell>
                    <button onClick={() => removeReservation(r.id)} className="text-xs text-red-500 hover:underline">Remove</button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center gap-2 border-t border-[#e5e7eb] px-5 py-3">
            <Input
              placeholder="Enter Cloudbed Reservation ID"
              value={newResId}
              onChange={(e) => setNewResId(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addReservation()}
              className="max-w-xs"
            />
            <button onClick={addReservation} disabled={adding} className="rounded-md bg-[#74a2b4] px-3 py-2 text-xs font-medium text-white hover:bg-[#628d9e] disabled:opacity-50">
              Add
            </button>
          </div>
        </>
      ) : (
        renderCalendarView()
      )}
    </div>
  );
}
