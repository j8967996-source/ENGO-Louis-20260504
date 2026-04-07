"use client";

import { useEffect, useState, useCallback } from "react";
import { Trash2, Pencil } from "lucide-react";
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
  orderBy?: { column: string; ascending?: boolean } | { column: string; ascending?: boolean }[];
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
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);
  const [deleting, setDeleting] = useState(false);

  const orderByArr = Array.isArray(orderBy) ? orderBy : [orderBy];

  const fetchRows = useCallback(async () => {
    setLoading(true);
    let query = supabase.from(table).select(select);
    for (const o of orderByArr) {
      query = query.order(o.column, { ascending: o.ascending ?? false });
    }
    const { data, error } = await query;
    if (error) {
      toast.error("Failed to load data");
      console.error(error);
    } else {
      setRows((data as unknown as T[]) || []);
    }
    setLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, select]);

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

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from(table).delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Deleted");
      setDeleteTarget(null);
      fetchRows();
    }
    setDeleting(false);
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
          className="rounded-lg bg-[#74a2b4] px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#628d9e]"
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
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(row)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => setDeleteTarget(row)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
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

      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {title}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
