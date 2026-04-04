"use client";

import { useEffect, useState } from "react";
import { CrudPage } from "@/components/crud-page";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";

interface TransactionCode {
  id: string;
  code: string;
  name: string;
}

interface ServiceItem {
  id: string;
  code: string;
  name: string;
  unit_type: string;
  transaction_code_id: string | null;
  transaction_codes: TransactionCode | null;
  color: string;
  active: boolean;
}

const UNIT_TYPES = [
  { value: "day", label: "Day" },
  { value: "pax", label: "Pax (person)" },
  { value: "round", label: "Round" },
];

const SERVICE_COLORS = [
  { label: "Gray", value: "#6B7280" },
  { label: "Blue", value: "#3B82F6" },
  { label: "Green", value: "#22C55E" },
  { label: "Amber", value: "#F59E0B" },
  { label: "Red", value: "#EF4444" },
  { label: "Purple", value: "#A855F7" },
  { label: "Teal", value: "#14B8A6" },
  { label: "Rose", value: "#F43F5E" },
];

function ServiceItemForm({
  data,
  onChange,
}: {
  data: Partial<ServiceItem>;
  onChange: (field: string, value: any) => void;
}) {
  const [txCodes, setTxCodes] = useState<TransactionCode[]>([]);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("transaction_codes")
      .select("id, code, name")
      .eq("active", true)
      .order("code")
      .then(({ data }) => setTxCodes(data || []));
  }, []);

  return (
    <div className="space-y-4 py-2">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Code</Label>
          <Input
            value={data.code || ""}
            onChange={(e) => onChange("code", e.target.value)}
            placeholder="e.g. HOTEL"
          />
        </div>
        <div className="space-y-2">
          <Label>Name</Label>
          <Input
            value={data.name || ""}
            onChange={(e) => onChange("name", e.target.value)}
            placeholder="e.g. Hotel Booking"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Unit Type</Label>
          <Select
            value={data.unit_type || "day"}
            onValueChange={(v) => onChange("unit_type", v)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {UNIT_TYPES.map((u) => (
                <SelectItem key={u.value} value={u.value}>
                  {u.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Transaction Code</Label>
          <Select
            value={data.transaction_code_id || ""}
            onValueChange={(v) => onChange("transaction_code_id", v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select..." />
            </SelectTrigger>
            <SelectContent>
              {txCodes.map((tc) => (
                <SelectItem key={tc.id} value={tc.id}>
                  {tc.code} - {tc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label>Display Color</Label>
        <div className="flex flex-wrap gap-2">
          {SERVICE_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`h-8 w-8 rounded-full border-2 ${
                data.color === c.value
                  ? "border-foreground"
                  : "border-transparent"
              }`}
              style={{ backgroundColor: c.value }}
              onClick={() => onChange("color", c.value)}
              title={c.label}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ServiceItemsPage() {
  return (
    <CrudPage<ServiceItem>
      title="Service Items"
      table="service_items"
      select="*, transaction_codes(id, code, name)"
      columns={[
        { key: "code", label: "Code" },
        { key: "name", label: "Name" },
        {
          key: "unit_type",
          label: "Unit",
          render: (r) =>
            UNIT_TYPES.find((u) => u.value === r.unit_type)?.label || r.unit_type,
        },
        {
          key: "transaction_code_id",
          label: "Transaction Code",
          render: (r) =>
            r.transaction_codes
              ? `${r.transaction_codes.code} - ${r.transaction_codes.name}`
              : "-",
        },
        {
          key: "color",
          label: "Color",
          render: (r) => (
            <span
              className="inline-block h-4 w-4 rounded-full border"
              style={{ backgroundColor: r.color }}
            />
          ),
        },
      ]}
      defaultValues={{ unit_type: "day", color: "#6B7280", active: true }}
      orderBy={{ column: "code", ascending: true }}
      renderForm={(data, onChange) => (
        <ServiceItemForm data={data} onChange={onChange} />
      )}
    />
  );
}
