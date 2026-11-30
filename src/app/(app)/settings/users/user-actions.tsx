"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, LogOut, ShieldAlert, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ActionDialog } from "@/components/ui/action-form";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input } from "@/components/ui/form";
import { resetPin, revokeSessions } from "@/modules/auth/enter";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import type { Result } from "@/lib/action";
import { deleteUser, generateUserPassword, generateUserPin, restoreUser, setUserPassword } from "@/modules/users/actions";

/** Generates a fresh secret and shows it once, to the manager, so it can be handed to the person who forgot. */
function SecretButton({ title, intro, trigger, action, dir = "ltr" }: {
  title: string; intro: string; trigger: React.ReactNode; action: () => Promise<Result<{ secret: string }>>; dir?: "ltr" | "rtl";
}) {
  const [open, setOpen] = React.useState(false);
  const [secret, setSecret] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [pending, start] = React.useTransition();
  const close = (v: boolean) => { setOpen(v); if (!v) { setSecret(null); setCopied(false); } };
  const copy = async () => {
    if (!secret) return;
    try { await navigator.clipboard.writeText(secret); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { toast.error("تعذر النسخ، انسخه يدوياً"); }
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogTrigger asChild><Button variant="outline" type="button">{trigger}</Button></DialogTrigger>
      <DialogContent title={title}>
        {!secret ? (
          <div className="space-y-4">
            <p className="text-[15px] leading-7 text-ink-2">{intro}</p>
            <Button
              className="w-full" disabled={pending}
              onClick={() => start(async () => {
                const r = await action();
                if (!r.ok) { toast.error(r.error); return; }
                setSecret(r.data!.secret);
              })}
            >{pending ? "جارٍ التوليد..." : "توليد الآن"}</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-line-strong bg-bg p-5 text-center">
              <div className="text-xs font-medium text-ink-3">أعطه هذا</div>
              <div dir={dir} className="mt-2 select-all break-all font-mono text-[2rem] font-bold tracking-[0.12em] text-navy num">{secret}</div>
            </div>
            <Button variant="outline" className="w-full" onClick={copy}>{copied ? <><Check className="text-ok" /> تم النسخ</> : <><Copy /> نسخ</>}</Button>
            <p className="flex items-start gap-2 rounded-xl bg-warn-soft px-3.5 py-3 text-sm leading-6 text-warn"><ShieldAlert className="mt-0.5 size-4 shrink-0" />يظهر مرة واحدة فقط ولا يمكن عرضه لاحقاً. إن ضاع ولّد غيره.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function SecurityButtons({ id, name, viaEmail }: { id: string; name: string; viaEmail?: boolean }) {
  return (
    <div className="space-y-5 p-5">
      <p className="rounded-xl bg-bg px-4 py-3 text-sm leading-7 text-ink-3">كلمات المرور والرموز تُحفظ مشفّرة ولا يمكن لأحد عرضها، حتى أنت. إن نسيها {name} فولّد له واحداً جديداً ثم سلّمه إياه.</p>
      <div className="flex flex-wrap gap-2">
        <SecretButton
          title={`رمز دخول جديد: ${name}`}
          intro="سيُنشأ رمز من 6 أرقام يدخل به من رابط المكتب، ويحلّ محل رمزه القديم فوراً."
          trigger={<><KeyRound /> توليد رمز دخول جديد</>}
          action={() => generateUserPin(id)}
        />
        {viaEmail && (
          <SecretButton
            title={`كلمة مرور جديدة: ${name}`}
            intro="ستُنشأ كلمة مرور جديدة يدخل بها من صفحة تسجيل الدخول (بالبريد)، وتحلّ محل القديمة فوراً."
            trigger={<><KeyRound /> توليد كلمة مرور جديدة</>}
            action={() => generateUserPassword(id)}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <ConfirmButton variant="ghost" title={`إعادة رمز ${name}`} message="سيختار رمزاً بنفسه في المرة القادمة التي يدخل فيها من رابط المكتب." action={() => resetPin(id)} confirmLabel="إعادة الرمز"><KeyRound /> يختار رمزه بنفسه</ConfirmButton>
        <ConfirmButton variant="ghost" title={`إنهاء جلسات ${name}`} message="سيُسجَّل خروجه من كل أجهزته (مثلاً عند ضياع الجوال). يدخل من جديد بالرابط والرمز." action={() => revokeSessions(id)} confirmLabel="إنهاء الجلسات"><LogOut /> ضاع جواله: إنهاء كل الجلسات</ConfirmButton>
        {viaEmail && (
          <ActionDialog title={`تحديد كلمة مرور: ${name}`} trigger={<><KeyRound /> أكتب كلمة مرور بنفسي</>} triggerProps={{ variant: "ghost" }} action={setUserPassword.bind(null, id)} submitLabel="تغيير">
            <Field label="كلمة المرور الجديدة" hint="8 أحرف على الأقل"><Input name="password" type="text" required minLength={8} dir="ltr" className="text-start" autoComplete="off" /></Field>
          </ActionDialog>
        )}
      </div>
    </div>
  );
}

export function DeleteUserButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      variant="danger" className="w-full" title={`حذف ${name}`}
      message="سيُحذف المستخدم نهائياً. وإن كان له سجلات (معاملات أو دفعات) فيُؤرشف بدل الحذف حتى يبقى التاريخ سليماً، ويمكنك استرجاعه لاحقاً."
      action={async () => {
        const r = await deleteUser(id);
        if (!r.ok) return r;
        toast.message(r.data?.archived ? "لديه سجلات، لذلك تمت أرشفته (يمكن استرجاعه)" : "تم حذف المستخدم");
        router.push("/settings/users");
        return r;
      }}
      confirmLabel="حذف"
    ><Trash2 /> حذف المستخدم</ConfirmButton>
  );
}

export function RestoreUserButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => {
      const r = await restoreUser(id);
      if (!r.ok) { toast.error(r.error); return; }
      toast.success("تم الاسترجاع"); router.refresh();
    })}><Undo2 /> استرجاع</Button>
  );
}
