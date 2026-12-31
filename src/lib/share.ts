import "server-only";
import crypto from "node:crypto";

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const newToken = () => crypto.randomBytes(24).toString("base64url");

/** Short, easy-to-type code for the office entry link (8 characters, no look-alikes). 31^8 is about 850 billion combinations. */
export function newShortCode(len = 8) {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[crypto.randomInt(alphabet.length)];
  return out;
}

export function hashPin(pin: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const h = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${h}`;
}

export function verifyPin(pin: string, stored: string) {
  const [salt, h] = stored.split(":");
  if (!salt || !h) return false;
  const c = crypto.scryptSync(pin, salt, 32);
  const b = Buffer.from(h, "hex");
  return b.length === c.length && crypto.timingSafeEqual(b, c);
}

function secret() {
  return process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-secret";
}

export const pinCookieName = (linkId: string) => `sp_${linkId.slice(0, 12)}`;
export const pinCookieValue = (linkId: string) =>
  crypto.createHmac("sha256", secret()).update(linkId).digest("hex");

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** A link to one folder ends with "f<levels>" after the 32 random characters. It is part of the hashed token, so it cannot be altered. */
export const tokenDepth = (token: string) => Number(/^.{32}f(\d{1,2})$/.exec(token)?.[1] ?? 0);
