"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Camera, Trash2 } from "lucide-react";
import imageCompression from "browser-image-compression";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { setMyAvatar } from "@/modules/profile/actions";

function toDataUrl(f: Blob) {
  return new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
}

/** Big profile picture with a camera button to change it and a small bin to remove it. */
export function AvatarUploader({ name, src }: { name: string; src: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function pick(file: File) {
    if (!file.type.startsWith("image/")) return toast.error("اختر صورة");
    setBusy(true);
    try {
      const small = await imageCompression(file, { maxSizeMB: 0.06, maxWidthOrHeight: 320, useWebWorker: true, fileType: "image/jpeg" });
      const r = await setMyAvatar(await toDataUrl(small));
      if (!r.ok) throw new Error(r.error);
      toast.success("تم تحديث الصورة");
      router.refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "تعذر رفع الصورة"); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    const r = await setMyAvatar(null);
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    router.refresh();
  }

  return (
    <div className="relative shrink-0">
      <Avatar name={name} src={src} className={`size-24 text-5xl shadow-lg ring-4 ring-white/20 ${busy ? "opacity-60" : ""}`} />
      <label className="absolute -bottom-1 -end-1 flex size-9 cursor-pointer items-center justify-center rounded-full bg-white text-navy shadow-md transition-transform hover:scale-105" title="تغيير الصورة">
        <Camera className="size-4" strokeWidth={2} />
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pick(f); }} />
      </label>
      {src && (
        <button type="button" onClick={remove} disabled={busy} className="absolute -start-1 -top-1 flex size-7 items-center justify-center rounded-full bg-white/90 text-bad shadow hover:bg-white" title="حذف الصورة" aria-label="حذف الصورة">
          <Trash2 className="size-3.5" />
        </button>
      )}
    </div>
  );
}
