import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { createServiceClient } from "@/lib/supabase/server";
import fs from "fs";
import path from "path";

// Canva canvas: 794 × 1123 px → PDF A4: 595 × 842 pt
const SX = 595 / 794;
const SY = 842 / 1123;
const PH = 842;

// Canva top-left → PDF bottom-left
function px(cx: number) { return cx * SX; }
function py(cy: number, ch = 0) { return PH - (cy + ch) * SY; }

function ascii(t: string) { return t.replace(/[^\x00-\x7F]/g, "").trim(); }
function fmt(n: number) {
  return "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDate(d: string | Date) {
  return new Date(d).toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" });
}

const BLUE = rgb(107/255, 154/255, 176/255); // #6b9ab0
const DARK = rgb(26/255,  26/255,  46/255);  // #1a1a2e
const GRAY = rgb(107/255, 114/255, 128/255);
const WHITE = rgb(1, 1, 1);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const type     = request.nextUrl.searchParams.get("type") || "invoice";
  const download = request.nextUrl.searchParams.get("download") === "1";
  const { bookingId } = await params;

  const supabase = await createServiceClient();

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, booking_number, representative_name, representative_contact, start_date, end_date")
    .eq("id", bookingId)
    .single();

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const { data: rawItems } = await supabase
    .from("order_items")
    .select("*, service_items(name, unit_type, category)")
    .eq("booking_id", bookingId)
    .gt("unit_price", 0)
    .order("service_date");

  const items    = rawItems || [];
  const subtotal = items.reduce((s: number, i: any) => s + Number(i.total_price), 0);
  const total    = subtotal;

  // Load Canva template
  const tplPath  = path.join(process.cwd(), "public", "invoice-template.pdf");
  const tplBytes = fs.readFileSync(tplPath);
  const pdfDoc   = await PDFDocument.load(tplBytes);

  const hv  = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const hvB = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageIndex = type === "confirmation" ? 1 : 0;
  const page = pdfDoc.getPages()[pageIndex];

  const today   = new Date();
  const dueDate = new Date(today);
  dueDate.setDate(dueDate.getDate() + 10);
  const name = ascii(booking.representative_contact || booking.representative_name) || "Guest";

  // ── Helpers ──────────────────────────────────────────────────────────────

  function text(
    str: string,
    cx: number, cy: number, cw: number, ch: number,
    opts: { font?: typeof hv; size?: number; color?: typeof DARK; align?: "left" | "right" | "center" } = {}
  ) {
    const s = ascii(str);
    if (!s) return;
    const font  = opts.font  || hv;
    const size  = opts.size  || 8.5;
    const color = opts.color || DARK;

    const boxX = px(cx);
    const boxW = cw * SX;
    const boxY = py(cy, ch);
    const boxH = ch * SY;

    let x = boxX;
    const tw = font.widthOfTextAtSize(s, size);
    if      (opts.align === "right")  x = boxX + boxW - tw;
    else if (opts.align === "center") x = boxX + (boxW - tw) / 2;

    // baseline: ~30% up from box bottom
    const y = boxY + boxH * 0.28;
    page.drawText(s, { x, y, size, font, color });
  }

  // ── Page-specific coordinates (from Canva API) ────────────────────────────
  //
  //  All Canva px values below are (top, left, width, height)
  //
  //  Table (both pages): left=73.29, top=337.70, w=471.05
  //  Row height = total height / 10
  //    Invoice:      h=472.81 → rowH=47.28
  //    Confirmation: h=483.69 → rowH=48.37
  //
  //  Table column layout (visual estimate from template):
  //    ITEM   left=73.29  w≈255
  //    PRICE  left=328    w≈65   (right-aligned)
  //    QTY    left=393    w≈50   (center)
  //    AMOUNT left=443    w≈101  (right-aligned)
  //
  //    Confirmation columns:
  //    DATE   left=73.29  w≈120
  //    ITEM   left=193    w≈266
  //    PAX    left=459    w≈85   (center)

  const TL = 73.29;   // table left
  const TT = 337.70;  // table top (both pages)
  const TW = 471.05;  // table width

  if (type === "invoice") {
    const RH = 472.81 / 10; // ≈47.28 per row

    // "Number: " label is on template at left=83.15 → value goes after it
    text(booking.booking_number, 138, 284, 145, 15, { font: hvB, size: 8.5 });
    // "Date: " label is on template at left=224.04 → value goes after it
    text(fmtDate(today), 258, 284, 140, 15, { font: hvB, size: 8.5 });

    // "Invoice to:" label at top=337.70 h=37.07 → name goes below at ≈374
    text(name, 610, 376, 108, 22, { font: hvB, size: 9, color: WHITE });

    // "Due Date: " label at top=524.18 h=33.33 → date goes below at ≈557
    text(fmtDate(dueDate), 613, 558, 107, 22, { font: hvB, size: 9, color: WHITE });

    // Table rows (rows 2–7 = data, row 8 = subtotal, row 10 = total)
    for (let i = 0; i < Math.min(items.length, 6); i++) {
      const item    = items[i] as any;
      const rowTop  = TT + RH * (i + 1);
      const itemName = `${item.service_items?.category ? item.service_items.category + " · " : ""}${item.service_items?.name || ""}`;

      text(itemName,              TL + 3,  rowTop + 4,  250, RH * 0.55, { font: hvB, size: 8 });
      text(fmtDate(item.service_date), TL + 3, rowTop + 24, 250, RH * 0.4,  { size: 7.5, color: GRAY });
      text(fmt(item.unit_price),  328,     rowTop + 14, 65,  RH * 0.5,  { align: "right" });
      text(String(item.quantity), 393,     rowTop + 14, 50,  RH * 0.5,  { align: "center" });
      text(fmt(item.total_price), 443,     rowTop + 14, TW - (443 - TL), RH * 0.5, { align: "right" });
    }

    // If items exceed 6, show overflow note in last row
    if (items.length > 6) {
      const overflowTop = TT + RH * 6;
      text(`+ ${items.length - 6} more item(s) not shown`, TL + 3, overflowTop + 14, 250, RH * 0.5, { size: 7.5, color: GRAY });
    }

    // Subtotal row 8
    const stTop = TT + RH * 7;
    text(fmt(subtotal), 443, stTop + 14, TW - (443 - TL), RH * 0.5, { align: "right", font: hvB });

    // Total row 10
    const ttTop = TT + RH * 9;
    text(fmt(total), 443, ttTop + 14, TW - (443 - TL), RH * 0.5, { align: "right", font: hvB, size: 9 });

  } else {
    // ── Booking Confirmation ─────────────────────────────────────────────
    const RH = 483.69 / 10; // ≈48.37 per row

    // "Number: " label on template at left=83.15 → value after
    text(booking.booking_number, 138, 292, 145, 15, { font: hvB, size: 8.5 });
    // "Date: " label on template at left=308.51 → value after
    text(fmtDate(today), 344, 292, 140, 15, { font: hvB, size: 8.5 });

    // Sidebar name + due date
    text(name, 610, 376, 108, 22, { font: hvB, size: 9, color: WHITE });
    text(fmtDate(dueDate), 613, 558, 107, 22, { font: hvB, size: 9, color: WHITE });

    // Confirmation table columns: Date(120) | Item(flex) | Pax(85)
    for (let i = 0; i < Math.min(items.length, 8); i++) {
      const item    = items[i] as any;
      const rowTop  = TT + RH * (i + 1);
      const itemName = `${item.service_items?.category ? item.service_items.category + " · " : ""}${item.service_items?.name || ""}`;

      text(fmtDate(item.service_date), TL + 3, rowTop + 14, 117, RH * 0.5, { size: 8.5 });
      text(itemName,                    193,    rowTop + 14, 266, RH * 0.5, { font: hvB, size: 8.5 });
      text(String(item.quantity),       459,    rowTop + 14, 85,  RH * 0.5, { align: "center" });
    }

    // Subtotal / Total (right side)
    const stTop = TT + RH * 8; // row 9 in confirmation
    const ttTop = TT + RH * 9; // row 10
    text(fmt(subtotal), 443, stTop + 14, TW - (443 - TL), RH * 0.5, { align: "right", font: hvB });
    text(fmt(total),    443, ttTop + 14, TW - (443 - TL), RH * 0.5, { align: "right", font: hvB, size: 9 });
  }

  const pdfBytes = await pdfDoc.save();
  const filename = type === "confirmation"
    ? `confirmation-${booking.booking_number}.pdf`
    : `invoice-${booking.booking_number}.pdf`;

  return new NextResponse(pdfBytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
    },
  });
}
