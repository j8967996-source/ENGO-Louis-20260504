"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { GuestsSection } from "./sections/guests-section";
import { FlightsSection } from "./sections/flights-section";
import { HotelSection } from "./sections/hotel-section";
import { ItemsSection } from "./sections/items-section";
import type { BookingData } from "@/app/(app)/bookings/[id]/page";

interface Props {
  booking: BookingData;
  onRefresh: () => void;
}

export function OrdersTab({ booking, onRefresh }: Props) {
  const supabase = createClient();
  const [groupDates, setGroupDates] = useState<{ start_date: string; end_date: string } | null>(null);

  useEffect(() => {
    if (booking.group_id) {
      supabase
        .from("groups")
        .select("start_date, end_date")
        .eq("id", booking.group_id)
        .single()
        .then(({ data }) => {
          if (data) setGroupDates(data);
        });
    }
  }, [booking.group_id]);

  return (
    <div className="space-y-6">
      <GuestsSection bookingId={booking.id} />
      <FlightsSection
        bookingId={booking.id}
        startDate={booking.start_date}
        endDate={booking.end_date}
        groupStartDate={groupDates?.start_date}
        groupEndDate={groupDates?.end_date}
      />
      <HotelSection bookingId={booking.id} />
      <ItemsSection booking={booking} />
    </div>
  );
}
