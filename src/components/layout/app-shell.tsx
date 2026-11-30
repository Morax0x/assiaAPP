"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell, CircleHelp, ChevronsRight, ChevronsLeft, LogOut, Menu, Plus, Search, X,
  FilePlus2, UserPlus, Upload, Receipt, FileText,
} from "lucide-react";
import { GROUPS, NAV, type NavItem } from "@/components/layout/nav";
import { Brand, LogoMark } from "@/components/layout/logo";
import { CommandPalette } from "@/components/layout/command-palette";
import { Avatar } from "@/components/ui/avatar";
import { RouteProgress } from "@/components/layout/route-progress";
import { DisplayMenuButton, TopbarDisplay } from "@/components/layout/theme-controls";
import { InstallAppButton } from "@/components/layout/install-app";
import { cn } from "@/lib/utils";
import { signOut } from "@/modules/auth/actions";

type Props = {
  children: React.ReactNode;
  perms: string[];
  user: { name: string; role: string; avatar: string | null };
  alertCount: number;
};

function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

function NavGroups({ items, path, collapsed, alertCount }: { items: NavItem[]; path: string; collapsed?: boolean; alertCount: number }) {
  return (
    <>
      {GROUPS.map((g) => {
        const list = items.filter((n) => n.group === g.key);
        if (!list.length) return null;
        return (
          <div key={g.key} className="mb-2">
            {collapsed ? <div className="mx-3 my-2.5 border-t border-side-line" /> : <div className="px-3 pb-1.5 pt-5 text-[11px] font-semibold tracking-wide text-side-mute/80">{g.label}</div>}
            <div className="space-y-0.5">
              {list.map((n) => {
                const active = isActive(path, n.href);
                return (
                  <React.Fragment key={n.href}>
                  {g.key === "tools" && n.href === "/settings" && <InstallAppButton iconOnly={collapsed} />}
                  {g.key === "tools" && n.href === "/settings" && <DisplayMenuButton iconOnly={collapsed} className={cn("relative flex min-h-10 w-full items-center gap-3 rounded-ctl px-3 py-2 text-[14.5px] leading-snug text-side-ink transition-colors hover:bg-side-hover hover:text-white", "h-auto", collapsed && "justify-center px-0", "[&_svg]:size-[18px] [&_svg]:text-side-mute")} />}
                  <Link
                    href={n.href} title={collapsed ? n.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-11 items-center gap-3 rounded-ctl px-3 py-2 text-[14.5px] leading-snug transition-colors duration-150",
                      collapsed && "justify-center px-0",
                      active ? "bg-white/[0.09] font-semibold text-white" : "text-side-ink hover:bg-side-hover hover:text-white",
                    )}
                  >
                    {active && !collapsed && <span className="absolute inset-y-[0.85rem] end-0 w-[3px] rounded-full bg-orange" />}
                    <n.icon className={cn("size-[18px] shrink-0", active ? "text-orange" : "text-side-mute")} strokeWidth={1.75} />
                    {!collapsed && <span className="flex-1">{n.label}</span>}
                    {!collapsed && n.href === "/alerts" && alertCount > 0 && (
                      <span className="rounded-full bg-orange px-2 text-xs font-semibold leading-5 text-white num">{alertCount}</span>
                    )}
                  </Link>
                  </React.Fragment>
                );
              })}
              {g.key === "tools" && !list.some((n) => n.href === "/settings") && <InstallAppButton iconOnly={collapsed} />}
              {g.key === "tools" && !list.some((n) => n.href === "/settings") && <DisplayMenuButton iconOnly={collapsed} className={cn("relative flex min-h-10 w-full items-center gap-3 rounded-ctl px-3 py-2 text-[14.5px] leading-snug text-side-ink transition-colors hover:bg-side-hover hover:text-white", "h-auto", collapsed && "justify-center px-0", "[&_svg]:size-[18px] [&_svg]:text-side-mute")} />}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** Top of the side menu: picture, name and job title. Tapping it opens the profile page. */
function ProfileHeader({ user, active, collapsed }: { user: Props["user"]; active: boolean; collapsed?: boolean }) {
  return (
    <Link
      href="/profile" title="ملفي الشخصي" aria-current={active ? "page" : undefined}
      className={cn("group mx-3 mb-3 flex items-center rounded-2xl border border-white/[0.07] bg-white/[0.04] transition-colors hover:bg-white/[0.08]", collapsed ? "justify-center p-1.5" : "gap-3 p-2.5", active && "border-white/15 bg-white/[0.09]")}
    >
      <span className="relative shrink-0">
        <Avatar name={user.name} src={user.avatar} className={cn("transition-transform group-hover:scale-105", collapsed ? "size-9 text-sm" : "size-11 text-lg")} />
        <span className="absolute -bottom-0.5 -end-0.5 size-3 rounded-full border-2 border-side bg-ok" />
      </span>
      {!collapsed && (
        <span className="min-w-0 flex-1 text-start leading-tight">
          <span className="block truncate text-[14.5px] font-semibold text-white">{user.name}</span>
          {user.role && <span className="mt-0.5 block truncate text-xs text-side-mute">{user.role}</span>}
        </span>
      )}
    </Link>
  );
}

export function AppShell({ children, perms, user, alertCount }: Props) {
  const path = usePathname();
  const [collapsed, setCollapsed] = React.useState(false);
  const [palette, setPalette] = React.useState(false);
  const [drawer, setDrawer] = React.useState(false);
  const [fab, setFab] = React.useState(false);

  React.useEffect(() => {
    try { setCollapsed(localStorage.getItem("sb") === "1"); } catch {}
  }, []);
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => !v); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  React.useEffect(() => { setDrawer(false); setFab(false); }, [path]);

  const items = NAV.filter((n) => (!n.perm || perms.includes(n.perm)) && (!n.anyOf || n.anyOf.some((p) => perms.includes(p))));
  const mobilePrimary = items.filter((n) => n.primaryMobile);
  const toggle = () => {
    setCollapsed((c) => { try { localStorage.setItem("sb", c ? "0" : "1"); } catch {} return !c; });
  };

  const quick = [
    perms.includes("txn.write") && { href: "/transactions/new", label: "معاملة جديدة", icon: FilePlus2 },
    perms.includes("clients.write") && { href: "/clients/new", label: "عميل جديد", icon: UserPlus },
    perms.includes("docs.write") && { href: "/documents/new", label: "رفع مستند", icon: Upload },
    perms.includes("treasury.write") && { href: "/treasury?new=expense", label: "تسجيل مصروف", icon: Receipt },
    perms.includes("invoices.write") && { href: "/invoices/new", label: "فاتورة جديدة", icon: FileText },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Plus }[];

  return (
    <div className="min-h-dvh md:bg-side print:!bg-transparent">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 start-0 z-30 hidden flex-col print:!hidden bg-side transition-[width] md:flex",
          collapsed ? "w-[72px]" : "w-[17rem]",
        )}
      >
        <div className={cn("flex h-[4.5rem] items-center", collapsed ? "justify-center" : "px-5")}>
          <Brand compact={collapsed} onDark />
        </div>
        <ProfileHeader user={user} active={path === "/profile"} collapsed={collapsed} />
        <nav className="flex-1 overflow-y-auto px-2.5 pb-2"><NavGroups items={items} path={path} collapsed={collapsed} alertCount={alertCount} /></nav>
        <div className="border-t border-side-line p-2.5">
          <form action={signOut} className="mb-1">
            <button className={cn("flex h-9 w-full items-center gap-2 rounded-ctl px-3 text-xs text-side-mute transition-colors hover:bg-side-hover hover:text-white", collapsed && "justify-center px-0")} title="تسجيل الخروج" aria-label="تسجيل الخروج">
              <LogOut className="size-4" strokeWidth={1.75} />{!collapsed && "تسجيل الخروج"}
            </button>
          </form>
          <button
            onClick={toggle}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-ctl text-xs text-side-mute transition-colors hover:bg-side-hover hover:text-white"
            aria-label="طي القائمة"
          >
            {collapsed ? <ChevronsLeft className="size-4" strokeWidth={1.75} /> : <><ChevronsRight className="size-4" strokeWidth={1.75} /> طي القائمة</>}
          </button>
        </div>
      </aside>

      <div className={cn("transition-[padding] md:py-3 md:pe-3 print:!p-0", collapsed ? "md:ps-[72px]" : "md:ps-[17rem]")}>
       <div className="min-h-dvh bg-bg md:min-h-[calc(100dvh-1.5rem)] md:overflow-clip md:rounded-[28px] md:shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_30px_60px_-30px_rgba(0,0,0,0.6)] print:rounded-none print:shadow-none">
        {/* Topbar */}
        <header className="sticky top-0 z-20 print:hidden bg-bg/85 backdrop-blur-xl safe-t">
          <div className="flex h-16 items-center gap-2 px-3 md:px-10">
            <button className="rounded-md p-2 text-ink-2 hover:bg-mute-soft md:hidden" onClick={() => setDrawer(true)} aria-label="القائمة">
              <Menu className="size-5" strokeWidth={1.75} />
            </button>
            <Link href="/dashboard" className="md:hidden" aria-label="الصفحة الرئيسية"><LogoMark className="size-7" /></Link>
            <button
              onClick={() => setPalette(true)}
              className="group ms-auto flex h-11 min-w-0 items-center gap-3 rounded-2xl border border-line bg-surface ps-2 pe-3.5 text-sm text-ink-3 shadow-[0_1px_2px_rgba(13,22,38,0.05)] transition-all hover:border-navy/40 hover:shadow-[0_6px_18px_-10px_rgba(29,78,137,0.45)] md:ms-0 md:w-[30rem]"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-navy-soft text-navy"><Search className="size-4" strokeWidth={2} /></span>
              <span className="flex-1 truncate text-start">ابحث عن عميل، معاملة، مستند…</span>
            </button>
            <div className="hidden flex-1 md:block" />
            <Link href="/help" className="hidden size-10 items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-mute-soft sm:flex" aria-label="المساعدة" title="المساعدة والشرح"><CircleHelp className="size-5" strokeWidth={1.75} /></Link>
            <TopbarDisplay />
            <Link href="/alerts" className="relative rounded-xl p-2.5 text-ink-2 transition-colors hover:bg-mute-soft" aria-label="التنبيهات">
              <Bell className="size-5" strokeWidth={1.75} />
              {alertCount > 0 && (
                <span className="absolute -top-0.5 end-0 min-w-4 rounded-full bg-orange px-1 text-center text-[10px] font-semibold leading-4 text-white ring-2 ring-bg num">
                  {alertCount > 99 ? "99+" : alertCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[84rem] px-4 pb-28 pt-5 md:px-10 md:pb-14 md:pt-9">{children}</main>
       </div>
      </div>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="dlg-overlay absolute inset-0 bg-[#0a1c37]/55 backdrop-blur-[2px]" data-state="open" onClick={() => setDrawer(false)} />
          <div className="drawer-in absolute start-0 top-0 flex h-dvh max-h-dvh w-72 max-w-[85vw] flex-col overflow-hidden bg-side safe-t">
            <div className="flex h-16 items-center justify-between px-4">
              <div onClick={() => setDrawer(false)}><Brand onDark /></div>
              <button onClick={() => setDrawer(false)} className="rounded-lg p-1.5 text-side-ink hover:bg-side-hover" aria-label="إغلاق">
                <X className="size-5" strokeWidth={1.75} />
              </button>
            </div>
            <ProfileHeader user={user} active={path === "/profile"} />
            <nav className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-2"><NavGroups items={items} path={path} alertCount={alertCount} /></nav>
            <div className="shrink-0 border-t border-side-line p-3 safe-b">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1" />
                <form action={signOut}>
                  <button className="flex h-10 items-center justify-center gap-2 rounded-ctl border border-side-line px-3 text-sm text-side-ink hover:bg-side-hover hover:text-white" aria-label="تسجيل الخروج">
                    <LogOut className="size-4" strokeWidth={1.75} /> خروج
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile bottom nav + FAB */}
      <nav className="fixed inset-x-0 bottom-0 z-30 print:hidden border-t border-line bg-surface/90 backdrop-blur-xl md:hidden safe-b">
        <div className="grid grid-cols-4">
          {mobilePrimary.map((n) => {
            const active = isActive(path, n.href);
            return (
              <Link key={n.href} href={n.href} className={cn("relative flex h-16 flex-col items-center justify-center gap-0.5 text-xs", active ? "text-navy" : "text-ink-3")}>
                <n.icon className="size-5" strokeWidth={active ? 2 : 1.75} />
                {n.label}
                {n.href === "/alerts" && alertCount > 0 && (
                  <span className="absolute end-[22%] top-1.5 size-2 rounded-full bg-orange" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
      {quick.length > 0 && !drawer && (
        <div className="md:hidden print:hidden">
          {fab && <div className="fixed inset-0 z-30 bg-ink/30" onClick={() => setFab(false)} />}
          <div className="fixed end-4 z-40 flex flex-col items-end gap-2" style={{ bottom: "calc(env(safe-area-inset-bottom) + 72px)" }}>
            {fab &&
              quick.map((q, i) => (
                <Link key={q.href} href={q.href} className="fab-pop flex h-11 items-center gap-2 rounded-xl border border-line bg-surface ps-4 pe-3 text-sm shadow-[var(--shadow-pop)]" style={{ animationDelay: `${i * 40}ms` }}>
                  {q.label}
                  <q.icon className="size-4 text-navy" strokeWidth={1.75} />
                </Link>
              ))}
            <button
              onClick={() => setFab((v) => !v)}
              className="flex size-14 items-center justify-center rounded-2xl bg-orange text-white shadow-[0_14px_28px_-10px_rgba(207,72,17,0.7)] active:bg-orange-hover"
              aria-label="إضافة سريعة"
            >
              <Plus className={cn("size-6 transition-transform", fab && "rotate-45")} strokeWidth={2} />
            </button>
          </div>
        </div>
      )}

      <RouteProgress />
      <CommandPalette open={palette} onOpenChange={setPalette} pages={items.map((n) => ({ href: n.href, label: n.label, icon: n.icon }))} actions={quick} />
    </div>
  );
}
