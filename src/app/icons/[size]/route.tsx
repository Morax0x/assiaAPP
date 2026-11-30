import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";

/**
 * App icon. Two shapes, both navy with the logo on a white badge:
 *  - default: a rounded tile with transparent corners (desktop install, taskbar, favicon-like uses)
 *  - ?maskable=1: full-bleed square with the badge inside the safe zone (Android adaptive icons, iPhone home screen)
 */
export async function GET(req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const s = Math.min(Math.max(parseInt(size) || 192, 48), 1024);
  const maskable = new URL(req.url).searchParams.get("maskable") === "1";
  const badge = Math.round(s * (maskable ? 0.62 : 0.66));
  const logo = Math.round(badge * 0.7);
  const buf = await readFile(path.join(process.cwd(), "public", "logo.png"));
  const src = `data:image/png;base64,${buf.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: s, height: s, display: "flex", alignItems: "center", justifyContent: "center",
          background: "linear-gradient(150deg, #123a6e 0%, #0a1c37 70%)",
          borderRadius: maskable ? 0 : Math.round(s * 0.225),
        }}
      >
        <div
          style={{
            width: badge, height: badge, display: "flex", alignItems: "center", justifyContent: "center",
            background: "#ffffff", borderRadius: Math.round(badge * 0.5),
            boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} width={logo} height={logo} style={{ objectFit: "contain" }} alt="" />
        </div>
      </div>
    ),
    { width: s, height: s },
  );
}
