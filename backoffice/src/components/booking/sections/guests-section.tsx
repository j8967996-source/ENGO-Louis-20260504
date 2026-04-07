"use client";

import { useEffect, useState, useCallback } from "react";
import { Trash2, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

interface Guest {
  id: string;
  name_zh: string | null;
  name_en: string;
  age: number | null;
  passport_file_url: string | null;
  is_cancelled: boolean;
  birthday: string | null;
}

export function GuestsSection({ bookingId }: { bookingId: string }) {
  const supabase = createClient();
  const [guests, setGuests] = useState<Guest[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Guest> | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Guest | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetch = useCallback(async () => {
    const { data } = await supabase
      .from("guests")
      .select("*")
      .eq("booking_id", bookingId)
      .order("created_at");
    setGuests((data as Guest[]) || []);
  }, [bookingId]);

  useEffect(() => { fetch(); }, [fetch]);

  function openNew() {
    setEditing({ is_cancelled: false, birthday: null });
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!editing?.name_en) { toast.error("English name is required"); return; }
    setSaving(true);
    const { id, birthday, ...rest } = editing as any;
    const payload = { ...rest, ...(birthday ? { birthday } : {}) };
    let error;
    if (id) {
      ({ error } = await supabase.from("guests").update(payload).eq("id", id));
    } else {
      ({ error } = await supabase.from("guests").insert({ ...payload, booking_id: bookingId }));
    }
    if (error) toast.error(error.message);
    else { toast.success("Saved"); setDialogOpen(false); fetch(); }
    setSaving(false);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    await supabase.from("guests").delete().eq("id", deleteTarget.id);
    setDeleteTarget(null);
    setDeleting(false);
    fetch();
  }

  async function toggleCancel(g: Guest) {
    await supabase.from("guests").update({ is_cancelled: !g.is_cancelled }).eq("id", g.id);
    fetch();
  }

  const activePax = guests.filter((g) => !g.is_cancelled).length;

  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-sm shadow-black/[0.03]">
      <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-[#111827]">Guests</h3>
          <Badge variant="outline">{activePax} pax</Badge>
        </div>
        <button onClick={openNew} className="rounded-md bg-[#74a2b4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#628d9e]">
          + Add Guest
        </button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>English Name</TableHead>
            <TableHead>Chinese Name</TableHead>
            <TableHead>Age</TableHead>
            <TableHead>Birthday</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-[80px]" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {guests.length === 0 ? (
            <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No guests</TableCell></TableRow>
          ) : guests.map((g) => (
            <TableRow key={g.id} className={g.is_cancelled ? "opacity-50" : ""}>
              <TableCell className="font-medium">{g.name_en}</TableCell>
              <TableCell>{g.name_zh || "-"}</TableCell>
              <TableCell>{g.age ?? "-"}</TableCell>
              <TableCell>
                {g.birthday ? <span title={g.birthday}>🎂 {g.birthday.slice(5)}</span> : "-"}
              </TableCell>
              <TableCell>
                <Badge
                  variant={g.is_cancelled ? "destructive" : "default"}
                  className="cursor-pointer"
                  onClick={() => toggleCancel(g)}
                >
                  {g.is_cancelled ? "Cancelled" : "Active"}
                </Badge>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => { setEditing({ ...g }); setDialogOpen(true); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="sm" className="text-red-400 hover:text-red-600 hover:bg-red-50" onClick={() => setDeleteTarget(g)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{(editing as any)?.id ? "Edit Guest" : "New Guest"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <Label>English Name *</Label>
                <Input value={editing.name_en || ""} onChange={(e) => setEditing((p) => p ? { ...p, name_en: e.target.value } : p)} />
              </div>
              <div className="space-y-1.5">
                <Label>Chinese Name</Label>
                <Input value={editing.name_zh || ""} onChange={(e) => setEditing((p) => p ? { ...p, name_zh: e.target.value } : p)} />
              </div>
              <div className="space-y-1.5">
                <Label>Age</Label>
                <Input type="number" value={editing.age ?? ""} onChange={(e) => setEditing((p) => p ? { ...p, age: e.target.value ? parseInt(e.target.value) : null } : p)} />
              </div>
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!editing.birthday}
                    onChange={(e) => setEditing((p) => p ? { ...p, birthday: e.target.checked ? "" : null } : p)}
                    className="h-4 w-4 rounded border-[#d1d5db] accent-[#74a2b4]"
                  />
                  <span className="text-sm font-medium">🎂 Birthday</span>
                </label>
                {editing.birthday !== null && editing.birthday !== undefined && (
                  <Input
                    type="date"
                    value={editing.birthday || ""}
                    onChange={(e) => setEditing((p) => p ? { ...p, birthday: e.target.value || null } : p)}
                  />
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <button onClick={() => setDialogOpen(false)} className="rounded-md border border-[#e5e7eb] px-4 py-2 text-sm hover:bg-[#f3f4f6]">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="rounded-md bg-[#74a2b4] px-4 py-2 text-sm font-medium text-white hover:bg-[#628d9e] disabled:opacity-50">
              {saving ? "Saving..." : "Save"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete Guest?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{deleteTarget?.name_en} — This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
