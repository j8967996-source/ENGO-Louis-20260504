import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function getSupabase() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

// GET /api/cloudbeds?action=getReservation&reservationId=xxx
// GET /api/cloudbeds?action=searchReservations&query=xxx
// GET /api/cloudbeds?action=getConfig
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");

  const supabase = getSupabase();

  // Fetch Cloudbeds config
  const { data: config } = await supabase
    .from("cloudbeds_config")
    .select("*")
    .eq("active", true)
    .limit(1)
    .single();

  if (action === "getConfig") {
    return NextResponse.json({
      configured: !!config,
      label: config?.label || null,
    });
  }

  if (!config) {
    return NextResponse.json(
      { error: "Cloudbeds not configured. Add API key in cloudbeds_config table." },
      { status: 400 }
    );
  }

  const baseUrl = config.base_url;
  const apiKey = config.api_key;
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  };

  try {
    if (action === "getReservation") {
      const reservationId = searchParams.get("reservationId");
      if (!reservationId) {
        return NextResponse.json({ error: "reservationId required" }, { status: 400 });
      }
      const res = await fetch(`${baseUrl}/getReservation?reservationID=${reservationId}`, { headers });
      const data = await res.json();
      if (!data.success) {
        return NextResponse.json({ error: data.message || "Failed to fetch reservation" }, { status: 400 });
      }
      return NextResponse.json(data.data);
    }

    if (action === "searchReservations") {
      const query = searchParams.get("query") || "";
      const checkInFrom = searchParams.get("checkInFrom") || "";
      const checkInTo = searchParams.get("checkInTo") || "";
      const params = new URLSearchParams();
      if (query) params.set("keyword", query);
      if (checkInFrom) params.set("checkInFrom", checkInFrom);
      if (checkInTo) params.set("checkInTo", checkInTo);
      params.set("resultsFrom", "0");
      params.set("resultsTo", "50");

      const res = await fetch(`${baseUrl}/getReservations?${params}`, { headers });
      const data = await res.json();
      if (!data.success) {
        return NextResponse.json({ error: data.message || "Search failed" }, { status: 400 });
      }
      return NextResponse.json(data.data || []);
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Cloudbeds API error" }, { status: 500 });
  }
}

// POST /api/cloudbeds  { action: "syncReservation", reservationId, bookingId, hotelReservationId }
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { action } = body;

  const supabase = getSupabase();

  const { data: config } = await supabase
    .from("cloudbeds_config")
    .select("*")
    .eq("active", true)
    .limit(1)
    .single();

  if (!config) {
    return NextResponse.json(
      { error: "Cloudbeds not configured" },
      { status: 400 }
    );
  }

  if (action === "syncReservation") {
    const { reservationId, hotelReservationId } = body;
    if (!reservationId || !hotelReservationId) {
      return NextResponse.json({ error: "reservationId and hotelReservationId required" }, { status: 400 });
    }

    try {
      const res = await fetch(
        `${config.base_url}/getReservation?reservationID=${reservationId}`,
        { headers: { Authorization: `Bearer ${config.api_key}`, Accept: "application/json" } }
      );
      const data = await res.json();

      if (!data.success) {
        return NextResponse.json({ error: data.message || "Sync failed" }, { status: 400 });
      }

      // Update the hotel_reservations record with fetched data
      const { error } = await supabase
        .from("hotel_reservations")
        .update({
          reservation_data: data.data,
          last_synced_at: new Date().toISOString(),
        })
        .eq("id", hotelReservationId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, data: data.data });
    } catch (err: any) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
  }

  if (action === "syncAll") {
    const { bookingId } = body;
    if (!bookingId) {
      return NextResponse.json({ error: "bookingId required" }, { status: 400 });
    }

    const { data: reservations } = await supabase
      .from("hotel_reservations")
      .select("id, cloudbed_reservation_id")
      .eq("booking_id", bookingId);

    if (!reservations || reservations.length === 0) {
      return NextResponse.json({ error: "No reservations to sync" }, { status: 400 });
    }

    const results = [];
    for (const r of reservations) {
      try {
        const res = await fetch(
          `${config.base_url}/getReservation?reservationID=${r.cloudbed_reservation_id}`,
          { headers: { Authorization: `Bearer ${config.api_key}`, Accept: "application/json" } }
        );
        const data = await res.json();

        if (data.success) {
          await supabase
            .from("hotel_reservations")
            .update({ reservation_data: data.data, last_synced_at: new Date().toISOString() })
            .eq("id", r.id);
          results.push({ id: r.id, success: true });
        } else {
          results.push({ id: r.id, success: false, error: data.message });
        }
      } catch (err: any) {
        results.push({ id: r.id, success: false, error: err.message });
      }
    }

    return NextResponse.json({ results });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
