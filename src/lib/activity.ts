import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Writes one line into the activity log (settings > activity) for things the database cannot see on its own:
 * sign-ins, sign-outs, failed attempts and admin actions (password / code resets, permission changes).
 * Never throws: a logging problem must not block the person from working.
 */
export async function logActivity(
  userId: string | null,
  action: string,
  entity: string,
  opts: { entityId?: string | null; label?: string | null } = {},
) {
  try {
    await createAdminClient().from("audit_log").insert({
      user_id: userId,
      action,
      entity,
      entity_id: opts.entityId ?? userId,
      new_data: opts.label ? { title: opts.label } : null,
    });
  } catch { /* ignore */ }
}
