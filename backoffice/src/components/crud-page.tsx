"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
}

interface CrudPageProps<T extends { id: string }> {
  title: string;
  table: string;
  select?: string;
  columns: Column<T>[];
  renderForm: (
    data: Partial<T>,
    onChange: (field: string, value: any) => void
  ) => React.ReactNode;
  defaultValues?: Partial<T>;
  orderBy?: { column: string; ascending?: boolean };
}

export function CrudPage<T extends { id: string; active?: boolean }>({
  title,
  table,
  select = "*",
  columns,
  renderForm,
  defaultValues = {},
  orderBy = { column: "created_at", ascending: false },
}: CrudPageProps<T>) {
  const supabase = createClient();
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<T> | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from(table)
      .select(select)
      .order(orderBy.column, { ascending: orderBy.ascending ?? false });
    if (error) {
      toast.error("Failed to load data");
      console.error(error);
    } else {
      setRows((data as unknown as T[]) || []);
    }
    setLoading(false);
  }, [table, select, orderBy.column, orderBy.ascending]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  function openNew() {
    setEditing({ ...defaultValues } as Partial<T>);
    setDialogOpen(true);
  }

  function openEdit(row: T) {
    setEditing({ ...row });
    setDialogOpen(true);
  }

  function handleChange(field: string, value: any) {
    setEditing((prev) => (prev ? { ...prev, [field]: value } : prev));
  }

  async function handleSave() {
    if (!editing) return;
    setSaving(true);

    const { id, ...payload } = editing as any;
    // Remove any joined/nested objects
    const cleanPayload = Object.fromEntries(
      Object.entries(payload).filter(
        ([, v]) => v === null || typeof v !== "object" || v instanceof Date
      )
    );

    let error;
    if (id) {
      ({ error } = await supabase.from(table).update(cleanPayload).eq("id", id));
    } else {
      ({ error } = await supabase.from(table).insert(cleanPayload));
    }

    if (error) {
      toast.error(error.message);
    } else {
      toast.success(id ? "Updated" : "Created");
      setDialogOpen(false);
      setEditing(null);
      fetchRows();
    }
    setSaving(false);
  }

  async function handleToggleActive(row: T) {
    const { error } = await supabase
      .from(table)
      .update({ active: !row.active })
      .eq("id", row.id);
    if (error) {
      toast.error(error.message);
    } else {
      fetchRows();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[#111827]">{title}</h1>
        <button
          onClick={openNew}
          className="rounded-lg bg-[#83ccbb] px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#6fbfac]"
        >
          + Add New
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((col) => (
                <TableHead key={col.key}>{col.label}</TableHead>
              ))}
              <TableHead className="w-[120px]">Status</TableHead>
              <TableHead className="w-[80px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + 2}
                  className="text-center text-muted-foreground"
                >
                  Loading...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + 2}
                  className="text-center text-muted-foreground"
                >
                  No records found
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  {columns.map((col) => (
                    <TableCell key={col.key}>
                      {col.render
                        ? col.render(row)
                        : String((row as any)[col.key] ?? "")}
                    </TableCell>
                  ))}
                  <TableCell>
                    {"active" in row && (
                      <Badge
                        variant={row.active ? "default" : "secondary"}
                        className="cursor-pointer"
                        onClick={() => handleToggleActive(row)}
                      >
                        {row.active ? "Active" : "Inactive"}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(row)}
                    >
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {(editing as any)?.id ? `Edit ${title}` : `New ${title}`}
            </DialogTitle>
          </DialogHeader>
          {editing && renderForm(editing, handleChange)}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
