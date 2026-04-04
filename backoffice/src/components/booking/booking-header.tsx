"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import type { BookingData } from "@/app/(app)/bookings/[id]/page";

interface Props {
  booking: BookingData | null;
  isNew: boolean;
  onSaved: (booking: BookingData) => void;
}

interface TourType {
  id: string;
  code: string;
  name: string;
}
interface Group {
  id: string;
  group_number: string;
}
interface Guide {
  id: string;
  name: string;
  role: string;
  calendar_color: string;
}

export function BookingHeader({ booking, isNew, onSaved }: Props) {
  const supabase = createClient();
  const [saving, setSaving] = useState(false);
  const [tourTypes, setTourTypes] = useState<TourType[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);

  const [optionsLoaded, setOptionsLoaded] = useState(false);

  const [form, setForm] = useState({
    start_date: booking?.start_date || "",
    end_date: booking?.end_date || "",
    representative_name: booking?.representative_name || "",
    representative_contact: booking?.representative_contact || "",
    special_notes: booking?.special_notes || "",
    group_id: booking?.group_id || "",
    tour_type_id: booking?.tour_type_id || "",
    is_custom: (booking as any)?.is_custom || false,
  });

  const [selectedGuides, setSelectedGuides] = useState<string[]>(
    booking?.booking_guides?.filter((g) => g.role === "guide").map((g) => g.guide_id) || []
  );
  const [selectedHelpers, setSelectedHelpers] = useState<string[]>(
    booking?.booking_guides?.filter((g) => g.role === "helper").map((g) => g.guide_id) || []
  );

  useEffect(() => {
    Promise.all([
      supabase.from("tour_types").select("id, code, name").eq("active", true).order("code"),
      supabase.from("groups").select("id, group_number").order("group_number"),
      supabase.from("guides").select("id, name, role, calendar_color").eq("active", true).order("name"),
    ]).then(([ttRes, grpRes, guideRes]) => {
      setTourTypes(ttRes.data || []);
      setGroups(grpRes.data || []);
      setGuides(guideRes.data || []);
      setOptionsLoaded(true);
    });
  }, []);

  function setField(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    if (!form.start_date || !form.end_date || !form.representative_name || !form.tour_type_id) {
      toast.error("Please fill in all required fields");
      return;
    }
    setSaving(true);

    const payload = {
      start_date: form.start_date,
      end_date: form.end_date,
      representative_name: form.representative_name,
      representative_contact: form.representative_contact || null,
      special_notes: form.special_notes || null,
      group_id: form.group_id || null,
      tour_type_id: form.tour_type_id,
      is_custom: form.is_custom,
    };

    let bookingId = booking?.id;

    if (isNew) {
      // Generate booking number: BK-yyMMdd-XXX using tour start date
      const sd = new Date(form.start_date);
      const prefix = `BK-${String(sd.getFullYear()).slice(2)}${String(sd.getMonth() + 1).padStart(2, "0")}${String(sd.getDate()).padStart(2, "0")}`;
      const { count } = await supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .like("booking_number", `${prefix}%`);
      const seq = String((count || 0) + 1).padStart(3, "0");
      const booking_number = `${prefix}-${seq}`;

      const { data, error } = await supabase
        .from("bookings")
        .insert({ ...payload, booking_number })
        .select("id")
        .single();
      if (error) {
        toast.error(error.message);
        setSaving(false);
        return;
      }
      bookingId = data.id;
    } else {
      const { error } = await supabase
        .from("bookings")
        .update(payload)
        .eq("id", bookingId);
      if (error) {
        toast.error(error.message);
        setSaving(false);
        return;
      }
    }

    // Sync guide assignments
    await supabase.from("booking_guides").delete().eq("booking_id", bookingId!);
    const guideRows = [
      ...selectedGuides.map((gid) => ({ booking_id: bookingId!, guide_id: gid, role: "guide" })),
      ...selectedHelpers.map((gid) => ({ booking_id: bookingId!, guide_id: gid, role: "helper" })),
    ];
    if (guideRows.length > 0) {
      await supabase.from("booking_guides").insert(guideRows);
    }

    // Re-fetch full booking
    const { data: full } = await supabase
      .from("bookings")
      .select(
        "*, tour_types(id, code, name), groups(id, group_number), booking_guides(id, guide_id, role, guides(id, name, calendar_color))"
      )
      .eq("id", bookingId!)
      .single();

    toast.success(isNew ? "Booking created" : "Booking updated");
    onSaved(full as unknown as BookingData);
    setSaving(false);
  }

  const guideOptions = guides.filter((g) => g.role === "guide");
  const helperOptions = guides.filter((g) => g.role === "helper");

  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white p-5 shadow-sm shadow-black/[0.03]">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">Start Date *</Label>
          <Input type="date" value={form.start_date} onChange={(e) => setField("start_date", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">End Date *</Label>
          <Input type="date" value={form.end_date} onChange={(e) => setField("end_date", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">Tour Type *</Label>
          <Select
            value={optionsLoaded ? form.tour_type_id : undefined}
            onValueChange={(v) => setField("tour_type_id", v ?? "")}
          >
            <SelectTrigger><SelectValue placeholder={optionsLoaded ? "Select..." : "Loading..."} /></SelectTrigger>
            <SelectContent>
              {tourTypes.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.code} - {t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">Representative Name *</Label>
          <Input value={form.representative_name} onChange={(e) => setField("representative_name", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">Contact Info</Label>
          <Input value={form.representative_contact} onChange={(e) => setField("representative_contact", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">Group (Merged)</Label>
          <Select
            value={optionsLoaded ? (form.group_id || "__none__") : undefined}
            onValueChange={(v) => setField("group_id", v === "__none__" ? "" : (v ?? ""))}
          >
            <SelectTrigger><SelectValue placeholder={optionsLoaded ? "None (standalone)" : "Loading..."} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">None (standalone)</SelectItem>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>{g.group_number}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">Custom Group</Label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_custom}
              onChange={(e) => setForm((prev) => ({ ...prev, is_custom: e.target.checked }))}
              className="h-4 w-4 rounded border-[#d1d5db] text-[#74a2b4] focus:ring-[#74a2b4]"
            />
            <span className="text-sm text-[#6b7280]">Mark as custom / private group</span>
          </label>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">Guides</Label>
          <div className="flex flex-wrap gap-1.5">
            {guideOptions.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() =>
                  setSelectedGuides((prev) =>
                    prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev, g.id]
                  )
                }
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedGuides.includes(g.id)
                    ? "border-[#74a2b4] bg-[#74a2b4]/10 text-[#74a2b4]"
                    : "border-[#e5e7eb] text-[#6b7280] hover:border-[#74a2b4]/50"
                }`}
              >
                <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: g.calendar_color }} />
                {g.name}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-[#6b7280]">Helpers</Label>
          <div className="flex flex-wrap gap-1.5">
            {helperOptions.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() =>
                  setSelectedHelpers((prev) =>
                    prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev, g.id]
                  )
                }
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedHelpers.includes(g.id)
                    ? "border-[#74a2b4] bg-[#74a2b4]/10 text-[#74a2b4]"
                    : "border-[#e5e7eb] text-[#6b7280] hover:border-[#74a2b4]/50"
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5 lg:col-span-3">
          <Label className="text-xs font-medium text-[#6b7280]">Special Notes</Label>
          <Textarea value={form.special_notes} onChange={(e) => setField("special_notes", e.target.value)} rows={2} />
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-[#74a2b4] px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#628d9e] disabled:opacity-50"
        >
          {saving ? "Saving..." : isNew ? "Create Booking" : "Save Changes"}
        </button>
      </div>
    </div>
  );
}
