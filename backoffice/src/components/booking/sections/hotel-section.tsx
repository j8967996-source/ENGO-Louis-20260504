"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
  const [syncing, setSyncing] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "detail">("list");
  const [configured, setConfigured] = useState<boolean | null>(null);

  const fetchReservations = useCallback(async () => {
    const { data } = await supabase
      .from("hotel_reservations")
      .select("*")
      .eq("booking_id", bookingId)
      .order("created_at");
    setReservations((data as Reservation[]) || []);
  }, [bookingId]);

  useEffect(() => { fetchReservations(); }, [fetchReservations]);

  // Check if Cloudbeds is configured
  useEffect(() => {
    fetch("/api/cloudbeds?action=getConfig")
      .then((r) => r.json())
      .then((d) => setConfigured(d.configured))
      .catch(() => setConfigured(false));
  }, []);

  useEffect(() => {
    if (reservations.some((r) => r.reservation_data)) setViewMode("detail");
  }, [reservations.length]);

  async function addReservation() {
    if (!newResId.trim()) return;
    setAdding(true);
    const { error } = await supabase.from("hotel_reservations").insert({
      booking_id: bookingId,
      cloudbed_reservation_id: newResId.trim(),
    });
    if (error) toast.error(error.message);
    else { toast.success("Reservation added"); setNewResId(""); fetchReservations(); }
    setAdding(false);
  }

  async function removeReservation(id: string) {
    if (!confirm("Remove this reservation?")) return;
    await supabase.from("hotel_reservations").delete().eq("id", id);
    fetchReservations();
  }

  async function syncOne(reservation: Reservation) {
    setSyncing(true);
    try {
      const res = await fetch("/api/cloudbeds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "syncReservation",
          reservationId: reservation.cloudbed_reservation_id,
          hotelReservationId: reservation.id,
        }),
      });
      const data = await res.json();
      if (data.error) {
        toast.error(data.error);
      } else {
        toast.success("Synced successfully");
        fetchReservations();
      }
    } catch (err: any) {
      toast.error(err.message || "Sync failed");
    }
    setSyncing(false);
  }

  async function syncAll() {
    setSyncing(true);
    try {
      const res = await fetch("/api/cloudbeds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncAll", bookingId }),
      });
      const data = await res.json();
      if (data.error) {
        toast.error(data.error);
      } else {
        const failed = (data.results || []).filter((r: any) => !r.success);
        if (failed.length > 0) {
          toast.error(`${failed.length} reservation(s) failed to sync`);
        } else {
          toast.success("All reservations synced");
        }
        fetchReservations();
      }
    } catch (err: any) {
      toast.error(err.message || "Sync failed");
    }
    setSyncing(false);
  }

  function getStatusColor(status: string) {
    switch (status?.toLowerCase()) {
      case "confirmed": return "bg-green-100 text-green-700";
      case "checked_in": case "in_house": return "bg-blue-100 text-blue-700";
      case "checked_out": return "bg-gray-100 text-gray-600";
      case "canceled": case "cancelled": return "bg-red-100 text-red-700";
      case "no_show": return "bg-amber-100 text-amber-700";
      default: return "bg-gray-100 text-gray-600";
    }
  }

  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
      <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-3">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-[#111827]">Hotel Reservations</h3>
          {configured === false && (
            <span className="text-[10px] text-amber-600">Cloudbeds not configured</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {configured && reservations.length > 0 && (
            <button
              onClick={syncAll}
              disabled={syncing}
              className="rounded-md border border-[#74a2b4] px-3 py-1.5 text-xs font-medium text-[#74a2b4] hover:bg-[#74a2b4]/10 disabled:opacity-50"
            >
              {syncing ? "Syncing..." : "Sync All"}
            </button>
          )}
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
              onClick={() => setViewMode("detail")}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === "detail" ? "bg-[#74a2b4] text-white" : "text-[#6b7280] hover:text-[#111827]"
              }`}
            >
              Detail
            </button>
          </div>
        </div>
      </div>

      {viewMode === "list" ? (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cloudbeds Reservation ID</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last Synced</TableHead>
                <TableHead className="w-[140px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {reservations.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">No reservations</TableCell></TableRow>
              ) : reservations.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-sm">{r.cloudbed_reservation_id}</TableCell>
                  <TableCell>
                    {r.reservation_data?.status ? (
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${getStatusColor(r.reservation_data.status)}`}>
                        {r.reservation_data.status}
                      </span>
                    ) : (
                      <span className="text-xs text-[#9ca3af]">Not synced</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-[#6b7280]">
                    {r.last_synced_at ? new Date(r.last_synced_at).toLocaleString() : "-"}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      {configured && (
                        <button onClick={() => syncOne(r)} disabled={syncing} className="text-xs text-[#74a2b4] hover:underline disabled:opacity-50">
                          Sync
                        </button>
                      )}
                      <button onClick={() => removeReservation(r.id)} className="text-xs text-red-500 hover:underline">Remove</button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center gap-2 border-t border-[#e5e7eb] px-5 py-3">
            <Input
              placeholder="Enter Cloudbeds Reservation ID"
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
        <div className="p-4">
          {reservations.length === 0 ? (
            <div className="text-center text-sm text-muted-foreground py-4">No reservations</div>
          ) : (
            <div className="space-y-3">
              {reservations.map((r) => {
                const d = r.reservation_data || {};
                return (
                  <div key={r.id} className="rounded-lg border border-[#e5e7eb] p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-medium">{r.cloudbed_reservation_id}</span>
                        {d.status && (
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${getStatusColor(d.status)}`}>
                            {d.status}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {configured && (
                          <button onClick={() => syncOne(r)} disabled={syncing} className="text-xs text-[#74a2b4] hover:underline disabled:opacity-50">
                            Sync
                          </button>
                        )}
                        <span className="text-[10px] text-[#9ca3af]">
                          {r.last_synced_at ? `Synced: ${new Date(r.last_synced_at).toLocaleString()}` : "Not synced"}
                        </span>
                      </div>
                    </div>
                    {d.guestName || d.startDate ? (
                      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-[#6b7280]">
                        {d.guestName && (
                          <div><span className="font-medium text-[#111827]">Guest:</span> {d.guestName}</div>
                        )}
                        {d.roomTypeName && (
                          <div><span className="font-medium text-[#111827]">Room Type:</span> {d.roomTypeName}</div>
                        )}
                        {d.roomName && (
                          <div><span className="font-medium text-[#111827]">Room:</span> {d.roomName}</div>
                        )}
                        {d.startDate && d.endDate && (
                          <div><span className="font-medium text-[#111827]">Stay:</span> {d.startDate} ~ {d.endDate}</div>
                        )}
                        {d.adults != null && (
                          <div><span className="font-medium text-[#111827]">Guests:</span> {d.adults} adult{d.adults > 1 ? "s" : ""}{d.children ? `, ${d.children} child` : ""}</div>
                        )}
                        {d.total != null && (
                          <div><span className="font-medium text-[#111827]">Total:</span> {d.currency || ""} {Number(d.total).toLocaleString()}</div>
                        )}
                        {d.balance != null && (
                          <div>
                            <span className="font-medium text-[#111827]">Balance:</span>{" "}
                            <span className={Number(d.balance) > 0 ? "text-amber-600 font-medium" : "text-green-600"}>
                              {d.currency || ""} {Number(d.balance).toLocaleString()}
                            </span>
                          </div>
                        )}
                        {d.sourceName && (
                          <div><span className="font-medium text-[#111827]">Source:</span> {d.sourceName}</div>
                        )}
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        No data synced yet.{configured ? " Click Sync to fetch from Cloudbeds." : " Configure Cloudbeds API first."}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
