import { requirePortalUser } from "@/lib/session";
import { AppShell, type ShellNavGroup } from "@/components/app-shell";

const GROUPS: ShellNavGroup[] = [
  {
    label: "Overview",
    icon: "dashboard",
    links: [{ href: "/portal", label: "Overview", icon: "dashboard" }],
  },
  {
    label: "Our devices",
    icon: "devices",
    links: [{ href: "/portal/devices", label: "Our devices", icon: "devices" }],
  },
  {
    label: "Service history",
    icon: "work_orders",
    links: [
      {
        href: "/portal/work-orders",
        label: "Service history",
        icon: "work_orders",
      },
    ],
  },
  {
    label: "Support tickets",
    icon: "tickets",
    links: [
      { href: "/portal/tickets", label: "Support tickets", icon: "tickets" },
    ],
  },
  {
    label: "Invoices",
    icon: "invoices",
    links: [{ href: "/portal/invoices", label: "Invoices", icon: "invoices" }],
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
