import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";

/**
 * App icon: the office logo on a white background. Two shapes:
 *  - default: a rounded tile with transparent corners (desktop install, taskbar, favicon-like uses)
 *  - ?maskable=1: full-bleed square with the badge inside the safe zone (Android adaptive icons, iPhone home screen)
 */
export async function GET(req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const s = Math.min(Math.max(parseInt(size) || 192, 48), 1024);
  const maskable = new URL(req.url).searchParams.get("maskable") === "1";
  // the office logo itself on plain white; maskable keeps it inside the safe zone
  const logo = Math.round(s * (maskable ? 0.6 : 0.8));
  const buf = await readFile(path.join(process.cwd(), "public", "logo.png"));
  const src = `data:image/png;base64,${buf.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: s, height: s, display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff", borderRadius: maskable ? 0 : Math.round(s * 0.18) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={logo} height={logo} style={{ objectFit: "contain" }} alt="" />
      </div>
    ),
    { width: s, height: s },
  );
}
