import { Card } from "@/components/ui/card";
import { DisplayPanel } from "@/components/layout/theme-controls";

export const metadata = { title: "المظهر وحجم الخط" };

export default function AppearanceSettings() {
  return (
    <Card className="max-w-xl space-y-3 p-4">
      <div>
        <h2 className="text-base font-semibold">المظهر وحجم الخط</h2>
        <p className="mt-1 text-sm text-ink-3">يُحفظ اختيارك على هذا الجهاز فقط.</p>
      </div>
      <DisplayPanel />
    </Card>
  );
}
