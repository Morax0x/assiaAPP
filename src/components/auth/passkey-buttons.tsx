"use client";
import * as React from "react";
import { ScanFace, Smartphone, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { enrollThisDevice, FLAG, passkeySupported, read, SKIP, signInWithPasskey, write } from "./passkey-client";
import { removePasskey } from "@/modules/auth/passkeys";
import { fmtDateTime } from "@/lib/utils";

/** "Sign in with Face ID". On a phone that was already linked it is tried automatically as soon as the page opens. */
export function PasskeyLoginButton({ next = "/dashboard", enabled = true, className }: { next?: string; enabled?: boolean; className?: string }) {
  const [show, setShow] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const tried = React.useRef(false);

  const go = React.useCallback(async (silent: boolean) => {
    setBusy(true); setError("");
    const r = await signInWithPasskey();
    if (r.ok) { window.location.assign(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard"); return; }
    setBusy(false);
    if (!silent && r.error) setError(r.error);
  }, [next]);

  React.useEffect(() => {
    if (!enabled) return;
    passkeySupported().then((ok) => {
      setShow(ok);
      if (ok && read(FLAG) && !tried.current) { tried.current = true; void go(true); }
    });
  }, [enabled, go]);

  if (!show) return null;
  return (
    <div className={className}>
      <Button type="button" size="lg" variant="outline" className="h-14 w-full text-[16px]" disabled={busy} onClick={() => go(false)}>
        <ScanFace className="!size-5 text-navy" strokeWidth={1.75} /> {busy ? "جارٍ التحقق..." : "الدخول ببصمة الوجه أو الإصبع"}
      </Button>
      {error && <p className="mt-2 rounded-ctl bg-bad-soft px-3 py-2 text-center text-sm text-bad">{error}</p>}
    </div>
  );
}

/** A soft reminder on the home page for anyone whose device is not linked yet. */
export function PasskeyNudge({ enabled }: { enabled: boolean }) {
  const [show, setShow] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!enabled || read(FLAG) || read(SKIP)) return;
    passkeySupported().then(setShow);
  }, [enabled]);
  if (!show) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-navy/20 bg-navy-soft px-5 py-4">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-navy shadow-sm"><ScanFace className="size-6" strokeWidth={1.6} /></span>
      <div className="min-w-0 flex-1 basis-56">
        <div className="text-[15px] font-bold text-navy">ادخل بوجهك أو بصمتك، بلا رمز</div>
        <div className="mt-0.5 text-sm text-ink-2">اربط هذا الجهاز مرة واحدة، وبعدها يفتح التطبيق تلقائياً.</div>
      </div>
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await enrollThisDevice();
          setBusy(false);
          if (r.ok) { toast.success("تم ربط الجهاز. من الآن يفتح بوجهك أو بصمتك."); setShow(false); } else if (!r.cancelled) toast.error(r.error);
        }}
      >{busy ? "جارٍ الربط..." : "ربط هذا الجهاز"}</Button>
      <button aria-label="إخفاء" onClick={() => { write(SKIP, "1"); setShow(false); }} className="rounded-lg p-1.5 text-ink-3 hover:bg-surface"><X className="size-4" /></button>
    </div>
  );
}

type Device = { id: string; device_name: string | null; created_at: string; last_used_at: string | null };

/** Profile page: linked devices, link this one, remove old ones. */
export function PasskeyManager({ initial, enabled }: { initial: Device[]; enabled: boolean }) {
  const [list, setList] = React.useState(initial);
  const [supported, setSupported] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (enabled) passkeySupported().then(setSupported); }, [enabled]);

  if (!enabled) return <p className="p-5 text-sm text-ink-3">الدخول بالبصمة غير متاح في النسخة التجريبية.</p>;
  return (
    <div className="space-y-4 p-5">
      <p className="text-sm leading-7 text-ink-3">يتحقق جهازك من وجهك أو بصمتك بنفسه، ولا يصل التطبيق أي صورة أو بصمة.</p>
      {list.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {list.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-navy-soft text-navy"><Smartphone className="size-[18px]" strokeWidth={1.75} /></span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-semibold">{d.device_name ?? "جهاز"}</div>
                <div className="text-xs text-ink-3">{d.last_used_at ? `آخر استخدام ${fmtDateTime(d.last_used_at)}` : `رُبط ${fmtDateTime(d.created_at)}`}</div>
              </div>
              <button
                aria-label="إزالة" className="rounded-lg p-2 text-ink-3 transition-colors hover:bg-bad-soft hover:text-bad"
                onClick={async () => {
                  const r = await removePasskey(d.id);
                  if (!r.ok) { toast.error(r.error); return; }
                  setList((l) => l.filter((x) => x.id !== d.id));
                  toast.success("تمت الإزالة");
                }}
              ><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {supported ? (
        <Button
          variant="outline" disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await enrollThisDevice();
            setBusy(false);
            if (r.ok) { toast.success("تم ربط هذا الجهاز"); window.location.reload(); } else if (!r.cancelled) toast.error(r.error);
          }}
        ><ScanFace /> {busy ? "جارٍ الربط..." : "ربط هذا الجهاز"}</Button>
      ) : (
        <p className="rounded-xl bg-bg px-4 py-3 text-sm text-ink-3">هذا الجهاز أو المتصفح لا يدعم الدخول بالبصمة.</p>
      )}
    </div>
  );
}
