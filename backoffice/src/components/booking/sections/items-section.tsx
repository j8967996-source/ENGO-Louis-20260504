"use client";

import { useEffect, useState, useCallback } from "react";
import { Trash2, Pencil, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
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
  const [activePax, setActivePax] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<OrderItem> | null>(null);
  const [saving, setSaving] = useState(false);
  const [fetchDone, setFetchDone] = useState(false);
  const [templateLoaded, setTemplateLoaded] = useState(false);

  // For the add/edit dialog — selected service item
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [serviceSearch, setServiceSearch] = useState("");

  const fetchItems = useCallback(async () => {
    const { data } = await supabase
      .from("order_items")
      .select("*, service_items(code, name, color, unit_type)")
      .eq("booking_id", booking.id)
      .order("service_date")
      .order("created_at");
    setItems((data as unknown as OrderItem[]) || []);
    setFetchDone(true);
  }, [booking.id]);

  useEffect(() => {
    fetchItems();
    supabase.from("service_items").select("id, code, name, color, unit_type, category, subcategory")
      .eq("active", true).order("category").order("subcategory").order("code")
      .then(({ data }) => setServiceItems(data || []));
    // Fetch active pax count
    supabase.from("guests").select("id").eq("booking_id", booking.id).eq("is_cancelled", false)
      .then(({ data }) => setActivePax(data?.length || 1));
  }, [fetchItems, booking.id]);

  // Load template only after initial fetch confirms 0 items
  useEffect(() => {
    if (fetchDone && !templateLoaded && items.length === 0 && booking.tour_type_id) {
      setTemplateLoaded(true);
      loadTemplate();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchDone, items.length]);

  async function loadTemplate() {
    const { data: templates } = await supabase
      .from("tour_type_templates")
      .select("*, service_items(id, code, name, color, unit_type)")
      .eq("tour_type_id", booking.tour_type_id)
      .order("sort_order").order("day_number");

    if (!templates || templates.length === 0) return;

    const paxCount = activePax || 1;
    const [sy, sm, sd] = booking.start_date.split("-").map(Number);
    const rows = templates.map((t: any) => {
      const itemDate = new Date(sy, sm - 1, sd);
      if (t.day_number) itemDate.setDate(itemDate.getDate() + t.day_number - 1);
      const dateStr = itemDate.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
      // pax items multiply by guest count; day items use ratio as-is
      const qty = t.service_items?.unit_type === "pax"
        ? t.quantity_ratio * paxCount
        : t.quantity_ratio;
      return {
        booking_id: booking.id,
        service_item_id: t.service_item_id,
        service_date: dateStr,
        quantity: qty,
        unit_price: 0,
        total_price: 0,
        is_template_item: true,
      };
    });

    // Lookup prices
    for (const row of rows) {
      const { data: prices } = await supabase
        .from("service_item_prices").select("unit_price")
        .eq("service_item_id", row.service_item_id)
        .eq("tour_type_id", booking.tour_type_id)
        .lte("effective_from", row.service_date)
        .gte("effective_to", row.service_date)
        .order("tier_min").limit(1);
      if (prices && prices.length > 0) {
        row.unit_price = prices[0].unit_price;
        row.total_price = row.quantity * row.unit_price;
      }
    }

    const { error } = await supabase.from("order_items").insert(rows);
    if (error) console.error("Template load error:", error);
    else fetchItems();
  }

  async function resolvePrice(serviceItemId: string, date: string) {
    const { data: prices } = await supabase
      .from("service_item_prices").select("unit_price")
      .eq("service_item_id", serviceItemId)
      .eq("tour_type_id", booking.tour_type_id)
      .lte("effective_from", date).gte("effective_to", date)
      .order("tier_min").limit(1);
    return prices?.[0]?.unit_price || 0;
  }

  function openAdd() {
    setSelectedService(null);
    setServiceSearch("");
    setEditing({
      service_date: booking.start_date,
      quantity: 1,
      unit_price: 0,
      total_price: 0,
      is_template_item: false,
    });
    setDialogOpen(true);
  }

  function openEdit(item: OrderItem) {
    setSelectedService(serviceItems.find(s => s.id === item.service_item_id) || null);
    setServiceSearch("");
    setEditing({ ...item });
    setDialogOpen(true);
  }

  async function handleSelectService(s: ServiceItem) {
    setSelectedService(s);
    const defaultQty = s.unit_type === "pax" ? activePax : 1;
    const date = editing?.service_date || booking.start_date;
    const price = date ? await resolvePrice(s.id, date) : 0;
    setEditing((p) => p ? {
      ...p,
      service_item_id: s.id,
      quantity: defaultQty,
      unit_price: price,
      total_price: defaultQty * price,
    } : p);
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
    if (!confirm("Delete this item?")) return;
    await supabase.from("order_items").delete().eq("id", item.id);
    fetchItems();
  }

  const grandTotal = items.reduce((sum, i) => sum + Number(i.total_price), 0);

  const dateGroups = items.reduce((acc, item) => {
    const d = item.service_date;
    if (!acc[d]) acc[d] = [];
    acc[d].push(item);
    return acc;
  }, {} as Record<string, OrderItem[]>);

  // Service item picker groups
  const filteredServices = serviceSearch
    ? serviceItems.filter(s =>
        `${s.code} ${s.name} ${s.category} ${s.subcategory}`.toLowerCase().includes(serviceSearch.toLowerCase())
      )
    : serviceItems;

  const serviceGroups = filteredServices.reduce((acc, s) => {
    const key = s.category || "Other";
    if (!acc[key]) acc[key] = [];
    acc[key].push(s);
    return acc;
  }, {} as Record<string, ServiceItem[]>);

  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
      <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-3">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-[#111827]">Items</h3>
          <span className="text-xs text-[#6b7280]">
            Total: <span className="font-semibold text-[#111827]">{grandTotal.toLocaleString()}</span>
          </span>
        </div>
        <button onClick={openAdd} className="flex items-center gap-1 rounded-md bg-[#74a2b4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#628d9e]">
          <Plus className="h-3.5 w-3.5" /> Add Item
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
          ) : Object.entries(dateGroups).sort(([a], [b]) => a.localeCompare(b)).map(([date, dayItems]) =>
            dayItems.map((item, idx) => (
              <TableRow key={item.id}>
                {idx === 0 && (
                  <TableCell rowSpan={dayItems.length} className="border-r border-[#f3f4f6] align-top text-xs font-medium text-[#6b7280]">
                    {date}
                  </TableCell>
                )}
                <TableCell>
                  <span className="flex items-center gap-2">
                    <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.service_items?.color || "#6B7280" }} />
                    <span className="text-sm">{item.service_items?.code} - {item.service_items?.name}</span>
                    {item.is_template_item && <span className="rounded bg-[#f3f4f6] px-1.5 py-0.5 text-[10px] text-[#9ca3af]">TPL</span>}
                  </span>
                </TableCell>
                <TableCell className="text-sm">{item.quantity} {item.service_items?.unit_type}</TableCell>
                <TableCell className="text-right text-sm">{Number(item.unit_price).toLocaleString()}</TableCell>
                <TableCell className="text-right text-sm font-medium">{Number(item.total_price).toLocaleString()}</TableCell>
                <TableCell className="max-w-[120px] truncate text-xs text-[#6b7280]">{item.notes || ""}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="sm" className="text-red-400 hover:text-red-600 hover:bg-red-50" onClick={() => handleDelete(item)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:!max-w-2xl">
          <DialogHeader>
            <DialogTitle>{(editing as any)?.id ? "Edit Item" : "Add Item"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-2 gap-4 py-1" style={{ maxHeight: "65vh", overflow: "hidden" }}>
              {/* Left: service picker */}
              <div className="flex flex-col gap-2 overflow-hidden">
                <Input
                  placeholder="Search service..."
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  className="h-8 text-sm"
                />
                <div className="overflow-y-auto rounded-md border text-sm" style={{ maxHeight: "calc(65vh - 80px)" }}>
                  {Object.entries(serviceGroups).map(([cat, services]) => (
                    <div key={cat}>
                      <div className="sticky top-0 bg-[#f9fafb] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#9ca3af]">{cat}</div>
                      {services.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSelectService(s)}
                          className={`flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[#f0f9ff] ${
                            selectedService?.id === s.id ? "bg-[#e0f2fe] font-medium" : ""
                          }`}
                        >
                          <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                          <span className="truncate">{s.code} - {s.name}</span>
                          <span className="ml-auto shrink-0 text-[10px] text-[#9ca3af]">{s.unit_type}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: form */}
              <div className="flex flex-col gap-3">
                {selectedService && (
                  <div className="flex items-center gap-2 rounded-lg bg-[#f0f9ff] px-3 py-2">
                    <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: selectedService.color }} />
                    <span className="text-sm font-medium">{selectedService.code} - {selectedService.name}</span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label className="text-xs">Date *</Label>
                  <Input
                    type="date"
                    value={editing.service_date || ""}
                    onChange={async (e) => {
                      const d = e.target.value;
                      const price = editing.service_item_id ? await resolvePrice(editing.service_item_id, d) : editing.unit_price || 0;
                      setEditing((p) => p ? { ...p, service_date: d, unit_price: price, total_price: (p.quantity || 1) * price } : p);
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Qty {selectedService && `(${selectedService.unit_type})`}</Label>
                    <Input
                      type="number" step="0.1" min={0.1}
                      value={editing.quantity ?? 1}
                      onChange={(e) => {
                        const q = parseFloat(e.target.value) || 1;
                        setEditing((p) => p ? { ...p, quantity: q, total_price: q * (p.unit_price || 0) } : p);
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Unit Price</Label>
                    <Input
                      type="number" step="0.01"
                      value={editing.unit_price ?? 0}
                      onChange={(e) => {
                        const p = parseFloat(e.target.value) || 0;
                        setEditing((prev) => prev ? { ...prev, unit_price: p, total_price: (prev.quantity || 1) * p } : prev);
                      }}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Total</Label>
                  <Input type="number" value={editing.total_price ?? 0} disabled className="bg-[#f9fafb]" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Notes</Label>
                  <Input
                    value={editing.notes || ""}
                    onChange={(e) => setEditing((p) => p ? { ...p, notes: e.target.value } : p)}
                    placeholder="e.g. Weather cancelled, guest opted out"
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <button onClick={() => setDialogOpen(false)} className="rounded-md border border-[#e5e7eb] px-4 py-2 text-sm hover:bg-[#f3f4f6]">Cancel</button>
            <button
              onClick={handleSave} disabled={saving || !editing?.service_item_id}
              className="rounded-md bg-[#74a2b4] px-4 py-2 text-sm font-medium text-white hover:bg-[#628d9e] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
