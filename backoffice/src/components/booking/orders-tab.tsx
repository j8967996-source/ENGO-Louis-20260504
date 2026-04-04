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
  return (
    <div className="space-y-6">
      <GuestsSection bookingId={booking.id} />
      <FlightsSection bookingId={booking.id} />
      <HotelSection bookingId={booking.id} />
      <ItemsSection booking={booking} />
    </div>
  );
}
