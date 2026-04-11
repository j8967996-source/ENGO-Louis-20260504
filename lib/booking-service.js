const { supabase } = require("./supabase");

/**
 * 建立草稿訂單（核心邏輯，可被 AI service 或 API route 直接呼叫）
 * @returns {{ success: boolean, booking_id?: string, booking_number?: string, error?: string }}
 */
async function createDraftBooking({
  line_user_id,
  tour_type_code,
  start_date,
  end_date,
  guest_count,
  representative_name,
  representative_contact,
  special_notes,
}) {
  if (!line_user_id || !tour_type_code || !start_date || !representative_name) {
    return { success: false, error: "Missing required fields" };
  }

  // 1. 找 tour_type
  const { data: tourType } = await supabase
    .from("tour_types")
    .select("id, code, name")
    .eq("code", tour_type_code)
    .eq("active", true)
    .single();

  if (!tourType) {
    return { success: false, error: `Tour type '${tour_type_code}' not found` };
  }

  // 2. 產生 booking number: BK-yyMMdd-XXX
  const dateStr = (start_date || new Date().toISOString().slice(0, 10))
    .replace(/-/g, "")
    .slice(2, 8);

  const { count } = await supabase
    .from("bookings")
    .select("*", { count: "exact", head: true })
    .like("booking_number", `BK-${dateStr}-%`);

  const seq = String((count || 0) + 1).padStart(3, "0");
  const bookingNumber = `BK-${dateStr}-${seq}`;

  // 3. 建立 draft booking
  const { data: booking, error: bookingErr } = await supabase
    .from("bookings")
    .insert({
      booking_number: bookingNumber,
      start_date,
      end_date: end_date || start_date,
      representative_name,
      representative_contact: representative_contact || null,
      special_notes: special_notes || null,
      tour_type_id: tourType.id,
      status: "draft",
      line_user_id,
      created_by: "AI Bot",
    })
    .select("id, booking_number")
    .single();

  if (bookingErr) {
    console.error("[Draft Booking] Insert error:", bookingErr);
    return { success: false, error: bookingErr.message };
  }

  // 4. 從 tour_type_templates 帶入預設 order_items
  const { data: templates } = await supabase
    .from("tour_type_templates")
    .select("*, service_items(id, code, name, unit_type)")
    .eq("tour_type_id", tourType.id);

  if (templates && templates.length > 0) {
    const paxCount = guest_count || 1;
    const dayCount = Math.max(1, Math.ceil(
      (new Date(end_date || start_date) - new Date(start_date)) / (1000 * 60 * 60 * 24)
    ) + 1);

    const itemRows = [];
    for (const tpl of templates) {
      const svc = tpl.service_items;
      if (!svc) continue;

      const qty = svc.unit_type === "pax"
        ? tpl.quantity_ratio * paxCount
        : tpl.quantity_ratio;

      const { data: priceRow } = await supabase
        .from("service_item_prices")
        .select("unit_price")
        .eq("service_item_id", svc.id)
        .eq("tour_type_id", tourType.id)
        .lte("effective_from", start_date)
        .gte("effective_to", start_date)
        .order("tier_min", { ascending: true })
        .limit(1)
        .single();

      const unitPrice = priceRow?.unit_price || 0;

      if (svc.unit_type === "day") {
        for (let d = 0; d < dayCount; d++) {
          const date = new Date(start_date);
          date.setDate(date.getDate() + d);
          itemRows.push({
            booking_id: booking.id,
            service_item_id: svc.id,
            service_date: date.toISOString().slice(0, 10),
            quantity: qty,
            unit_price: unitPrice,
            total_price: qty * unitPrice,
            is_template_item: true,
          });
        }
      } else {
        itemRows.push({
          booking_id: booking.id,
          service_item_id: svc.id,
          service_date: start_date,
          quantity: qty,
          unit_price: unitPrice,
          total_price: qty * unitPrice,
          is_template_item: true,
        });
      }
    }

    if (itemRows.length > 0) {
      await supabase.from("order_items").insert(itemRows);
    }
  }

  return {
    success: true,
    booking_id: booking.id,
    booking_number: booking.booking_number,
  };
}

module.exports = { createDraftBooking };
