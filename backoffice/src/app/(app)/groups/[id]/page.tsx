"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

interface GroupData {
  id: string;
  group_number: string;
  start_date: string;
  end_date: string;
  tour_type_id: string;
  notes: string | null;
  tour_types: { id: string; code: string; name: string } | null;
  group_guides: { id: string; guide_id: string; role: string; guides: { id: string; name: string; calendar_color: string } }[];
}

interface BookingSummary {
  id: string;
  booking_number: string;
  representative_name: string;
  special_notes: string | null;
  start_date: string;
  end_date: string;
  guest_count: number;
  balance: number;
  flights: { type: string; flight_date: string; flight_time: string | null; departure_airport: string; arrival_airport: string }[];
}

interface TourType { id: string; code: string; name: string; }
interface Guide { id: string; name: string; role: string; calendar_color: string; }

export default function GroupDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const isNew = id === "new";
  const supabase = createClient();

  const [group, setGroup] = useState<GroupData | null>(null);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [tourTypes, setTourTypes] = useState<TourType[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);

  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [form, setForm] = useState({
    start_date: "", end_date: "", tour_type_id: "", notes: "",
  });
  const [selectedGuides, setSelectedGuides] = useState<string[]>([]);
  const [selectedHelpers, setSelectedHelpers] = useState<string[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from("tour_types").select("id, code, name").eq("active", true).order("code"),
      supabase.from("guides").select("id, name, role, calendar_color").eq("active", true).order("name"),
    ]).then(([ttRes, gRes]) => {
      setTourTypes(ttRes.data || []);
      setGuides(gRes.data || []);
      setOptionsLoaded(true);
    });
    if (!isNew) fetchGroup();
  }, [id]);

  async function fetchGroup() {
    setLoading(true);
    const { data, error } = await supabase
      .from("groups")
      .select("*, tour_types(id, code, name), group_guides(id, guide_id, role, guides(id, name, calendar_color))")
      .eq("id", id)
      .single();
    if (error) { toast.error("Group not found"); setLoading(false); return; }
    const g = data as unknown as GroupData;
    setGroup(g);
    setForm({ start_date: g.start_date, end_date: g.end_date, tour_type_id: g.tour_type_id, notes: g.notes || "" });
    setSelectedGuides(g.group_guides?.filter((gg) => gg.role === "guide").map((gg) => gg.guide_id) || []);
    setSelectedHelpers(g.group_guides?.filter((gg) => gg.role === "helper").map((gg) => gg.guide_id) || []);
    setLoading(false);
    fetchBookings(g.id);
  }

  async function fetchBookings(groupId: string) {
    const { data: bks } = await supabase
      .from("bookings")
      .select("id, booking_number, representative_name, special_notes, start_date, end_date")
      .eq("group_id", groupId)
      .order("start_date");

    if (!bks) { setBookings([]); return; }

    const summaries: BookingSummary[] = [];
    for (const b of bks) {
      const [guestRes, flightRes, folioRes] = await Promise.all([
        supabase.from("guests").select("id", { count: "exact", head: true }).eq("booking_id", b.id).eq("is_cancelled", false),
        supabase.from("flights").select("type, flight_date, flight_time, departure_airport, arrival_airport").eq("booking_id", b.id).order("flight_date"),
        supabase.from("folio_lines").select("type, amount, status").eq("booking_id", b.id).eq("status", "posted"),
      ]);
      const revenue = (folioRes.data || []).filter((f: any) => f.type === "revenue").reduce((s: number, f: any) => s + Number(f.amount), 0);
      const payment = (folioRes.data || []).filter((f: any) => f.type === "payment" || f.type === "refund").reduce((s: number, f: any) => s + Number(f.amount), 0);
      summaries.push({
        ...b,
        guest_count: guestRes.count || 0,
        balance: revenue - payment,
        flights: (flightRes.data as any[]) || [],
      });
    }
    setBookings(summaries);
  }

  async function handleSave() {
    if (!form.start_date || !form.end_date || !form.tour_type_id) {
      toast.error("Fill required fields"); return;
    }
    setSaving(true);
    const payload = { start_date: form.start_date, end_date: form.end_date, tour_type_id: form.tour_type_id, notes: form.notes || null };
    let groupId = group?.id;

    if (isNew) {
      const sd = new Date(form.start_date);
      const prefix = `GR-${String(sd.getFullYear()).slice(2)}${String(sd.getMonth() + 1).padStart(2, "0")}${String(sd.getDate()).padStart(2, "0")}`;
      const { count } = await supabase.from("groups").select("id", { count: "exact", head: true }).like("group_number", `${prefix}%`);
      const group_number = `${prefix}-${String((count || 0) + 1).padStart(3, "0")}`;
      const { data, error } = await supabase.from("groups").insert({ ...payload, group_number }).select("id").single();
      if (error) { toast.error(error.message); setSaving(false); return; }
      groupId = data.id;
    } else {
      const { error } = await supabase.from("groups").update(payload).eq("id", groupId);
      if (error) { toast.error(error.message); setSaving(false); return; }
    }

    // Sync guides
    await supabase.from("group_guides").delete().eq("group_id", groupId!);
    const rows = [
      ...selectedGuides.map((gid) => ({ group_id: groupId!, guide_id: gid, role: "guide" })),
      ...selectedHelpers.map((gid) => ({ group_id: groupId!, guide_id: gid, role: "helper" })),
    ];
    if (rows.length > 0) await supabase.from("group_guides").insert(rows);

    toast.success(isNew ? "Group created" : "Group updated");
    if (isNew) window.location.href = `/groups/${groupId}`;
    else fetchGroup();
    setSaving(false);
  }

  if (loading) return <div className="p-8 text-center text-muted-foreground">Loading...</div>;

  const guideOptions = guides.filter((g) => g.role === "guide");
  const helperOptions = guides.filter((g) => g.role === "helper");

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <a href="/groups" className="text-sm text-[#6b7280] hover:text-[#111827]">&larr; Groups</a>
        <span className="text-[#e5e7eb]">/</span>
        <h1 className="text-lg font-semibold text-[#111827]">{isNew ? "New Group" : group?.group_number}</h1>
      </div>

      {/* Header form */}
      <div className="rounded-xl border border-[#e5e7eb] bg-white p-5 shadow-sm shadow-black/[0.03]">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-[#6b7280]">Start Date *</Label>
            <Input type="date" value={form.start_date} onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-[#6b7280]">End Date *</Label>
            <Input type="date" value={form.end_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-[#6b7280]">Tour Type *</Label>
            <Select value={optionsLoaded ? form.tour_type_id : undefined} onValueChange={(v) => setForm((p) => ({ ...p, tour_type_id: v ?? "" }))}>
              <SelectTrigger><SelectValue placeholder={optionsLoaded ? "Select..." : "Loading..."} /></SelectTrigger>
              <SelectContent>
                {tourTypes.map((t) => (<SelectItem key={t.id} value={t.id}>{t.code} - {t.name}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-[#6b7280]">Guides</Label>
            <div className="flex flex-wrap gap-1.5">
              {guideOptions.map((g) => (
                <button key={g.id} type="button" onClick={() => setSelectedGuides((p) => p.includes(g.id) ? p.filter((x) => x !== g.id) : [...p, g.id])}
                  className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${selectedGuides.includes(g.id) ? "border-[#74a2b4] bg-[#74a2b4]/10 text-[#74a2b4]" : "border-[#e5e7eb] text-[#6b7280]"}`}>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: g.calendar_color }} />{g.name}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5 lg:col-span-4">
            <Label className="text-xs font-medium text-[#6b7280]">Notes</Label>
            <Textarea value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} rows={2} />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button onClick={handleSave} disabled={saving} className="rounded-lg bg-[#74a2b4] px-5 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#628d9e] disabled:opacity-50">
            {saving ? "Saving..." : isNew ? "Create Group" : "Save Changes"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      {!isNew && group && (
        <Tabs defaultValue="guests" className="space-y-4">
          <TabsList>
            <TabsTrigger value="guests">Guest Summary</TabsTrigger>
            <TabsTrigger value="itinerary">Itinerary Summary</TabsTrigger>
          </TabsList>

          {/* Tab 1: Guest Summary */}
          <TabsContent value="guests">
            <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Booking</TableHead>
                    <TableHead>Representative</TableHead>
                    <TableHead>Pax</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead>Pickup</TableHead>
                    <TableHead>Dropoff</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bookings.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No bookings in this group</TableCell></TableRow>
                  ) : bookings.map((b) => {
                    const pickup = b.flights.find((f) => f.type === "pickup");
                    const dropoff = b.flights.find((f) => f.type === "dropoff");
                    return (
                      <TableRow key={b.id}>
                        <TableCell>
                          <a href={`/bookings/${b.id}`} className="font-medium text-[#74a2b4] hover:underline">{b.booking_number}</a>
                        </TableCell>
                        <TableCell>{b.representative_name}</TableCell>
                        <TableCell>{b.guest_count}</TableCell>
                        <TableCell className={`text-right font-medium ${b.balance > 0 ? "text-amber-600" : "text-green-600"}`}>
                          {b.balance.toLocaleString()}
                        </TableCell>
                        <TableCell className="max-w-[150px] truncate text-xs text-[#6b7280]">{b.special_notes || "-"}</TableCell>
                        <TableCell className="text-xs">
                          {pickup ? `${pickup.flight_date} ${pickup.flight_time || ""} ${pickup.departure_airport}→${pickup.arrival_airport}` : "-"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {dropoff ? `${dropoff.flight_date} ${dropoff.flight_time || ""} ${dropoff.departure_airport}→${dropoff.arrival_airport}` : "-"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Tab 2: Itinerary Summary */}
          <TabsContent value="itinerary">
            <ItinerarySummary bookingIds={bookings.map((b) => b.id)} groupStartDate={group.start_date} groupEndDate={group.end_date} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

// Sub-component for itinerary summary
function ItinerarySummary({ bookingIds, groupStartDate, groupEndDate }: { bookingIds: string[]; groupStartDate: string; groupEndDate: string }) {
  const supabase = createClient();
  const [items, setItems] = useState<any[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (bookingIds.length === 0) return;
    (async () => {
      const { data } = await supabase
        .from("order_items")
        .select("*, service_items(code, name, color), bookings(booking_number)")
        .in("booking_id", bookingIds)
        .order("service_date")
        .order("service_item_id");
      setItems(data || []);
    })();
  }, [bookingIds.join(",")]);

  // Group by date + service item
  const grouped: Record<string, { service: string; color: string; total_qty: number; total_price: number; details: any[] }> = {};
  for (const item of items) {
    const key = `${item.service_date}|${item.service_items?.code}`;
    if (!grouped[key]) {
      grouped[key] = { service: `${item.service_items?.code} - ${item.service_items?.name}`, color: item.service_items?.color || "#6B7280", total_qty: 0, total_price: 0, details: [] };
    }
    grouped[key].total_qty += Number(item.quantity);
    grouped[key].total_price += Number(item.total_price);
    grouped[key].details.push(item);
  }

  const sortedKeys = Object.keys(grouped).sort();

  function toggleExpand(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
      {sortedKeys.length === 0 ? (
        <div className="p-6 text-center text-muted-foreground">No itinerary items</div>
      ) : (
        <div className="divide-y divide-[#e5e7eb]">
          {sortedKeys.map((key) => {
            const [date, _code] = key.split("|");
            const g = grouped[key];
            const isOpen = expanded.has(key);
            return (
              <div key={key}>
                <button onClick={() => toggleExpand(key)} className="flex w-full items-center justify-between px-5 py-3 text-left hover:bg-[#f9fafb]">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-[#6b7280]">{date}</span>
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: g.color }} />
                    <span className="text-sm font-medium text-[#111827]">{g.service}</span>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-[#6b7280]">Qty: {g.total_qty}</span>
                    <span className="font-medium">{g.total_price.toLocaleString()}</span>
                    <span className="text-[#9ca3af]">{isOpen ? "▲" : "▼"}</span>
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t border-[#f3f4f6] bg-[#fafafa] px-5 py-2">
                    {g.details.map((d: any) => (
                      <div key={d.id} className="flex items-center justify-between py-1 text-xs text-[#6b7280]">
                        <span>{d.bookings?.booking_number} — Qty: {d.quantity}, Notes: {d.notes || "-"}</span>
                        <span>{Number(d.total_price).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
