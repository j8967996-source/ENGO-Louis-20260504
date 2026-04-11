import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const { booking_id } = await req.json();
  if (!booking_id) {
    return NextResponse.json({ error: "Missing booking_id" }, { status: 400 });
  }

  // 1. Read booking + tour type
  const { data: booking, error: bErr } = await supabase
    .from("bookings")
    .select("*, tour_types(code, name)")
    .eq("id", booking_id)
    .single();

  if (bErr || !booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  if (!booking.line_user_id) {
    return NextResponse.json({ error: "This booking has no linked LINE user" }, { status: 400 });
  }

  // 2. Read order items
  const { data: items } = await supabase
    .from("order_items")
    .select("*, service_items(name, unit_type)")
    .eq("booking_id", booking_id)
    .gt("total_price", 0)
    .order("service_date", { ascending: true });

  // 3. Build quote message
  const tourName = booking.tour_types?.name || "行程";

  let msg = `✨ 您的行程報價已確認！\n\n`;
  msg += `📋 訂單編號：${booking.booking_number}\n`;
  msg += `🏝 行程：${tourName}\n`;
  msg += `📅 日期：${booking.start_date}`;
  if (booking.end_date && booking.end_date !== booking.start_date) msg += ` ~ ${booking.end_date}`;
  msg += `\n👤 代表人：${booking.representative_name}\n\n`;

  // Merge items by service name
  const serviceMap = new Map<string, { name: string; totalPrice: number }>();
  if (items) {
    for (const item of items) {
      const name = item.service_items?.name || "項目";
      if (serviceMap.has(name)) {
        serviceMap.get(name)!.totalPrice += Number(item.total_price);
      } else {
        serviceMap.set(name, { name, totalPrice: Number(item.total_price) });
      }
    }
  }

  msg += `--- 費用明細 ---\n`;
  for (const [, svc] of serviceMap) {
    msg += `・${svc.name}：PHP ${svc.totalPrice.toLocaleString()}\n`;
  }

  const grandTotal = Array.from(serviceMap.values()).reduce((sum, s) => sum + s.totalPrice, 0);
  msg += `\n💰 總計：PHP ${grandTotal.toLocaleString()}\n`;
  msg += `\n如有任何問題歡迎隨時詢問！\n確認行程後請回覆「確認」，我們會為您安排後續事宜 ✨`;

  // 4. Get LINE config
  const { data: config } = await supabase
    .from("ai_config")
    .select("line_channel_access_token")
    .limit(1)
    .single();

  if (!config?.line_channel_access_token) {
    return NextResponse.json({ error: "LINE config not found" }, { status: 500 });
  }

  // 5. Push LINE message
  const lineRes = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.line_channel_access_token}`,
    },
    body: JSON.stringify({
      to: booking.line_user_id,
      messages: [{ type: "text", text: msg }],
    }),
  });

  if (!lineRes.ok) {
    const err = await lineRes.text();
    console.error("[Send Quote] LINE API error:", err);
    return NextResponse.json({ error: "Failed to send LINE message" }, { status: 500 });
  }

  // 6. Update status to quoted
  await supabase.from("bookings").update({ status: "quoted" }).eq("id", booking_id);

  // 7. Save message to messages table
  await supabase.from("messages").insert({
    line_user_id: booking.line_user_id,
    role: "assistant",
    content: msg,
    tokens: 0,
  });

  return NextResponse.json({ success: true });
}
