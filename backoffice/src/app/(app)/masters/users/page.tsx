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
import { Badge } from "@/components/ui/badge";

interface BackofficeUser {
  id: string;
  username: string;
  display_name: string;
  role: string;
  active: boolean;
}

export default function UsersPage() {
  return (
    <CrudPage<BackofficeUser>
      title="Backoffice Users"
      table="backoffice_users"
      columns={[
        { key: "username", label: "Username (Acumatica)" },
        { key: "display_name", label: "Display Name" },
        {
          key: "role",
          label: "Role",
          render: (r) => (
            <Badge variant={r.role === "admin" ? "default" : "secondary"}>
              {r.role}
            </Badge>
          ),
        },
      ]}
      defaultValues={{ role: "user", active: true }}
      orderBy={{ column: "username", ascending: true }}
      renderForm={(data, onChange) => (
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Username (must match Acumatica login)</Label>
            <Input
              value={data.username || ""}
              onChange={(e) => onChange("username", e.target.value)}
              placeholder="e.g. john.doe"
            />
          </div>
          <div className="space-y-2">
            <Label>Display Name</Label>
            <Input
              value={data.display_name || ""}
              onChange={(e) => onChange("display_name", e.target.value)}
              placeholder="e.g. John Doe"
            />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select
              value={data.role || "user"}
              onValueChange={(v) => onChange("role", v ?? "user")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="user">User</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    />
  );
}
