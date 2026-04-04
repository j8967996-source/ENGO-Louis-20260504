"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import type { BookingData } from "@/app/(app)/bookings/[id]/page";

interface OrderItem {
  id: string;
  service_item_id: string;
  service_date: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  is_template_item: boolean;
  notes: string | null;
  service_items: { code: string; name: string; color: string; unit_type: string } | null;
}

interface ServiceItem {
  id: string;
  code: string;
  name: string;
  color: string;
  unit_type: string;
  category: string | null;
  subcategory: string | null;
}

export function ItemsSection({ booking }: { booking: BookingData }) {
  const supabase = createClient();
  const [items, setItems] = useState<OrderItem[]>([]);
  const [serviceItems, setServiceItems] = useState<ServiceItem[]>([]);
  const [serviceItemsLoaded, setServiceItemsLoaded] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<OrderItem> | null>(null);
  const [saving, setSaving] = useState(false);
  const [templateLoaded, setTemplateLoaded] = useState(false);

  const fetchItems = useCallback(async () => {
    const { data } = await supabase
      .from("order_items")
      .select("*, service_items(code, name, color, unit_type)")
      .eq("booking_id", booking.id)
      .order("service_date")
      .order("created_at");
    setItems((data as unknown as OrderItem[]) || []);
  }, [booking.id]);

  useEffect(() => {
    fetchItems();
    supabase.from("service_items").select("id, code, name, color, unit_type, category, subcategory").eq("active", true).order("category").order("subcategory").order("code")
      .then(({ data }) => { setServiceItems(data || []); setServiceItemsLoaded(true); });
  }, [fetchItems]);

  // Load template items if none exist yet
  useEffect(() => {
    if (items.length === 0 && !templateLoaded && booking.tour_type_id) {
      loadTemplate();
    }
  }, [items.length, templateLoaded, booking.tour_type_id]);

  async function loadTemplate() {
    setTemplateLoaded(true);
    const { data: templates } = await supabase
      .from("tour_type_templates")
      .select("*, service_items(id, code, name, color, unit_type)")
      .eq("tour_type_id", booking.tour_type_id)
      .order("sort_order")
      .order("day_number");

    if (!templates || templates.length === 0) return;

    const [sy, sm, sd] = booking.start_date.split("-").map(Number);
    const rows = templates.map((t: any) => {
      const itemDate = new Date(sy, sm - 1, sd);
      if (t.day_number) itemDate.setDate(itemDate.getDate() + t.day_number - 1);
      const dateStr = itemDate.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

      return {
        booking_id: booking.id,
        service_item_id: t.service_item_id,
        service_date: dateStr,
        quantity: t.quantity_ratio,
        unit_price: 0, // Will be resolved by pricing lookup
        total_price: 0,
        is_template_item: true,
      };
    });

    // Lookup prices for each item
    for (const row of rows) {
      const { data: prices } = await supabase
        .from("service_item_prices")
        .select("unit_price")
        .eq("service_item_id", row.service_item_id)
        .eq("tour_type_id", booking.tour_type_id)
        .lte("effective_from", row.service_date)
        .gte("effective_to", row.service_date)
        .order("tier_min")
        .limit(1);
      if (prices && prices.length > 0) {
        row.unit_price = prices[0].unit_price;
        row.total_price = row.quantity * row.unit_price;
      }
    }

    const { error } = await supabase.from("order_items").insert(rows);
    if (error) console.error("Template load error:", error);
    else fetchItems();
  }

  function openAdd() {
    setEditing({ quantity: 1, unit_price: 0, total_price: 0, is_template_item: false });
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!editing?.service_item_id || !editing?.service_date) {
      toast.error("Service item and date are required"); return;
    }
    setSaving(true);
    const total = (editing.quantity || 1) * (editing.unit_price || 0);
    const { id, service_items, ...payload } = editing as any;
    payload.total_price = total;

    let error;
    if (id) {
      ({ error } = await supabase.from("order_items").update(payload).eq("id", id));
    } else {
      ({ error } = await supabase.from("order_items").insert({ ...payload, booking_id: booking.id }));
    }
    if (error) toast.error(error.message);
    else { toast.success("Saved"); setDialogOpen(false); fetchItems(); }
    setSaving(false);
  }

  async function handleDelete(item: OrderItem) {
    if (item.is_template_item) { toast.error("Cannot delete template items"); return; }
    if (!confirm("Delete this item?")) return;
    await supabase.from("order_items").delete().eq("id", item.id);
    fetchItems();
  }

  // Auto-resolve price when service item changes
  async function resolvePrice(serviceItemId: string, date: string) {
    const { data: prices } = await supabase
      .from("service_item_prices")
      .select("unit_price")
      .eq("service_item_id", serviceItemId)
      .eq("tour_type_id", booking.tour_type_id)
      .lte("effective_from", date)
      .gte("effective_to", date)
      .order("tier_min")
      .limit(1);
    return prices?.[0]?.unit_price || 0;
  }

  const grandTotal = items.reduce((sum, i) => sum + Number(i.total_price), 0);

  // Group by date for display
  const dateGroups = items.reduce((acc, item) => {
    const d = item.service_date;
    if (!acc[d]) acc[d] = [];
    acc[d].push(item);
    return acc;
  }, {} as Record<string, OrderItem[]>);

  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
      <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-3">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-[#111827]">Items</h3>
          <span className="text-xs text-[#6b7280]">
            Total: <span className="font-semibold text-[#111827]">{grandTotal.toLocaleString()}</span>
          </span>
        </div>
        <button onClick={openAdd} className="rounded-md bg-[#74a2b4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#628d9e]">
          + Add Item
        </button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Service</TableHead>
            <TableHead>Qty</TableHead>
            <TableHead className="text-right">Unit Price</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead>Notes</TableHead>
            <TableHead className="w-[80px]" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 ? (
            <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No items</TableCell></TableRow>
          ) : Object.entries(dateGroups).sort(([a], [b]) => a.localeCompare(b)).map(([date, dayItems]) => (
            dayItems.map((item, idx) => (
              <TableRow key={item.id}>
                {idx === 0 && (
                  <TableCell rowSpan={dayItems.length} className="border-r border-[#f3f4f6] align-top text-xs font-medium text-[#6b7280]">
                    {date}
                  </TableCell>
                )}
                <TableCell>
                  <span className="flex items-center gap-2">
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.service_items?.color || "#6B7280" }} />
                    <span className="text-sm">{item.service_items?.code} - {item.service_items?.name}</span>
                    {item.is_template_item && <span className="rounded bg-[#f3f4f6] px-1.5 py-0.5 text-[10px] text-[#9ca3af]">TPL</span>}
                  </span>
                </TableCell>
                <TableCell className="text-sm">{item.quantity} {item.service_items?.unit_type}</TableCell>
                <TableCell className="text-right text-sm">{Number(item.unit_price).toLocaleString()}</TableCell>
                <TableCell className="text-right text-sm font-medium">{Number(item.total_price).toLocaleString()}</TableCell>
                <TableCell className="max-w-[120px] truncate text-xs text-[#6b7280]">{item.notes || ""}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <button onClick={() => { setEditing({ ...item }); setDialogOpen(true); }}
                      className="text-xs text-[#74a2b4] hover:underline">
                      {item.is_template_item ? "View" : "Edit"}
                    </button>
                    {!item.is_template_item && (
                      <button onClick={() => handleDelete(item)} className="text-xs text-red-500 hover:underline">Del</button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          ))}
        </TableBody>
      </Table>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{(editing as any)?.id ? "Edit Item" : "Add Item"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <Label>Service Item *</Label>
                <Select
                  value={serviceItemsLoaded ? (editing.service_item_id || undefined) : undefined}
                  onValueChange={async (v) => {
                    if (!v) return;
                    const price = editing.service_date ? await resolvePrice(v, editing.service_date) : 0;
                    setEditing((p) => p ? { ...p, service_item_id: v, unit_price: price, total_price: (p.quantity || 1) * price } : p);
                  }}
                  disabled={editing.is_template_item}
                >
                  <SelectTrigger><SelectValue placeholder={serviceItemsLoaded ? "Select..." : "Loading..."} /></SelectTrigger>
                  <SelectContent>
                    {(() => {
                      const groups: Record<string, ServiceItem[]> = {};
                      serviceItems.forEach((s) => {
                        const cat = s.category || "Other";
                        if (!groups[cat]) groups[cat] = [];
                        groups[cat].push(s);
                      });
                      const cats = Object.keys(groups);
                      if (cats.length <= 1 && cats[0] === "Other") {
                        return serviceItems.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            <span className="flex items-center gap-2">
                              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                              {s.code} - {s.name} ({s.unit_type})
                            </span>
                          </SelectItem>
                        ));
                      }
                      return cats.map((cat) => (
                        <div key={cat}>
                          <div className="px-2 py-1.5 text-xs font-semibold text-[#9ca3af] uppercase tracking-wide">{cat}</div>
                          {groups[cat].map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              <span className="flex items-center gap-2">
                                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                                {s.subcategory ? `[${s.subcategory}] ` : ""}{s.code} - {s.name} ({s.unit_type})
                              </span>
                            </SelectItem>
                          ))}
                        </div>
                      ));
                    })()}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Date *</Label>
                  <Input
                    type="date"
                    value={editing.service_date || ""}
                    onChange={async (e) => {
                      const d = e.target.value;
                      const price = editing.service_item_id ? await resolvePrice(editing.service_item_id, d) : editing.unit_price || 0;
                      setEditing((p) => p ? { ...p, service_date: d, unit_price: price, total_price: (p.quantity || 1) * price } : p);
                    }}
                    disabled={editing.is_template_item}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Quantity</Label>
                  <Input
                    type="number" step="0.1" min={0.1}
                    value={editing.quantity ?? 1}
                    onChange={(e) => {
                      const q = parseFloat(e.target.value) || 1;
                      setEditing((p) => p ? { ...p, quantity: q, total_price: q * (p.unit_price || 0) } : p);
                    }}
                    disabled={editing.is_template_item}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Unit Price</Label>
                  <Input
                    type="number" step="0.01"
                    value={editing.unit_price ?? 0}
                    onChange={(e) => {
                      const p = parseFloat(e.target.value) || 0;
                      setEditing((prev) => prev ? { ...prev, unit_price: p, total_price: (prev.quantity || 1) * p } : prev);
                    }}
                    disabled={editing.is_template_item}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Total</Label>
                  <Input type="number" value={editing.total_price ?? 0} disabled className="bg-[#f9fafb]" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Input value={editing.notes || ""} onChange={(e) => setEditing((p) => p ? { ...p, notes: e.target.value } : p)} placeholder="e.g. Weather cancelled, Guest opted out" />
              </div>
            </div>
          )}
          <DialogFooter>
            <button onClick={() => setDialogOpen(false)} className="rounded-md border border-[#e5e7eb] px-4 py-2 text-sm hover:bg-[#f3f4f6]">Cancel</button>
            {!editing?.is_template_item && (
              <button onClick={handleSave} disabled={saving} className="rounded-md bg-[#74a2b4] px-4 py-2 text-sm font-medium text-white hover:bg-[#628d9e] disabled:opacity-50">
                {saving ? "Saving..." : "Save"}
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
