"use client";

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

interface Guide {
  id: string;
  name: string;
  role: string;
  calendar_color: string;
  phone: string | null;
  active: boolean;
}

const COLORS = [
  { label: "Blue", value: "#3B82F6" },
  { label: "Red", value: "#EF4444" },
  { label: "Green", value: "#22C55E" },
  { label: "Purple", value: "#A855F7" },
  { label: "Orange", value: "#F97316" },
  { label: "Pink", value: "#EC4899" },
  { label: "Teal", value: "#14B8A6" },
  { label: "Yellow", value: "#EAB308" },
  { label: "Indigo", value: "#6366F1" },
  { label: "Cyan", value: "#06B6D4" },
];

export default function GuidesPage() {
  return (
    <CrudPage<Guide>
      title="Guides"
      table="guides"
      columns={[
        { key: "name", label: "Name" },
        {
          key: "role",
          label: "Role",
          render: (r) => (r.role === "guide" ? "Guide" : "Helper"),
        },
        {
          key: "calendar_color",
          label: "Color",
          render: (r) => (
            <span className="flex items-center gap-2">
              <span
                className="inline-block h-4 w-4 rounded-full border"
                style={{ backgroundColor: r.calendar_color }}
              />
              {r.calendar_color}
            </span>
          ),
        },
        { key: "phone", label: "Phone" },
      ]}
      defaultValues={{ role: "guide", calendar_color: "#3B82F6", active: true }}
      orderBy={{ column: "name", ascending: true }}
      renderForm={(data, onChange) => (
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input
              value={data.name || ""}
              onChange={(e) => onChange("name", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select
              value={data.role || "guide"}
              onValueChange={(v) => onChange("role", v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="guide">Guide</SelectItem>
                <SelectItem value="helper">Helper</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Calendar Color</Label>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={`h-8 w-8 rounded-full border-2 ${
                    data.calendar_color === c.value
                      ? "border-foreground"
                      : "border-transparent"
                  }`}
                  style={{ backgroundColor: c.value }}
                  onClick={() => onChange("calendar_color", c.value)}
                  title={c.label}
                />
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Phone</Label>
            <Input
              value={data.phone || ""}
              onChange={(e) => onChange("phone", e.target.value)}
            />
          </div>
        </div>
      )}
    />
  );
}
