"use client";
import { useActionState } from "react";
import { signIn } from "@/modules/auth/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { PasskeyLoginButton } from "@/components/auth/passkey-buttons";

export function LoginForm({ next, passkeys = true }: { next: string; passkeys?: boolean }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <div className="space-y-4">
    <PasskeyLoginButton next={next} enabled={passkeys} />
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="البريد الإلكتروني">
        <Input name="email" type="email" autoComplete="username" dir="ltr" required className="text-start" />
      </Field>
      <Field label="كلمة المرور">
        <Input name="password" type="password" autoComplete="current-password" dir="ltr" required className="text-start" />
      </Field>
      {state?.error && <p className="text-sm text-bad">{state.error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "جارٍ الدخول..." : "دخول"}
      </Button>
    </form>
    </div>
  );
}
