const { supabase } = require("../lib/supabase");

/**
 * 確認報價並推送給 LINE 客人
 * POST /api/send-quote
 * Body: { booking_id }
 */
async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { booking_id } = req.body;
    if (!booking_id) {
      return res.status(400).json({ error: "Missing booking_id" });
    }

    // 1. 讀取 booking + order_items
    const { data: booking, error: bErr } = await supabase
      .from("bookings")
      .select("*, tour_types(code, name)")
      .eq("id", booking_id)
      .single();

    if (bErr || !booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    if (!booking.line_user_id) {
      return res.status(400).json({ error: "This booking has no linked LINE user" });
    }

    // 2. 讀取 order_items with service_items
    const { data: items } = await supabase
      .from("order_items")
      .select("*, service_items(name, unit_type)")
      .eq("booking_id", booking_id)
      .gt("total_price", 0)
      .order("service_date", { ascending: true });

    // 3. 組合報價訊息
    const tourName = booking.tour_types?.name || "行程";
    const startDate = booking.start_date;
    const endDate = booking.end_date;

    let msg = `✨ 您的行程報價已確認！\n\n`;
    msg += `📋 訂單編號：${booking.booking_number}\n`;
    msg += `🏝 行程：${tourName}\n`;
    msg += `📅 日期：${startDate}`;
    if (endDate && endDate !== startDate) msg += ` ~ ${endDate}`;
    msg += `\n👤 代表人：${booking.representative_name}\n`;
    msg += `\n`;

    // 合併相同 service 的項目
    const serviceMap = new Map();
    if (items) {
      for (const item of items) {
        const name = item.service_items?.name || "項目";
        const unitType = item.service_items?.unit_type || "";
        const key = name;
        if (serviceMap.has(key)) {
          const existing = serviceMap.get(key);
          existing.totalPrice += Number(item.total_price);
          existing.quantity += Number(item.quantity);
        } else {
          serviceMap.set(key, {
            name,
            unitType,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unit_price),
            totalPrice: Number(item.total_price),
          });
        }
      }
    }

    msg += `--- 費用明細 ---\n`;
    for (const [, svc] of serviceMap) {
      const unitLabel = svc.unitType === "pax" ? "人" : svc.unitType === "day" ? "天" : "趟";
      msg += `・${svc.name}：PHP ${svc.totalPrice.toLocaleString()}\n`;
    }

    const grandTotal = Array.from(serviceMap.values()).reduce((sum, s) => sum + s.totalPrice, 0);
    msg += `\n💰 總計：PHP ${grandTotal.toLocaleString()}\n`;
    msg += `\n如有任何問題歡迎隨時詢問！\n確認行程後請回覆「確認」，我們會為您安排後續事宜 ✨`;

    // 4. 讀取 LINE config
    const { data: config } = await supabase
      .from("ai_config")
      .select("line_channel_access_token")
      .limit(1)
      .single();

    if (!config?.line_channel_access_token) {
      return res.status(500).json({ error: "LINE config not found" });
    }

    // 5. 推送 LINE 訊息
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
      return res.status(500).json({ error: "Failed to send LINE message" });
    }

    // 6. 更新 booking 狀態為 quoted
    await supabase
      .from("bookings")
      .update({ status: "quoted" })
      .eq("id", booking_id);

    // 7. 存訊息到 messages 表
    await supabase.from("messages").insert({
      line_user_id: booking.line_user_id,
      role: "assistant",
      content: msg,
      tokens: 0,
      sender: "System",
    });

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error("[Send Quote] Error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}

module.exports = handler;
