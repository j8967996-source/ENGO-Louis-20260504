"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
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
  const supabase = createClient();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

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
      .order("start_date", { ascending: true })
      .order("booking_number", { ascending: true });
    if (error) { toast.error(error.message); }
    else {
      const sorted = (data || []).slice().sort((a: any, b: any) => {
        const aComp = a.status === "completed" ? 1 : 0;
        const bComp = b.status === "completed" ? 1 : 0;
        if (aComp !== bComp) return aComp - bComp;
        if (a.start_date !== b.start_date) return a.start_date.localeCompare(b.start_date);
        return a.booking_number.localeCompare(b.booking_number);
      });
      setBookings(sorted as unknown as Booking[]);
    }
    setLoading(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[#111827]">Bookings</h1>
        <a
          href="/bookings/new"
          className="rounded-lg bg-[#74a2b4] px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#628d9e]"
        >
          + New Booking
        </a>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Booking #</TableHead>
              <TableHead>Period</TableHead>
              <TableHead>Rep / Contact</TableHead>
              <TableHead>Tour Type</TableHead>
              <TableHead>Group</TableHead>
              <TableHead>Guide</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : bookings.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No bookings found
                </TableCell>
              </TableRow>
            ) : (
              bookings.map((b) => {
                const isPrivate = !b.groups;
                return (
                <TableRow key={b.id} className={`cursor-pointer ${isPrivate ? "bg-amber-50 hover:bg-amber-100/70" : "hover:bg-[#f9fafb]"}`}>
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
                  <TableCell>
                    {b.booking_guides
                      ?.filter((g) => g.role === "guide")
                      .map((g) => g.guides?.name)
                      .join(", ") || "-"}
                  </TableCell>
                  <TableCell>
                    {(() => {
                      const today = new Date().toISOString().slice(0, 10);
                      const isManual = b.status === "completed" || b.status === "cancelled";
                      const displayStatus = isManual
                        ? b.status
                        : today >= b.start_date ? "ongoing" : "open";
                      const badgeClass =
                        displayStatus === "completed" ? "bg-green-100 text-green-700 border-transparent" :
                        displayStatus === "cancelled"  ? "bg-red-100 text-red-600 border-transparent" :
                        displayStatus === "ongoing"    ? "bg-amber-100 text-amber-700 border-transparent" :
                        "bg-[#74a2b4] text-white border-transparent";
                      return <Badge variant="secondary" className={badgeClass}>{displayStatus}</Badge>;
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
