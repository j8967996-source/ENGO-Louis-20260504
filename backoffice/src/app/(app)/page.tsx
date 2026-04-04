"use client";

import { useEffect, useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CalendarEntry {
  id: string;
  group_number: string;
  start_date: string;
  end_date: string;
  representative_name?: string;
  tour_type: { name: string } | null;
  type: "booking" | "group";
  guides: { guide: { name: string; calendar_color: string }; role: string }[];
}

interface Guide {
  id: string;
  name: string;
  calendar_color: string;
}

export default function CalendarPage() {
  const supabase = createClient();
  const [groups, setGroups] = useState<CalendarEntry[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [filterGuide, setFilterGuide] = useState<string>("all");

  useEffect(() => {
    fetchData();
  }, [currentMonth]);

  async function fetchData() {
    const startOfMonth = currentMonth.toISOString().split("T")[0];
    const endOfMonth = new Date(
      currentMonth.getFullYear(),
      currentMonth.getMonth() + 1,
      0
    )
      .toISOString()
      .split("T")[0];

    const [bookingRes, groupRes, guidesRes] = await Promise.all([
      supabase
        .from("bookings")
        .select(
          "id, booking_number, start_date, end_date, representative_name, tour_types(name), booking_guides(role, guides(name, calendar_color))"
        )
        .or(
          `and(start_date.lte.${endOfMonth},end_date.gte.${startOfMonth})`
        ),
      supabase
        .from("groups")
        .select(
          "id, group_number, start_date, end_date, tour_types(name), group_guides(role, guides(name, calendar_color))"
        )
        .or(
          `and(start_date.lte.${endOfMonth},end_date.gte.${startOfMonth})`
        ),
      supabase.from("guides").select("id, name, calendar_color").eq("active", true),
    ]);

    const bookings: CalendarEntry[] = (bookingRes.data || []).map((b: any) => ({
      id: b.id,
      group_number: b.booking_number,
      start_date: b.start_date,
      end_date: b.end_date,
      representative_name: b.representative_name,
      tour_type: b.tour_types,
      type: "booking" as const,
      guides: (b.booking_guides || []).map((bg: any) => ({
        guide: bg.guides,
        role: bg.role,
      })),
    }));

    const grps: CalendarEntry[] = (groupRes.data || []).map((g: any) => ({
      id: g.id,
      group_number: g.group_number,
      start_date: g.start_date,
      end_date: g.end_date,
      tour_type: g.tour_types,
      type: "group" as const,
      guides: (g.group_guides || []).map((gg: any) => ({
        guide: gg.guides,
        role: gg.role,
      })),
    }));

    setGroups([...bookings, ...grps]);
    setGuides(guidesRes.data || []);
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

  const filteredGroups = useMemo(() => {
    if (filterGuide === "all") return groups;
    return groups.filter((g) =>
      g.guides.some((gg) => gg.guide?.name === filterGuide)
    );
  }, [groups, filterGuide]);

  function getGroupColor(group: CalendarEntry) {
    const mainGuide = group.guides.find((g) => g.role === "guide");
    return mainGuide?.guide?.calendar_color || "#6B7280";
  }

  function prevMonth() {
    setCurrentMonth(
      new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1)
    );
  }
  function nextMonth() {
    setCurrentMonth(
      new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)
    );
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
  // Fill trailing
  while (calendarCells.length % 7 !== 0) {
    calendarCells.push(null);
  }

  function groupsOnDay(date: Date) {
    const d = date.toISOString().split("T")[0];
    return filteredGroups.filter((g) => g.start_date <= d && g.end_date >= d);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[#111827]">Calendar</h1>
        <div className="flex items-center gap-3">
          <Select value={filterGuide} onValueChange={(v) => setFilterGuide(v ?? "all")}>
            <SelectTrigger className="h-9 w-[180px] rounded-lg border-[#e5e7eb] bg-white text-sm">
              <SelectValue placeholder="All Guides" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Guides</SelectItem>
              {guides.map((g) => (
                <SelectItem key={g.id} value={g.name}>
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: g.calendar_color }}
                    />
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
        {calendarCells.map((date, i) => (
          <div
            key={i}
            className={`min-h-[100px] border-b border-r border-[#e5e7eb] p-1.5 ${
              date ? "bg-white" : "bg-[#f9fafb]"
            }`}
          >
            {date && (
              <>
                <div className="mb-1 text-[11px] font-medium text-[#9ca3af]">
                  {date.getDate()}
                </div>
                <div className="space-y-0.5">
                  {groupsOnDay(date).map((g) => (
                    <a
                      key={g.id}
                      href={
                        g.type === "booking"
                          ? `/bookings/${g.id}`
                          : `/groups/${g.id}`
                      }
                      className="block truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium text-white shadow-sm transition-opacity hover:opacity-80"
                      style={{ backgroundColor: getGroupColor(g) }}
                      title={`${g.group_number} - ${g.tour_type?.name || ""}`}
                    >
                      {g.type === "group" ? "★ " : ""}
                      {g.group_number}
                    </a>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4">
        {guides.map((g) => (
          <span key={g.id} className="flex items-center gap-1.5 text-xs text-[#6b7280]">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: g.calendar_color }}
            />
            {g.name}
          </span>
        ))}
        <span className="text-xs text-[#9ca3af]">
          ★ = Group (Merged)
        </span>
      </div>
    </div>
  );
}
