import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MonthPoint = { month: string; income: number; outgoing: number; govt: number; net: number };

const dubaiMonth = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);

/**
 * Last 6 months by what the office billed: office fees (after discount) and government fees on the transactions
 * created in each month, cancelled and deleted ones left out. This is the office's real earnings; money received
 * from clients also contains government fees that are paid out later, so it is not used here.
 */
export async function monthlyBilled(supabase: SupabaseClient): Promise<MonthPoint[]> {
  const now = new Date();
  const keys: string[] = [];
  for (let i = 5; i >= 0; i--) keys.push(dubaiMonth(new Date(now.getFullYear(), now.getMonth() - i, 15)));
  const { data } = await supabase.from("transactions").select("created_at,office_fee,discount,govt_fees,status")
    .is("deleted_at", null).neq("status", "cancelled").gte("created_at", `${keys[0]}-01T00:00:00+04:00`).limit(20000);
  const by = new Map(keys.map((k) => [k, { fees: 0, govt: 0 }]));
  for (const t of data ?? []) {
    const m = by.get(dubaiMonth(new Date(t.created_at as string)));
    if (!m) continue;
    m.fees += Number(t.office_fee) - Number(t.discount || 0);
    m.govt += Number(t.govt_fees);
  }
  return keys.map((k) => {
    const m = by.get(k)!;
    return { month: new Intl.DateTimeFormat("ar-AE-u-nu-latn", { month: "short" }).format(new Date(`${k}-15T12:00:00Z`)), income: m.fees + m.govt, outgoing: m.govt, govt: m.govt, net: m.fees };
  });
}
