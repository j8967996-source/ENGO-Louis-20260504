"use client";

import { CrudPage } from "@/components/crud-page";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface TourType {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
}

export default function TourTypesPage() {
  return (
    <CrudPage<TourType>
      title="Tour Types"
      table="tour_types"
      columns={[
        { key: "code", label: "Code" },
        { key: "name", label: "Name" },
        { key: "description", label: "Description" },
      ]}
      defaultValues={{ active: true }}
      orderBy={{ column: "code", ascending: true }}
      renderForm={(data, onChange) => (
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Code</Label>
            <Input
              value={data.code || ""}
              onChange={(e) => onChange("code", e.target.value)}
              placeholder="e.g. CLASSIC"
            />
          </div>
          <div className="space-y-2">
            <Label>Name</Label>
            <Input
              value={data.name || ""}
              onChange={(e) => onChange("name", e.target.value)}
              placeholder="e.g. Classic Tour"
            />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea
              value={data.description || ""}
              onChange={(e) => onChange("description", e.target.value)}
              rows={3}
            />
          </div>
        </div>
      )}
    />
  );
}
