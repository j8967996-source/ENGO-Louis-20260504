"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

interface CalendarEntry {
  id: string;
  number: string;
  start_date: string;
  end_date: string;
  representative_name?: string;
  tour_type: { code: string; name: string } | null;
  tour_type_id: string;
  type: "booking" | "group";
  group_id?: string | null;
  is_custom?: boolean;
  guides: { guide: { name: string; calendar_color: string }; role: string }[];
}

interface Guide {
  id: string;
  name: string;
  calendar_color: string;
}

interface TourType {
  id: string;
  code: string;
  name: string;
}

export default function CalendarPage() {
  const supabase = createClient();
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [tourTypes, setTourTypes] = useState<TourType[]>([]);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [filterGuide, setFilterGuide] = useState<string>("all");

  // Quick-add state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddType, setQuickAddType] = useState<"booking" | "group">("booking");
  const [quickAddDate, setQuickAddDate] = useState("");
  const [quickAddForm, setQuickAddForm] = useState({
    start_date: "", end_date: "", tour_type_id: "", representative_name: "",
  });
  const [quickAddSaving, setQuickAddSaving] = useState(false);

  // Flight extended stay shadows
  const [flightShadows, setFlightShadows] = useState<{ date: string; bookingNumber: string; color: string; type: string }[]>([]);

  // Popover preview state
  const [popover, setPopover] = useState<{ entry: CalendarEntry; x: number; y: number } | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchData();
  }, [currentMonth]);

  useEffect(() => {
    supabase.from("guides").select("id, name, calendar_color").eq("active", true).then(({ data }) => setGuides(data || []));
    supabase.from("tour_types").select("id, code, name").eq("active", true).order("code").then(({ data }) => setTourTypes(data || []));
  }, []);

  // Close popover on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  async function fetchData() {
    const startOfMonth = currentMonth.toISOString().split("T")[0];
    const endOfMonth = new Date(
      currentMonth.getFullYear(),
      currentMonth.getMonth() + 1,
      0
    ).toISOString().split("T")[0];

    const [bookingRes, groupRes] = await Promise.all([
      supabase
        .from("bookings")
        .select(
          "id, booking_number, start_date, end_date, representative_name, tour_type_id, group_id, is_custom, tour_types(code, name), booking_guides(role, guides(name, calendar_color))"
        )
        .or(`and(start_date.lte.${endOfMonth},end_date.gte.${startOfMonth})`),
      supabase
        .from("groups")
        .select(
          "id, group_number, start_date, end_date, tour_type_id, tour_types(code, name), group_guides(role, guides(name, calendar_color))"
        )
        .or(`and(start_date.lte.${endOfMonth},end_date.gte.${startOfMonth})`),
    ]);

    const bookings: CalendarEntry[] = (bookingRes.data || []).map((b: any) => ({
      id: b.id,
      number: b.booking_number,
      start_date: b.start_date,
      end_date: b.end_date,
      representative_name: b.representative_name,
      tour_type: b.tour_types,
      tour_type_id: b.tour_type_id,
      type: "booking" as const,
      group_id: b.group_id,
      is_custom: b.is_custom,
      guides: (b.booking_guides || []).map((bg: any) => ({
        guide: bg.guides,
        role: bg.role,
      })),
    }));

    const grps: CalendarEntry[] = (groupRes.data || []).map((g: any) => ({
      id: g.id,
      number: g.group_number,
      start_date: g.start_date,
      end_date: g.end_date,
      tour_type: g.tour_types,
      tour_type_id: g.tour_type_id,
      type: "group" as const,
      guides: (g.group_guides || []).map((gg: any) => ({
        guide: gg.guides,
        role: gg.role,
      })),
    }));

    // Deduplicate: if booking has group_id, hide it (show group instead)
    const standaloneBookings = bookings.filter((b) => !b.group_id);
    setEntries([...standaloneBookings, ...grps]);

    // Fetch flights for all bookings to find extended stays
    const allBookingIds = bookings.map((b) => b.id);
    if (allBookingIds.length > 0) {
      const { data: flightData } = await supabase
        .from("flights")
        .select("flight_date, type, booking_id")
        .in("booking_id", allBookingIds);

      if (flightData) {
        const shadows: typeof flightShadows = [];
        for (const flight of flightData) {
          const bk = bookings.find((b) => b.id === flight.booking_id);
          if (!bk) continue;
          // Determine the effective range (group or booking dates)
          const effectiveStart = bk.group_id
            ? grps.find((g) => g.id === bk.group_id)?.start_date || bk.start_date
            : bk.start_date;
          const effectiveEnd = bk.group_id
            ? grps.find((g) => g.id === bk.group_id)?.end_date || bk.end_date
            : bk.end_date;

          if (flight.flight_date < effectiveStart || flight.flight_date > effectiveEnd) {
            // Generate shadow dates between flight and range boundary
            const flightD = new Date(flight.flight_date);
            const boundaryD = flight.flight_date < effectiveStart
              ? new Date(effectiveStart)
              : new Date(effectiveEnd);
            const startD = flightD < boundaryD ? flightD : boundaryD;
            const endD = flightD > boundaryD ? flightD : boundaryD;
            const color = getEntryColor(bk.group_id
              ? grps.find((g) => g.id === bk.group_id) || bk
              : bk);
            for (let d = new Date(startD); d <= endD; d.setDate(d.getDate() + 1)) {
              const ds = d.toISOString().split("T")[0];
              if (ds < effectiveStart || ds > effectiveEnd) {
                shadows.push({
                  date: ds,
                  bookingNumber: bk.number,
                  color,
                  type: flight.type,
                });
              }
            }
          }
        }
        setFlightShadows(shadows);
      } else {
        setFlightShadows([]);
      }
    }
  }

  const daysInMonth = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const days: Date[] = [];
    const totalDays = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= totalDays; d++) {
      days.push(new Date(year, month, d));
    }
    return days;
  }, [currentMonth]);

  const filteredEntries = useMemo(() => {
    if (filterGuide === "all") return entries;
    return entries.filter((g) =>
      g.guides.some((gg) => gg.guide?.name === filterGuide)
    );
  }, [entries, filterGuide]);

  function getEntryColor(entry: CalendarEntry) {
    const mainGuide = entry.guides.find((g) => g.role === "guide");
    return mainGuide?.guide?.calendar_color || "#6B7280";
  }

  function prevMonth() {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  }
  function nextMonth() {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  }

  const monthLabel = currentMonth.toLocaleString("en-US", {
    year: "numeric",
    month: "long",
  });

  // Build a calendar grid (Sun-Sat)
  const firstDayOfWeek = daysInMonth[0]?.getDay() ?? 0;
  const calendarCells: (Date | null)[] = [
    ...Array(firstDayOfWeek).fill(null),
    ...daysInMonth,
  ];
  while (calendarCells.length % 7 !== 0) {
    calendarCells.push(null);
  }

  function entriesOnDay(date: Date) {
    const d = date.toISOString().split("T")[0];
    return filteredEntries.filter((g) => g.start_date <= d && g.end_date >= d);
  }

  function shadowsOnDay(date: Date) {
    const d = date.toISOString().split("T")[0];
    return flightShadows.filter((s) => s.date === d);
  }

  // Band rendering helpers
  function isStartDay(entry: CalendarEntry, date: Date) {
    return entry.start_date === date.toISOString().split("T")[0];
  }
  function isEndDay(entry: CalendarEntry, date: Date) {
    return entry.end_date === date.toISOString().split("T")[0];
  }

  // Quick-add
  function openQuickAdd(date: Date) {
    const d = date.toISOString().split("T")[0];
    setQuickAddDate(d);
    setQuickAddForm({ start_date: d, end_date: d, tour_type_id: "", representative_name: "" });
    setQuickAddType("booking");
    setQuickAddOpen(true);
  }

  async function handleQuickAdd() {
    if (!quickAddForm.start_date || !quickAddForm.end_date || !quickAddForm.tour_type_id) {
      toast.error("Fill required fields"); return;
    }
    setQuickAddSaving(true);

    const sd = new Date(quickAddForm.start_date);
    const prefix = quickAddType === "booking"
      ? `BK-${String(sd.getFullYear()).slice(2)}${String(sd.getMonth() + 1).padStart(2, "0")}${String(sd.getDate()).padStart(2, "0")}`
      : `GR-${String(sd.getFullYear()).slice(2)}${String(sd.getMonth() + 1).padStart(2, "0")}${String(sd.getDate()).padStart(2, "0")}`;

    const table = quickAddType === "booking" ? "bookings" : "groups";
    const numCol = quickAddType === "booking" ? "booking_number" : "group_number";
    const { count } = await supabase.from(table).select("id", { count: "exact", head: true }).like(numCol, `${prefix}%`);
    const seq = String((count || 0) + 1).padStart(3, "0");
    const number = `${prefix}-${seq}`;

    const payload: any = {
      [numCol]: number,
      start_date: quickAddForm.start_date,
      end_date: quickAddForm.end_date,
      tour_type_id: quickAddForm.tour_type_id,
    };
    if (quickAddType === "booking") {
      payload.representative_name = quickAddForm.representative_name || "TBD";
    }

    const { data, error } = await supabase.from(table).insert(payload).select("id").single();
    if (error) {
      toast.error(error.message);
    } else {
      toast.success(`${quickAddType === "booking" ? "Booking" : "Group"} ${number} created`);
      setQuickAddOpen(false);
      fetchData();
      // Navigate to detail
      window.location.href = quickAddType === "booking" ? `/bookings/${data.id}` : `/groups/${data.id}`;
    }
    setQuickAddSaving(false);
  }

  // Popover
  function handleEntryClick(e: React.MouseEvent, entry: CalendarEntry) {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    setPopover({ entry, x: rect.left, y: rect.bottom + 4 });
  }

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[#111827]">Calendar</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              const d = new Date();
              setQuickAddDate(d.toISOString().split("T")[0]);
              setQuickAddForm({ start_date: d.toISOString().split("T")[0], end_date: d.toISOString().split("T")[0], tour_type_id: "", representative_name: "" });
              setQuickAddOpen(true);
            }}
            className="rounded-lg bg-[#83ccbb] px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#6fbfac]"
          >
            + Quick Add
          </button>
          <Select value={filterGuide} onValueChange={(v) => setFilterGuide(v ?? "all")}>
            <SelectTrigger className="h-9 w-[180px] rounded-lg border-[#e5e7eb] bg-white text-sm">
              <SelectValue placeholder="All Guides" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Guides</SelectItem>
              {guides.map((g) => (
                <SelectItem key={g.id} value={g.name}>
                  <span className="flex items-center gap-2">
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: g.calendar_color }} />
                    {g.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1 rounded-lg border border-[#e5e7eb] bg-white">
            <button onClick={prevMonth} className="px-3 py-1.5 text-sm text-[#6b7280] hover:text-[#111827]">
              &larr;
            </button>
            <span className="min-w-[140px] text-center text-sm font-medium text-[#111827]">
              {monthLabel}
            </span>
            <button onClick={nextMonth} className="px-3 py-1.5 text-sm text-[#6b7280] hover:text-[#111827]">
              &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
        <div className="grid grid-cols-7">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div
              key={d}
              className="border-b border-r border-[#e5e7eb] bg-[#f9fafb] px-2 py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-[#6b7280]"
            >
              {d}
            </div>
          ))}
          {calendarCells.map((date, i) => {
            const isToday = date && date.toISOString().split("T")[0] === today;
            const dayEntries = date ? entriesOnDay(date) : [];
            const dayShadows = date ? shadowsOnDay(date) : [];
            return (
              <div
                key={i}
                className={`min-h-[110px] border-b border-r border-[#e5e7eb] p-1 ${
                  date ? "bg-white cursor-pointer hover:bg-[#fafbfc]" : "bg-[#f9fafb]"
                } ${isToday ? "ring-2 ring-inset ring-[#83ccbb]/40" : ""}`}
                onDoubleClick={() => date && openQuickAdd(date)}
              >
                {date && (
                  <>
                    <div className={`mb-0.5 text-[11px] font-medium ${isToday ? "text-[#83ccbb]" : "text-[#9ca3af]"}`}>
                      {date.getDate()}
                    </div>
                    {/* Flight extended stay shadows */}
                    {dayShadows.length > 0 && (
                      <div className="space-y-px mb-px">
                        {dayShadows.map((shadow, si) => (
                          <div
                            key={`shadow-${si}`}
                            className="flex items-center truncate rounded-md px-1 py-[2px] text-[9px] font-medium border border-dashed"
                            style={{
                              backgroundColor: `${shadow.color}15`,
                              borderColor: `${shadow.color}60`,
                              color: shadow.color,
                            }}
                            title={`${shadow.bookingNumber} - Extended stay (${shadow.type})`}
                          >
                            ✈ {shadow.bookingNumber}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="space-y-px">
                      {dayEntries.map((entry) => {
                        const color = getEntryColor(entry);
                        const isStart = isStartDay(entry, date);
                        const isEnd = isEndDay(entry, date);
                        return (
                          <div
                            key={entry.id}
                            onClick={(e) => handleEntryClick(e, entry)}
                            className={`flex items-center truncate py-[3px] text-[10px] font-medium text-white transition-opacity hover:opacity-90 cursor-pointer ${
                              isStart && isEnd
                                ? "rounded-md px-1.5 mx-0.5"
                                : isStart
                                ? "rounded-l-md pl-1.5 pr-0"
                                : isEnd
                                ? "rounded-r-md pl-0 pr-1.5 mr-0.5"
                                : "px-0"
                            }`}
                            style={{
                              backgroundColor: color,
                              marginLeft: isStart ? "2px" : "0",
                              marginRight: isEnd ? "2px" : "0",
                            }}
                            title={`${entry.number} - ${entry.tour_type?.name || ""}`}
                          >
                            {isStart && (
                              <span className="truncate">
                                {entry.type === "group" ? "★ " : ""}
                                {entry.is_custom ? "🔒 " : ""}
                                {entry.number}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4">
        {guides.map((g) => (
          <span key={g.id} className="flex items-center gap-1.5 text-xs text-[#6b7280]">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: g.calendar_color }} />
            {g.name}
          </span>
        ))}
        <span className="text-xs text-[#9ca3af]">★ = Group</span>
        <span className="text-xs text-[#9ca3af]">✈ = Extended stay (flight outside group dates)</span>
        <span className="text-xs text-[#9ca3af]">Double-click date to quick-add</span>
      </div>

      {/* Popover Preview */}
      {popover && (
        <div
          ref={popoverRef}
          className="fixed z-50 w-72 rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-lg"
          style={{ left: Math.min(popover.x, window.innerWidth - 300), top: Math.min(popover.y, window.innerHeight - 200) }}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#111827]">{popover.entry.number}</span>
              <Badge variant={popover.entry.type === "group" ? "default" : "secondary"}>
                {popover.entry.type === "group" ? "Group" : "Booking"}
              </Badge>
            </div>
            {popover.entry.tour_type && (
              <div className="text-xs text-[#6b7280]">
                Tour: {popover.entry.tour_type.code} - {popover.entry.tour_type.name}
              </div>
            )}
            <div className="text-xs text-[#6b7280]">
              {popover.entry.start_date} ~ {popover.entry.end_date}
            </div>
            {popover.entry.representative_name && (
              <div className="text-xs text-[#6b7280]">
                Rep: {popover.entry.representative_name}
              </div>
            )}
            {popover.entry.guides.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {popover.entry.guides.map((g, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-md bg-[#f3f4f6] px-2 py-0.5 text-[10px]">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: g.guide?.calendar_color }} />
                    {g.guide?.name} ({g.role})
                  </span>
                ))}
              </div>
            )}
            {popover.entry.is_custom && (
              <div className="text-[10px] font-medium text-amber-600">Custom / Private Group</div>
            )}
            <div className="flex gap-2 pt-1">
              <a
                href={popover.entry.type === "booking" ? `/bookings/${popover.entry.id}` : `/groups/${popover.entry.id}`}
                className="rounded-md bg-[#74a2b4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#628d9e]"
              >
                Open Detail
              </a>
              <button
                onClick={() => setPopover(null)}
                className="rounded-md border border-[#e5e7eb] px-3 py-1.5 text-xs text-[#6b7280] hover:bg-[#f3f4f6]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Dialog */}
      <Dialog open={quickAddOpen} onOpenChange={setQuickAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Quick Add</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={quickAddType} onValueChange={(v) => setQuickAddType(v as "booking" | "group")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="booking">Booking</SelectItem>
                  <SelectItem value="group">Group</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start Date *</Label>
                <Input type="date" value={quickAddForm.start_date} onChange={(e) => setQuickAddForm((p) => ({ ...p, start_date: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>End Date *</Label>
                <Input type="date" value={quickAddForm.end_date} onChange={(e) => setQuickAddForm((p) => ({ ...p, end_date: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Tour Type *</Label>
              <Select value={quickAddForm.tour_type_id || undefined} onValueChange={(v) => setQuickAddForm((p) => ({ ...p, tour_type_id: v ?? "" }))}>
                <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  {tourTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.code} - {t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {quickAddType === "booking" && (
              <div className="space-y-1.5">
                <Label>Representative Name</Label>
                <Input value={quickAddForm.representative_name} onChange={(e) => setQuickAddForm((p) => ({ ...p, representative_name: e.target.value }))} placeholder="Optional (defaults to TBD)" />
              </div>
            )}
          </div>
          <DialogFooter>
            <button onClick={() => setQuickAddOpen(false)} className="rounded-md border border-[#e5e7eb] px-4 py-2 text-sm hover:bg-[#f3f4f6]">Cancel</button>
            <button onClick={handleQuickAdd} disabled={quickAddSaving} className="rounded-md bg-[#74a2b4] px-4 py-2 text-sm font-medium text-white hover:bg-[#628d9e] disabled:opacity-50">
              {quickAddSaving ? "Creating..." : "Create & Open"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
