"use client";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { emptyTrash } from "@/modules/settings/trash";

export function EmptyTrashButton() {
  return (
    <ConfirmButton
      variant="danger" size="sm" title="إفراغ السلة" confirmLabel="نعم، امسح الكل"
      message="سيُمسح كل ما في السلة (المستندات مع ملفاتها وملفات العملاء المحذوفة) نهائياً ولا يمكن استرجاعه. المعاملات وحركاتها المالية لا تُمسح."
      action={async () => { const r = await emptyTrash(); if (r.ok) toast.success(`مُسح ${r.data!.docs} مستند و${r.data!.clients} ملف عميل`); return r; }}
    ><Trash2 /> إفراغ السلة</ConfirmButton>
  );
}
