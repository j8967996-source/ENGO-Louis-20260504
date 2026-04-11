import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

const BLUE = "#6b9ab0";
const BG = "#f2f1ed";
const DARK = "#1a1a2e";
const WHITE = "#ffffff";
const GRAY = "#6b7280";

const styles = StyleSheet.create({
  page: { flexDirection: "row", fontFamily: "Helvetica", fontSize: 9, backgroundColor: BG },

  // ── Right sidebar ──────────────────────────────────
  sidebar: { width: 175, backgroundColor: BLUE, flexDirection: "column", justifyContent: "space-between", paddingVertical: 30, paddingHorizontal: 20 },
  logoBox: { borderWidth: 1.5, borderColor: WHITE, padding: 6, flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  logoH: { fontSize: 18, fontFamily: "Helvetica-Bold", color: WHITE, lineHeight: 1 },
  logoText: { color: WHITE, fontSize: 7, fontFamily: "Helvetica-Bold", letterSpacing: 0.5, lineHeight: 1.4 },
  sideLabel: { fontSize: 8, color: "rgba(255,255,255,0.75)", marginBottom: 3 },
  sideValue: { fontSize: 11, fontFamily: "Helvetica-Bold", color: WHITE, marginBottom: 2 },
  sideSmall: { fontSize: 8.5, color: WHITE },
  thankYou: { fontSize: 10, fontFamily: "Helvetica-Bold", color: WHITE, lineHeight: 1.6 },

  // ── Main content ───────────────────────────────────
  main: { flex: 1, paddingTop: 30, paddingBottom: 30, paddingLeft: 32, paddingRight: 28 },

  // Address
  addressText: { fontSize: 8, color: BLUE, lineHeight: 1.6 },

  // Title
  invoiceTitle: { fontSize: 52, fontFamily: "Helvetica-Bold", color: DARK, marginTop: 18, marginBottom: 10, letterSpacing: -1 },

  // Number + Date row
  metaRow: { flexDirection: "row", gap: 40, marginBottom: 10 },
  metaText: { fontSize: 8.5, color: DARK },
  metaBold: { fontFamily: "Helvetica-Bold" },

  divider: { borderTopWidth: 1, borderTopColor: "#c5c3bb", marginBottom: 12 },

  // Table
  tableHeaderRow: { flexDirection: "row", paddingBottom: 5, borderBottomWidth: 1, borderBottomColor: "#c5c3bb" },
  thCell: { fontSize: 8, fontFamily: "Helvetica-Bold", color: BLUE, textTransform: "uppercase" },
  tableRow: { flexDirection: "row", paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: "#dddbd3" },
  tdCell: { fontSize: 8.5, color: DARK },
  tdSub: { fontSize: 7.5, color: GRAY, marginTop: 2 },

  colItem: { flex: 1 },
  colPrice: { width: 65, textAlign: "right" },
  colQty: { width: 45, textAlign: "center" },
  colAmount: { width: 65, textAlign: "right" },

  // Totals
  totalsSection: { marginTop: 12, alignItems: "flex-end", borderTopWidth: 1, borderTopColor: "#c5c3bb", paddingTop: 8 },
  totalRow: { flexDirection: "row", marginBottom: 4 },
  totalLabel: { width: 80, textAlign: "right", fontSize: 8.5, color: GRAY },
  totalValue: { width: 65, textAlign: "right", fontSize: 8.5, color: DARK },
  totalFinalLabel: { width: 80, textAlign: "right", fontSize: 10, fontFamily: "Helvetica-Bold", color: DARK },
  totalFinalValue: { width: 65, textAlign: "right", fontSize: 10, fontFamily: "Helvetica-Bold", color: DARK },

  // Payment + Bank
  paymentSection: { marginTop: 18 },
  paymentRow: { flexDirection: "row", marginBottom: 3 },
  payLabel: { width: 100, fontSize: 8.5, fontFamily: "Helvetica-Bold", color: DARK },
  payValue: { fontSize: 8.5, color: DARK },

  // Note
  noteSection: { marginTop: 14 },
  noteLabel: { fontSize: 8, fontFamily: "Helvetica-Bold", color: DARK, marginBottom: 3 },
  noteText: { fontSize: 8, color: GRAY, lineHeight: 1.5 },
});

function fmt(n: number) {
  return `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" });
}

interface OrderItem {
  service_items: { name: string; unit_type: string; category: string | null } | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  service_date: string;
}
interface BookingData {
  booking_number: string;
  representative_name: string;
  representative_contact: string | null;
  start_date: string;
  end_date: string;
}

export function InvoicePDF({ booking, items, discount = 0 }: { booking: BookingData; items: OrderItem[]; discount?: number }) {
  const subtotal = items.reduce((s, i) => s + Number(i.total_price), 0);
  const total = subtotal - discount;
  const today = new Date();
  const dueDate = new Date(today);
  dueDate.setDate(dueDate.getDate() + 10);

  return (
    <Document>
      <Page size="A4" style={styles.page}>

        {/* ── Main (left) ── */}
        <View style={styles.main}>
          {/* Address */}
          <Text style={styles.addressText}>CALLE AMBOY MALIGAYA POB. 5313{"\n"}EL NIDO PALAWAN PHILIPPINE{"\n"}600-410-547-00000{"\n"}www.elnidogotour.com</Text>

          {/* Title */}
          <Text style={styles.invoiceTitle}>INVOICE</Text>

          {/* Number + Date */}
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>Number: <Text style={styles.metaBold}>{booking.booking_number}</Text></Text>
            <Text style={styles.metaText}>Date: <Text style={styles.metaBold}>{fmtDate(today.toISOString())}</Text></Text>
          </View>

          <View style={styles.divider} />

          {/* Table header */}
          <View style={styles.tableHeaderRow}>
            <Text style={[styles.thCell, styles.colItem]}>ITEM</Text>
            <Text style={[styles.thCell, styles.colPrice]}>PRICE</Text>
            <Text style={[styles.thCell, styles.colQty]}>QTY</Text>
            <Text style={[styles.thCell, styles.colAmount]}>AMOUNT</Text>
          </View>

          {/* Rows */}
          {items.map((item, i) => (
            <View key={i} style={styles.tableRow}>
              <View style={styles.colItem}>
                <Text style={styles.tdCell}>
                  {item.service_items?.category ? `${item.service_items.category} · ` : ""}{item.service_items?.name}
                </Text>
                <Text style={styles.tdSub}>{fmtDate(item.service_date)}</Text>
              </View>
              <Text style={[styles.tdCell, styles.colPrice]}>{fmt(item.unit_price)}</Text>
              <Text style={[styles.tdCell, styles.colQty]}>{item.quantity} {item.service_items?.unit_type}</Text>
              <Text style={[styles.tdCell, styles.colAmount]}>{fmt(item.total_price)}</Text>
            </View>
          ))}

          {/* Totals */}
          <View style={styles.totalsSection}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Subtotal</Text>
              <Text style={styles.totalValue}>{fmt(subtotal)}</Text>
            </View>
            {discount > 0 && (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Discount</Text>
                <Text style={[styles.totalValue, { color: "#ef4444" }]}>-{fmt(discount)}</Text>
              </View>
            )}
            <View style={[styles.totalRow, { marginTop: 4 }]}>
              <Text style={styles.totalFinalLabel}>Total</Text>
              <Text style={styles.totalFinalValue}>{fmt(total)}</Text>
            </View>
          </View>

          {/* Payment + Bank */}
          <View style={styles.paymentSection}>
            <View style={styles.paymentRow}>
              <Text style={styles.payLabel}>Payment method</Text>
              <Text style={styles.payValue}>: Bank transfer</Text>
            </View>
            <View style={styles.paymentRow}>
              <Text style={styles.payLabel}>Bank</Text>
              <Text style={styles.payValue}>: Metropolitan</Text>
            </View>
            <View style={styles.paymentRow}>
              <Text style={styles.payLabel}>Account Name</Text>
              <Text style={styles.payValue}>: P4P Nacpan Holdings Corporation</Text>
            </View>
            <View style={styles.paymentRow}>
              <Text style={styles.payLabel}>Account Number</Text>
              <Text style={styles.payValue}>: 706-2-706-000105</Text>
            </View>
          </View>

          {/* Note */}
          <View style={styles.noteSection}>
            <Text style={styles.noteLabel}>Note:</Text>
            <Text style={styles.noteText}>Please send the payment confirmation to our email. If you have any questions regarding this invoice, feel free to contact us at elnidogotravel@gmail.com.</Text>
          </View>
        </View>

        {/* ── Sidebar (right) ── */}
        <View style={styles.sidebar}>
          {/* Logo */}
          <View>
            <View style={styles.logoBox}>
              <Text style={styles.logoH}>H</Text>
              <Text style={styles.logoText}>HOSPITALITY{"\n"}GROUP</Text>
            </View>
          </View>

          {/* Invoice to */}
          <View>
            <Text style={styles.sideLabel}>Invoice to:</Text>
            <Text style={styles.sideValue}>{booking.representative_name}</Text>
            {booking.representative_contact && (
              <Text style={styles.sideSmall}>{booking.representative_contact}</Text>
            )}
          </View>

          {/* Due date */}
          <View>
            <Text style={styles.sideLabel}>Due Date:</Text>
            <Text style={styles.sideValue}>{fmtDate(dueDate.toISOString())}</Text>
          </View>

          {/* Thank you */}
          <Text style={styles.thankYou}>Thank you for{"\n"}choosing{"\n"}ElnidoGo</Text>
        </View>

      </Page>
    </Document>
  );
}
