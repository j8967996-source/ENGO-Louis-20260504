"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

interface Booking {
  id: string;
  booking_number: string;
  start_date: string;
  end_date: string;
  representative_name: string;
  representative_contact: string | null;
  status: string;
  tour_types: { code: string; name: string } | null;
  groups: { group_number: string } | null;
  booking_guides: { role: string; guides: { name: string } }[];
}

export default function BookingsListPage() {
  const router = useRouter();
  const supabase = createClient();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [paxByBooking, setPaxByBooking] = useState<Record<string, number>>({});
  const [reimbursedSet, setReimbursedSet] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [reimbursementFilter, setReimbursementFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchBookings();
  }, []);

  async function fetchBookings() {
    setLoading(true);
    const { data, error } = await supabase
      .from("bookings")
      .select(
        "id, booking_number, start_date, end_date, representative_name, representative_contact, status, tour_types(code, name), groups(group_number), booking_guides(role, guides(name))"
      )
      .order("booking_number", { ascending: false });
    if (error) { toast.error(error.message); }
    else {
      const sorted = (data || []).slice().sort((a: any, b: any) => {
        const aComp = a.status === "completed" ? 1 : 0;
        const bComp = b.status === "completed" ? 1 : 0;
        if (aComp !== bComp) return aComp - bComp;
        return b.booking_number.localeCompare(a.booking_number);
      });
      setBookings(sorted as unknown as Booking[]);

      const { data: guests } = await supabase
        .from("guests")
        .select("booking_id")
        .eq("is_cancelled", false);
      const counts: Record<string, number> = {};
      (guests || []).forEach((g: any) => {
        counts[g.booking_id] = (counts[g.booking_id] || 0) + 1;
      });
      setPaxByBooking(counts);

      // Reimbursement status: any completed Reimbursement-type bill allocated to the booking
      const { data: allocs } = await supabase
        .from("bill_allocations")
        .select("booking_id, bills!inner(type, status)")
        .eq("bills.type", "Reimbursement")
        .eq("bills.status", "completed");
      const rset = new Set<string>();
      (allocs || []).forEach((a: any) => rset.add(a.booking_id));
      setReimbursedSet(rset);
    }
    setLoading(false);
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function gotoNewReimbursement() {
    if (selected.size === 0) {
      router.push("/bills/new?type=Reimbursement");
      return;
    }
    const ids = [...selected].join(",");
    router.push(`/bills/new?type=Reimbursement&bookings=${ids}`);
  }

  const today = new Date().toISOString().slice(0, 10);

  const filtered = bookings.filter((b) => {
    const displayStatus =
      b.status === "completed" || b.status === "cancelled" ? b.status :
      today >= b.start_date ? "ongoing" : "open";

    if (statusFilter !== "all" && displayStatus !== statusFilter) return false;

    // Reimbursement filter
    const reimbursed = reimbursedSet.has(b.id);
    if (reimbursementFilter === "completed" && !reimbursed) return false;
    if (reimbursementFilter === "not_yet" && reimbursed) return false;

    // Date range filter: booking's end_date must fall within [startDate, endDate]
    if (startDate && b.end_date < startDate) return false;
    if (endDate && b.end_date > endDate) return false;

    if (search) {
      const q = search.toLowerCase();
      const guideNames = b.booking_guides?.filter((g) => g.role === "guide").map((g) => g.guides?.name).join(" ") || "";
      const haystack = [
        b.booking_number,
        b.representative_name,
        b.representative_contact,
        b.tour_types?.code,
        b.tour_types?.name,
        b.groups?.group_number,
        guideNames,
      ].join(" ").toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[#111827]">Bookings</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={gotoNewReimbursement}
            suppressHydrationWarning
            className="rounded-lg border border-purple-300 bg-white px-4 py-2 text-sm font-medium text-purple-700 hover:bg-purple-50 transition-colors"
          >
            + Reimbursement{selected.size > 0 ? ` (${selected.size})` : ""}
          </button>
          <a
            href="/bookings/new"
            className="rounded-lg bg-[#74a2b4] px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#628d9e]"
            suppressHydrationWarning
          >
            + New Booking
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label className="text-xs">Start Date</Label>
          <DatePicker value={startDate} onChange={setStartDate} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">End Date</Label>
          <DatePicker value={endDate} onChange={setEndDate} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Search</Label>
          <Input
            className="w-64"
            placeholder="Booking #, name, guide, tour type..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Status</Label>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? "all")}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="ongoing">Ongoing</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Reimbursement</Label>
          <Select value={reimbursementFilter} onValueChange={(v) => setReimbursementFilter(v ?? "all")}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="not_yet">Not yet</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8"></TableHead>
              <TableHead>Booking #</TableHead>
              <TableHead>Period</TableHead>
              <TableHead>Rep / Contact</TableHead>
              <TableHead>Tour Type</TableHead>
              <TableHead>Group</TableHead>
              <TableHead>Pax</TableHead>
              <TableHead>Guide</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Reimbursement</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center text-muted-foreground">
                  No bookings found
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((b) => {
                const isPrivate = !b.groups;
                return (
                <TableRow key={b.id} className={`cursor-pointer ${isPrivate ? "bg-amber-50 hover:bg-amber-100/70" : "hover:bg-[#f9fafb]"}`}>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.has(b.id)}
                      onChange={() => toggleSelect(b.id)}
                    />
                  </TableCell>
                  <TableCell>
                    <a href={`/bookings/${b.id}`} className="font-medium text-[#74a2b4] hover:underline">
                      {b.booking_number}
                    </a>
                  </TableCell>
                  <TableCell className="text-sm">
                    {b.start_date} ~ {b.end_date}
                  </TableCell>
                  <TableCell>
                    {b.representative_contact && (
                      <div>{b.representative_contact}</div>
                    )}
                    <div className="text-xs text-[#9ca3af]">{b.representative_name}</div>
                  </TableCell>
                  <TableCell>{b.tour_types?.code || "-"}</TableCell>
                  <TableCell>
                    {b.groups ? (
                      <Badge variant="outline">{b.groups.group_number}</Badge>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{paxByBooking[b.id] ?? 0}</TableCell>
                  <TableCell>
                    {b.booking_guides
                      ?.filter((g) => g.role === "guide")
                      .map((g) => g.guides?.name)
                      .join(", ") || "-"}
                  </TableCell>
                  <TableCell>
                    {(() => {
                      const isManual = b.status === "completed" || b.status === "cancelled";
                      const displayStatus = isManual
                        ? b.status
                        : today >= b.start_date ? "ongoing" : "open";
                      const badgeClass =
                        displayStatus === "completed" ? "bg-green-100 text-green-700 border-transparent" :
                        displayStatus === "cancelled"  ? "bg-red-100 text-red-600 border-transparent" :
                        displayStatus === "ongoing"    ? "bg-amber-100 text-amber-700 border-transparent" :
                        "bg-[#74a2b4] text-white border-transparent";
                      return <Badge variant="secondary" className={badgeClass}>{displayStatus.charAt(0).toUpperCase() + displayStatus.slice(1)}</Badge>;
                    })()}
                  </TableCell>
                  <TableCell>
                    {(() => {
                      const completed = reimbursedSet.has(b.id);
                      return (
                        <Badge variant="secondary" className={
                          completed
                            ? "bg-green-100 text-green-700 border-transparent"
                            : "bg-red-100 text-red-600 border-transparent"
                        }>
                          {completed ? "Completed" : "Not yet"}
                        </Badge>
                      );
                    })()}
                  </TableCell>
                </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
