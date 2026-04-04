import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function getSupabase() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

/**
 * Cloudbeds Webhook Endpoint
 *
 * Cloudbeds sends POST when a reservation is modified.
 * We detect room changes and:
 *   1. Update reservation_data in hotel_reservations
 *   2. Write a notification record
 *   3. Push a LINE message to the configured group
 *
 * Webhook payload from Cloudbeds (reservation/modified):
 * {
 *   "event": "reservation/modified",
 *   "propertyID": "...",
 *   "reservationID": "ABC123",
 *   "timestamp": "2026-04-04T12:00:00Z"
 * }
 */
export async function POST(request: NextRequest) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const event = body.event;
  const reservationID = body.reservationID || body.reservationId;

  // Only handle reservation/modified
  if (event !== "reservation/modified" || !reservationID) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const supabase = getSupabase();

  // Find matching hotel_reservation records
  const { data: hotelReservations } = await supabase
    .from("hotel_reservations")
    .select("id, booking_id, cloudbed_reservation_id, reservation_data")
    .eq("cloudbed_reservation_id", String(reservationID));

  if (!hotelReservations || hotelReservations.length === 0) {
    // Not tracked in our system, ignore
    return NextResponse.json({ ok: true, skipped: true, reason: "reservation not tracked" });
  }

  // Fetch Cloudbeds config for API key + LINE group
  const { data: config } = await supabase
    .from("cloudbeds_config")
    .select("*")
    .eq("active", true)
    .limit(1)
    .single();

  if (!config) {
    return NextResponse.json({ error: "Cloudbeds not configured" }, { status: 500 });
  }

  // Fetch latest reservation data from Cloudbeds
  let newData: any;
  try {
    const res = await fetch(
      `${config.base_url}/getReservation?reservationID=${reservationID}`,
      {
        headers: {
          Authorization: `Bearer ${config.api_key}`,
          Accept: "application/json",
        },
      }
    );
    const json = await res.json();
    if (!json.success) {
      return NextResponse.json({ error: json.message || "Failed to fetch" }, { status: 500 });
    }
    newData = json.data;
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }

  // Process each matching hotel_reservation
  for (const hr of hotelReservations) {
    const oldData = hr.reservation_data || {};

    // Detect room change
    const oldRoom = oldData.roomName || oldData.assignedRooms?.[0]?.roomName || null;
    const newRoom = newData.roomName || newData.assignedRooms?.[0]?.roomName || null;
    const oldRoomType = oldData.roomTypeName || oldData.assignedRooms?.[0]?.roomTypeName || null;
    const newRoomType = newData.roomTypeName || newData.assignedRooms?.[0]?.roomTypeName || null;

    const roomChanged = (oldRoom && newRoom && oldRoom !== newRoom) ||
                        (oldRoomType && newRoomType && oldRoomType !== newRoomType);

    // Update reservation_data
    await supabase
      .from("hotel_reservations")
      .update({
        reservation_data: newData,
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", hr.id);

    if (roomChanged) {
      // Get booking info for notification context
      const { data: booking } = await supabase
        .from("bookings")
        .select("booking_number, representative_name")
        .eq("id", hr.booking_id)
        .single();

      const bookingLabel = booking
        ? `${booking.booking_number} (${booking.representative_name})`
        : hr.booking_id;

      const title = "Room Change Detected";
      const message = `Reservation ${reservationID} — ${bookingLabel}\n`
        + `Room: ${oldRoom || "?"} → ${newRoom || "?"}\n`
        + `Type: ${oldRoomType || "?"} → ${newRoomType || "?"}`;

      // 1. Write notification
      await supabase.from("notifications").insert({
        type: "room_change",
        title,
        message,
        booking_id: hr.booking_id,
        hotel_reservation_id: hr.id,
        metadata: {
          old_room: oldRoom,
          new_room: newRoom,
          old_room_type: oldRoomType,
          new_room_type: newRoomType,
          reservation_id: reservationID,
        },
      });

      // 2. Push LINE message
      if (config.line_group_id) {
        await pushLineMessage(
          config.line_group_id,
          `🏨 換房通知\n\n`
            + `訂單: ${bookingLabel}\n`
            + `Cloudbeds ID: ${reservationID}\n`
            + `原房間: ${oldRoom || "?"} (${oldRoomType || "?"})\n`
            + `新房間: ${newRoom || "?"} (${newRoomType || "?"})\n`
            + `日期: ${newData.startDate || "?"} ~ ${newData.endDate || "?"}`
        );
      }
    }
  }

  return NextResponse.json({ ok: true, processed: hotelReservations.length });
}

/**
 * Push a text message to a LINE group using the Messaging API
 */
async function pushLineMessage(groupId: string, text: string) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) {
    console.error("LINE_CHANNEL_ACCESS_TOKEN not set, skipping LINE push");
    return;
  }

  try {
    const res = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to: groupId,
        messages: [{ type: "text", text }],
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("LINE push failed:", res.status, err);
    }
  } catch (err) {
    console.error("LINE push error:", err);
  }
}

// GET for health check / webhook verification
export async function GET() {
  return NextResponse.json({ status: "ok", endpoint: "cloudbeds-webhook" });
}
