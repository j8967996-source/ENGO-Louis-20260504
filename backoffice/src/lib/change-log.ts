import { SupabaseClient } from "@supabase/supabase-js";

export async function logChange(
  supabase: SupabaseClient,
  params: {
    table_name: string;
    record_id: string;
    action: string;
    changed_by: string;
    old_data?: Record<string, unknown> | null;
    new_data?: Record<string, unknown> | null;
  }
) {
  const { error } = await supabase.from("change_logs").insert({
    table_name: params.table_name,
    record_id: params.record_id,
    action: params.action,
    changed_by: params.changed_by,
    old_data: params.old_data ?? null,
    new_data: params.new_data ?? null,
  });

  if (error) {
    console.error("Failed to write change log:", error);
  }
}
