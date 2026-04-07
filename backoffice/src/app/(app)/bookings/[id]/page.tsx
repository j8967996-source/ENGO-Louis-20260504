"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { BookingHeader } from "@/components/booking/booking-header";
import { OrdersTab } from "@/components/booking/orders-tab";
import { FolioTab } from "@/components/booking/folio-tab";

export interface BookingData {
  id: string;
  booking_number: string;
  start_date: string;
  end_date: string;
  representative_name: string;
  representative_contact: string | null;
  special_notes: string | null;
  group_id: string | null;
  tour_type_id: string;
  status: string;
  created_by: string | null;
  is_custom: boolean;
  tour_types: { id: string; code: string; name: string } | null;
  groups: { id: string; group_number: string } | null;
  booking_guides: {
    id: string;
    guide_id: string;
    role: string;
    guides: { id: string; name: string; calendar_color: string };
  }[];
}

export default function BookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const isNew = id === "new";
  const supabase = createClient();

  const [booking, setBooking] = useState<BookingData | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isNew) fetchBooking();
  }, [id]);

  async function fetchBooking() {
    setLoading(true);
    const { data, error } = await supabase
      .from("bookings")
      .select(
        "*, tour_types(id, code, name), groups(id, group_number), booking_guides(id, guide_id, role, guides(id, name, calendar_color))"
      )
      .eq("id", id)
      .single();
    if (error) {
      toast.error("Booking not found");
    } else {
      setBooking(data as unknown as BookingData);
    }
    setLoading(false);
  }

  async function handleDelete() {
    setDeleting(true);
    const { error } = await supabase.from("bookings").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      setDeleting(false);
    } else {
      toast.success("Booking deleted");
      router.replace("/bookings");
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-5">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <a href="/bookings" className="text-sm text-[#6b7280] hover:text-[#111827]">
            &larr; Bookings
          </a>
          <span className="text-[#e5e7eb]">/</span>
          <h1 className="text-lg font-semibold text-[#111827]">
            {isNew ? "New Booking" : booking?.booking_number}
          </h1>
          {booking && (
            <Badge variant={booking.status === "open" ? "default" : "secondary"}>
              {booking.status}
            </Badge>
          )}
        </div>
        {!isNew && booking && (
          <Button
            variant="ghost"
            size="sm"
            className="text-red-400 hover:text-red-600 hover:bg-red-50"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {booking?.booking_number}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Header (editable fields) */}
      <BookingHeader
        booking={booking}
        isNew={isNew}
        onSaved={(updated) => {
          if (isNew) {
            // Navigate to the new booking page so tabs render correctly
            router.replace(`/bookings/${updated.id}`);
          } else {
            setBooking(updated);
          }
        }}
      />

      {/* Tabs — only show after booking is saved */}
      {!isNew && booking && (
        <Tabs defaultValue="orders" className="space-y-4">
          <TabsList>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="folio">Folio</TabsTrigger>
          </TabsList>
          <TabsContent value="orders">
            <OrdersTab booking={booking} onRefresh={fetchBooking} />
          </TabsContent>
          <TabsContent value="folio">
            <FolioTab booking={booking} onRefresh={fetchBooking} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
