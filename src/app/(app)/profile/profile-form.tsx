"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/form";
import { updateMyProfile } from "@/modules/profile/actions";

export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  return (
    <ActionForm action={updateMyProfile} submitLabel="حفظ بياناتي" resetOnSuccess={false}>
      <div className="space-y-3">
        <Field label="الاسم"><Input name="full_name" defaultValue={name} required minLength={2} maxLength={80} /></Field>
        <Field label="رقم الهاتف"><Input name="phone" defaultValue={phone} dir="ltr" className="text-start" inputMode="tel" /></Field>
        <p className="text-xs text-ink-3">الدور والصلاحيات يحددها صاحب العمل من الإعدادات.</p>
      </div>
    </ActionForm>
  );
}
