"use client";
import { PencilLine } from "lucide-react";
import { ActionDialog } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/form";
import { setInvoiceNumber } from "@/modules/transactions/actions";

/** Lets the user pick the official invoice number by hand. */
export function InvoiceNumberDialog({ txnId, current }: { txnId: string; current: number | null }) {
  return (
    <ActionDialog
      title="رقم الفاتورة" description="اكتب الرقم الذي تريده لهذه الفاتورة. لا يمكن تكراره في فاتورة أخرى."
      submitLabel="حفظ الرقم" action={(fd) => setInvoiceNumber(txnId, Number(fd.get("no")))}
      trigger={<><PencilLine /> {current ? "تغيير الرقم" : "تحديد رقم فاتورة"}</>} triggerProps={{ variant: "ghost", size: "sm" }}
    >
      <Field label="رقم الفاتورة">
        <Input name="no" type="number" min="1" step="1" required defaultValue={current ?? ""} dir="ltr" className="text-start" inputMode="numeric" />
      </Field>
    </ActionDialog>
  );
}
