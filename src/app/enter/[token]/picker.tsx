"use client";
import * as React from "react";
import { ArrowRight, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { enterWithPin, type Person } from "@/modules/auth/enter";
import { PasskeyLoginButton } from "@/components/auth/passkey-buttons";
import { enrollThisDevice, FLAG, passkeySupported, read } from "@/components/auth/passkey-client";

const NEW_LEN = 4;   // new codes are 4 digits
const MAX_LEN = 6;   // older codes may be up to 6

export function Picker({ token, people, passkeys }: { token: string; people: Person[]; passkeys: boolean }) {
  const [who, setWho] = React.useState<Person | null>(null);
  const [pin, setPin] = React.useState("");
  const [pin2, setPin2] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [linking, setLinking] = React.useState(false);
  const confirmRef = React.useRef<HTMLInputElement>(null);

  async function attempt(p: string, p2: string) {
    if (!who || busy) return;
    setBusy(true); setError("");
    const r = await enterWithPin(token, who.id, p, who.hasPin ? undefined : p2);
    if (r?.ok) {
      // First time on this phone: offer to link Face ID right away (the phone shows its own confirmation once).
      if (passkeys && !read(FLAG) && (await passkeySupported())) { setLinking(true); await enrollThisDevice(); }
      window.location.assign("/dashboard");
      return;
    }
    setBusy(false);
    if (r?.error) setError(r.error);
  }

  // length of this person's code: known (opens by itself), or not yet learned for older codes (use the button)
  const len = who ? (who.hasPin ? who.pinLen : NEW_LEN) : null;
  const onPin = (v: string) => {
    const x = v.replace(/\D/g, "").slice(0, who?.hasPin ? MAX_LEN : NEW_LEN);
    setPin(x);
    if (who?.hasPin && len && x.length === len) void attempt(x, "");   // opens by itself once the code is complete
    if (who && !who.hasPin && x.length === NEW_LEN) confirmRef.current?.focus();   // first time: move on to the confirmation
  };
  const onPin2 = (v: string) => {
    const x = v.replace(/\D/g, "").slice(0, NEW_LEN);
    setPin2(x);
    if (!who?.hasPin && x.length === NEW_LEN && pin.length === NEW_LEN) void attempt(pin, x);
  };

  if (!who) {
    return (
      <div className="space-y-4">
        <PasskeyLoginButton enabled={passkeys} />
        <div className="rounded-card border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
          <p className="mb-3 text-center text-[15px] font-semibold">اضغط على اسمك</p>
          <ul className="space-y-2">
            {people.map((p) => (
              <li key={p.id}>
                <button onClick={() => { setWho(p); setPin(""); setPin2(""); setError(""); }} className="flex min-h-14 w-full items-center gap-3 rounded-ctl border border-line bg-bg px-4 text-start text-[17px] font-medium transition-colors hover:border-navy hover:bg-navy-soft">
                  <UserRound className="size-5 text-navy" strokeWidth={1.75} /> {p.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void attempt(pin, pin2); }} className="space-y-4 rounded-card border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
      <button type="button" onClick={() => setWho(null)} className="inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-navy"><ArrowRight className="size-4" /> غيّر الاسم</button>
      <h2 className="text-xl font-bold">أهلاً {who.name}</h2>
      {who.hasPin ? (
        <p className="text-[15px] text-ink-2">{who.pinLen ? "اكتب رمزك السري، ويفتح تلقائياً عند اكتماله." : "اكتب رمزك السري ثم اضغط دخول. المرة القادمة يفتح تلقائياً."}</p>
      ) : (
        <p className="rounded-ctl bg-navy-soft px-3 py-2.5 text-[15px] leading-7 text-navy">أول مرة تدخل؟ اختر رمزاً سرياً من 4 أرقام لنفسك، واحفظه. ستكتبه فقط عند الدخول من جهاز جديد.</p>
      )}
      <Input value={pin} onChange={(e) => onPin(e.target.value)} inputMode="numeric" type="password" autoFocus autoComplete="off" maxLength={who.hasPin ? MAX_LEN : NEW_LEN} dir="ltr" placeholder="••••" disabled={busy} className="h-14 text-center text-2xl tracking-[0.5em]" />
      {!who.hasPin && (
        <Input ref={confirmRef} value={pin2} onChange={(e) => onPin2(e.target.value)} inputMode="numeric" type="password" autoComplete="off" maxLength={NEW_LEN} dir="ltr" placeholder="أعد كتابة الرمز" disabled={busy} className="h-14 text-center text-lg tracking-[0.3em]" />
      )}
      {error && <p className="rounded-ctl bg-bad-soft px-3 py-2.5 text-sm text-bad">{error}</p>}
      {linking && <p className="rounded-ctl bg-navy-soft px-3 py-2.5 text-sm text-navy">جارٍ ربط هذا الجهاز ببصمة الوجه… أكّد على هاتفك.</p>}
      {/* Older 4–5 digit codes still work with the button */}
      <Button type="submit" size="lg" className="h-14 w-full text-lg" disabled={busy || pin.length < 4}>{busy ? "جارٍ الدخول..." : "دخول"}</Button>
    </form>
  );
}
