import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushToOwner } from "@/lib/push";

const DAY_REMINDER_AT = "09:00"; // a reminder without a time is pushed at 9 in the morning that day

/** Dubai wall-clock date and time, whatever the server's own zone is. */
function dubaiNow() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}

/**
 * Pushes reminders that have come due: today's reminder once its time has arrived (or 09:00 when it has no time),
 * and older ones that were never delivered. Marks each as notified only after a device received it.
 */
export async function runRemindersJob() {
  const admin = createAdminClient();
  const now = dubaiNow();
  const { data, error } = await admin.from("reminders").select("id,title,note,remind_date,remind_time")
    .eq("done", false).is("notified_at", null).lte("remind_date", now.date).order("remind_date").order("remind_time");
  if (error || !data?.length) return { sent: 0 };
  const due = data.filter((r) => r.remind_date < now.date || (r.remind_time ? String(r.remind_time).slice(0, 5) : DAY_REMINDER_AT) <= now.time);
  if (!due.length) return { sent: 0 };

  const one = due.length === 1 ? due[0] : null;
  const delivered = await pushToOwner(one
    ? { title: "تذكير", body: one.title + (one.note ? `\n${one.note}` : ""), url: "/alerts", tag: `reminder-${one.id}` }
    : { title: `${due.length} تذكيرات`, body: due.slice(0, 4).map((r) => r.title).join("\n") + (due.length > 4 ? `\nو${due.length - 4} أخرى` : ""), url: "/alerts", tag: "reminders" });
  if (delivered > 0) await admin.from("reminders").update({ notified_at: new Date().toISOString() }).in("id", due.map((r) => r.id));
  return { sent: delivered };
}
