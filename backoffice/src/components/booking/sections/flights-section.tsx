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
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

interface Flight {
  id: string;
  flight_date: string;
  flight_time: string | null;
  departure_airport: string;
  arrival_airport: string;
  type: string;
  notes: string | null;
}

interface FlightsSectionProps {
  bookingId: string;
  startDate?: string;
  endDate?: string;
  groupStartDate?: string;
  groupEndDate?: string;
}

export function FlightsSection({ bookingId, startDate, endDate, groupStartDate, groupEndDate }: FlightsSectionProps) {
  const supabase = createClient();
  const [flights, setFlights] = useState<Flight[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Flight> | null>(null);
  const [saving, setSaving] = useState(false);

  const rangeStart = groupStartDate || startDate;
  const rangeEnd = groupEndDate || endDate;

  const fetch = useCallback(async () => {
    const { data } = await supabase.from("flights").select("*").eq("booking_id", bookingId).order("flight_date");
    setFlights((data as Flight[]) || []);
  }, [bookingId]);

  useEffect(() => { fetch(); }, [fetch]);

  function openNew() {
    setEditing({ type: "pickup" });
    setDialogOpen(true);
  }

  function isOutsideRange(flightDate: string): boolean {
    if (!rangeStart || !rangeEnd) return false;
    return flightDate < rangeStart || flightDate > rangeEnd;
  }

  async function handleSave() {
    if (!editing?.flight_date || !editing?.departure_airport || !editing?.arrival_airport) {
      toast.error("Please fill required fields"); return;
    }
    setSaving(true);
    const { id, ...payload } = editing as any;
    let error;
    if (id) {
      ({ error } = await supabase.from("flights").update(payload).eq("id", id));
    } else {
      ({ error } = await supabase.from("flights").insert({ ...payload, booking_id: bookingId }));
    }
    if (error) toast.error(error.message);
    else { toast.success("Saved"); setDialogOpen(false); fetch(); }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this flight?")) return;
    await supabase.from("flights").delete().eq("id", id);
    fetch();
  }

  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
      <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-3">
        <h3 className="text-sm font-semibold text-[#111827]">Flights</h3>
        <button onClick={openNew} className="rounded-md bg-[#74a2b4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#628d9e]">
          + Add Flight
        </button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Type</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Time</TableHead>
            <TableHead>From</TableHead>
            <TableHead>To</TableHead>
            <TableHead>Notes</TableHead>
            <TableHead className="w-[100px]" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {flights.length === 0 ? (
            <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No flights</TableCell></TableRow>
          ) : flights.map((f) => {
            const outside = isOutsideRange(f.flight_date);
            return (
              <TableRow key={f.id} className={outside ? "bg-amber-50" : ""}>
                <TableCell>
                  <Badge variant={f.type === "pickup" ? "default" : "secondary"}>
                    {f.type === "pickup" ? "Pickup" : "Dropoff"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <span className={outside ? "font-bold text-amber-600" : ""}>
                    {f.flight_date}
                  </span>
                  {outside && (
                    <span className="ml-1.5 inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                      ⚠ Outside group dates
                    </span>
                  )}
                </TableCell>
                <TableCell>{f.flight_time || "-"}</TableCell>
                <TableCell>{f.departure_airport}</TableCell>
                <TableCell>{f.arrival_airport}</TableCell>
                <TableCell className="max-w-[150px] truncate">{f.notes || "-"}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <button onClick={() => { setEditing({ ...f }); setDialogOpen(true); }} className="text-xs text-[#74a2b4] hover:underline">Edit</button>
                    <button onClick={() => handleDelete(f.id)} className="text-xs text-red-500 hover:underline">Del</button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{(editing as any)?.id ? "Edit Flight" : "New Flight"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select value={editing.type || "pickup"} onValueChange={(v) => setEditing((p) => p && v ? { ...p, type: v } : p)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pickup">Pickup (Arrival)</SelectItem>
                    <SelectItem value="dropoff">Dropoff (Departure)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Date *</Label>
                  <Input type="date" value={editing.flight_date || ""} onChange={(e) => setEditing((p) => p ? { ...p, flight_date: e.target.value } : p)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Time</Label>
                  <Input type="time" value={editing.flight_time || ""} onChange={(e) => setEditing((p) => p ? { ...p, flight_time: e.target.value } : p)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Departure Airport *</Label>
                  <Input value={editing.departure_airport || ""} onChange={(e) => setEditing((p) => p ? { ...p, departure_airport: e.target.value } : p)} placeholder="e.g. MNL" />
                </div>
                <div className="space-y-1.5">
                  <Label>Arrival Airport *</Label>
                  <Input value={editing.arrival_airport || ""} onChange={(e) => setEditing((p) => p ? { ...p, arrival_airport: e.target.value } : p)} placeholder="e.g. USU" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Input value={editing.notes || ""} onChange={(e) => setEditing((p) => p ? { ...p, notes: e.target.value } : p)} />
              </div>
            </div>
          )}
          <DialogFooter>
            <button onClick={() => setDialogOpen(false)} className="rounded-md border border-[#e5e7eb] px-4 py-2 text-sm hover:bg-[#f3f4f6]">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="rounded-md bg-[#74a2b4] px-4 py-2 text-sm font-medium text-white hover:bg-[#628d9e] disabled:opacity-50">
              {saving ? "Saving..." : "Save"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
