"use server";
import { cookies, headers } from "next/headers";
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/auth";
import { safe, type Result } from "@/lib/action";
import { signInAs } from "@/lib/sign-in-as";
import { logActivity } from "@/lib/activity";

const DEMO = () => process.env.DEMO_MODE === "1";
const CHALLENGE = "pk_chal";

async function rp() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return { rpID: host.split(":")[0], origin: `${proto}://${host}`, rpName: "آسيا لخدمات رجال الأعمال" };
}

async function keepChallenge(c: string) {
  (await cookies()).set(CHALLENGE, c, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 300, path: "/" });
}
async function takeChallenge() {
  const jar = await cookies();
  const c = jar.get(CHALLENGE)?.value;
  jar.delete(CHALLENGE);
  if (!c) throw new Error("انتهت المهلة. حاول مرة أخرى.");
  return c;
}

/** The feature is off in the demo (it has no real sign-in). */
export async function passkeysEnabled() { return !DEMO(); }

type Row = { id: string; user_id: string; public_key: string; counter: number | string; transports: string | null; device_name: string | null; created_at: string; last_used_at: string | null };

/* ---------- enrolling this device (must already be signed in) ---------- */

export async function passkeyRegisterOptions(): Promise<Result<PublicKeyCredentialCreationOptionsJSON>> {
  return safe(async () => {
    if (DEMO()) throw new Error("غير متاح في النسخة التجريبية");
    const s = await getSession();
    if (!s) throw new Error("سجّل الدخول أولاً");
    const { rpID, rpName } = await rp();
    const { data: mine } = await createAdminClient().from("passkeys").select("id,transports").eq("user_id", s.userId);
    const options = await generateRegistrationOptions({
      rpName, rpID, userName: s.email || s.profile.full_name, userDisplayName: s.profile.full_name,
      userID: new TextEncoder().encode(s.userId), attestationType: "none",
      excludeCredentials: ((mine ?? []) as Row[]).map((r) => ({ id: r.id, transports: r.transports ? JSON.parse(r.transports) : undefined })),
      authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "required", userVerification: "required" },
    });
    await keepChallenge(options.challenge);
    return options;
  });
}

export async function passkeyRegisterVerify(response: RegistrationResponseJSON, deviceName: string): Promise<Result> {
  return safe(async () => {
    if (DEMO()) throw new Error("غير متاح في النسخة التجريبية");
    const s = await getSession();
    if (!s) throw new Error("سجّل الدخول أولاً");
    const { rpID, origin } = await rp();
    const v = await verifyRegistrationResponse({ response, expectedChallenge: await takeChallenge(), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    if (!v.verified) throw new Error("تعذر التحقق من البصمة");
    const c = v.registrationInfo.credential;
    const { error } = await createAdminClient().from("passkeys").insert({
      id: c.id, user_id: s.userId, public_key: Buffer.from(c.publicKey).toString("base64url"), counter: c.counter,
      transports: JSON.stringify(c.transports ?? []), device_name: deviceName.slice(0, 60) || "جهاز",
    });
    if (error) throw new Error("تعذر حفظ البصمة");
    await logActivity(s.userId, "passkey_added", "profiles", { entityId: s.userId, label: deviceName.slice(0, 60) });
  });
}

export async function listMyPasskeys(): Promise<Result<{ id: string; device_name: string | null; created_at: string; last_used_at: string | null }[]>> {
  return safe(async () => {
    const s = await getSession();
    if (!s || DEMO()) return [];
    const { data } = await createAdminClient().from("passkeys").select("id,device_name,created_at,last_used_at").eq("user_id", s.userId).order("created_at");
    return (data ?? []) as { id: string; device_name: string | null; created_at: string; last_used_at: string | null }[];
  });
}

export async function removePasskey(id: string): Promise<Result> {
  return safe(async () => {
    const s = await getSession();
    if (!s) throw new Error("سجّل الدخول أولاً");
    await createAdminClient().from("passkeys").delete().eq("id", id).eq("user_id", s.userId);
    await logActivity(s.userId, "passkey_removed", "profiles", { entityId: s.userId });
  });
}

/* ---------- signing in (no session yet) ---------- */

export async function passkeyLoginOptions(): Promise<Result<PublicKeyCredentialRequestOptionsJSON>> {
  return safe(async () => {
    if (DEMO()) throw new Error("غير متاح في النسخة التجريبية");
    const { rpID } = await rp();
    const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });   // no list: the device offers its own saved account
    await keepChallenge(options.challenge);
    return options;
  });
}

export async function passkeyLoginVerify(response: AuthenticationResponseJSON): Promise<Result> {
  return safe(async () => {
    if (DEMO()) throw new Error("غير متاح في النسخة التجريبية");
    const expectedChallenge = await takeChallenge();
    const admin = createAdminClient();
    const { data } = await admin.from("passkeys").select("*").eq("id", response.id).maybeSingle();
    const row = data as Row | null;
    if (!row) throw new Error("هذا الجهاز غير مربوط. ادخل بالرمز ثم فعّل البصمة.");
    const { data: prof } = await admin.from("profiles").select("is_active,archived_at").eq("id", row.user_id).single();
    if (!prof || !prof.is_active || prof.archived_at) throw new Error("هذا الحساب غير متاح للدخول.");
    const { rpID, origin } = await rp();
    const v = await verifyAuthenticationResponse({
      response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: row.id, publicKey: new Uint8Array(Buffer.from(row.public_key, "base64url")), counter: Number(row.counter), transports: row.transports ? JSON.parse(row.transports) : undefined },
    });
    if (!v.verified) throw new Error("تعذر التحقق من البصمة");
    await admin.from("passkeys").update({ counter: v.authenticationInfo.newCounter, last_used_at: new Date().toISOString() }).eq("id", row.id);
    const r = await signInAs(row.user_id);
    if (r.error) throw new Error(r.error);
    await logActivity(row.user_id, "login", "session", { label: "بصمة الوجه أو الإصبع" });
  });
}
