import { requirePortalUser } from "@/lib/session";
import { AppShell, type ShellNavGroup } from "@/components/app-shell";

const GROUPS: ShellNavGroup[] = [
  {
    label: "Client Portal",
    links: [
      { href: "/portal", label: "Overview", icon: "dashboard" },
      { href: "/portal/devices", label: "Our devices", icon: "devices" },
      {
        href: "/portal/work-orders",
        label: "Service history",
        icon: "work_orders",
      },
      { href: "/portal/tickets", label: "Support tickets", icon: "tickets" },
      { href: "/portal/invoices", label: "Invoices", icon: "invoices" },
    ],
  },
];

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePortalUser();

  return (
    <AppShell
      groups={GROUPS}
      user={{ name: user.name, email: user.email }}
      roleLabel="Client Portal"
      brandSubtitle="Clinic & Hospital Service Portal"
      homeHref="/portal"
      theme="light"
      quickAction={{ href: "/portal/tickets/new", label: "Report device issue" }}
    >
      {children}
    </AppShell>
  );
}
