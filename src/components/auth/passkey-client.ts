"use client";
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { passkeyLoginOptions, passkeyLoginVerify, passkeyRegisterOptions, passkeyRegisterVerify } from "@/modules/auth/passkeys";

/** Set on a device once it has been linked, so the sign-in page can offer Face ID straight away. */
export const FLAG = "assia_passkey";
export const SKIP = "assia_passkey_skip";

export const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export async function passkeySupported() {
  try { return browserSupportsWebAuthn() && (await platformAuthenticatorIsAvailable()); } catch { return false; }
}

export function deviceLabel() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "آيفون";
  if (/iPad/.test(ua)) return "آيباد";
  if (/Android/.test(ua)) return "جهاز أندرويد";
  if (/Macintosh/.test(ua)) return "ماك";
  if (/Windows/.test(ua)) return "ويندوز";
  return "جهاز";
}

export type Outcome = { ok: true } | { ok: false; error: string; cancelled?: boolean };

const cancelled = (e: unknown) => e instanceof Error && (e.name === "NotAllowedError" || e.name === "AbortError");

/** Links this phone/computer to the signed-in person (shows the device's own Face ID / fingerprint prompt once). */
export async function enrollThisDevice(): Promise<Outcome> {
  const o = await passkeyRegisterOptions();
  if (!o.ok) return { ok: false, error: o.error };
  let response;
  try { response = await startRegistration({ optionsJSON: o.data! }); }
  catch (e) { return { ok: false, error: cancelled(e) ? "لم يتم تأكيد البصمة" : "تعذر ربط البصمة على هذا الجهاز", cancelled: cancelled(e) }; }
  const v = await passkeyRegisterVerify(response, deviceLabel());
  if (!v.ok) return { ok: false, error: v.error };
  write(FLAG, "1");
  return { ok: true };
}

/** Signs in with the device's Face ID / fingerprint. On success the session cookie is already set. */
export async function signInWithPasskey(): Promise<Outcome> {
  const o = await passkeyLoginOptions();
  if (!o.ok) return { ok: false, error: o.error };
  let response;
  try { response = await startAuthentication({ optionsJSON: o.data! }); }
  catch (e) { return { ok: false, error: cancelled(e) ? "" : "تعذر الدخول بالبصمة", cancelled: cancelled(e) }; }
  const v = await passkeyLoginVerify(response);
  if (!v.ok) return { ok: false, error: v.error };
  write(FLAG, "1");
  return { ok: true };
}
