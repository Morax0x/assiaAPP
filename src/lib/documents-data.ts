import type { LibDoc, LibVersion } from "@/app/(app)/documents/documents-library";

type Row = {
  id: string; group_id: string; client_id: string; transaction_id: string | null; title: string; issue_date: string | null; expiry_date: string | null;
  mime_type: string; size_bytes: number | string; created_at: string; folder?: string | null; tag?: string | null; is_current: boolean;
  document_types: { id: string; name: string } | null;
  clients: { name: string; kind: string; parent_id: string | null } | null;
  transactions: { ref_no: string } | null;
};

/** The select list shared by the documents page and a client's file, so both show exactly the same thing. */
export const LIB_SELECT = "id,group_id,client_id,transaction_id,title,issue_date,expiry_date,mime_type,size_bytes,created_at,folder,tag,is_current,document_types(id,name),clients(name,kind,parent_id),transactions(ref_no)";

export function toLibDocs(rows: unknown[]): { docs: LibDoc[]; versions: LibVersion[] } {
  const docs: LibDoc[] = [];
  const versions: LibVersion[] = [];
  (rows as Row[]).forEach((d) => {
    if (!d.is_current) {
      versions.push({ id: d.id, group_id: d.group_id, expiry_date: d.expiry_date, created_at: d.created_at });
      return;
    }
    docs.push({
      id: d.id, group_id: d.group_id, client_id: d.client_id, transaction_id: d.transaction_id, title: d.title, issue_date: d.issue_date, expiry_date: d.expiry_date,
      mime_type: d.mime_type, size_bytes: Number(d.size_bytes), created_at: d.created_at,
      type_id: d.document_types?.id ?? "", type_name: d.document_types?.name ?? "", client_name: d.clients?.name ?? "", client_kind: d.clients?.kind ?? "individual",
      client_parent_id: d.clients?.parent_id ?? null, folder: d.folder ?? null, tag: d.tag ?? null, txn_ref: d.transactions?.ref_no ?? null,
    });
  });
  return { docs, versions };
}
