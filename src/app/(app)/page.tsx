import { requireUser } from "@/lib/session";

export default async function DashboardPage() {
  const user = await requireUser();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Dashboard</h1>
      <p className="mt-2 text-sm text-gray-600">
        Signed in as {user.email}. Foundation phase: the registry modules
        (clients, sites, devices) are next.
      </p>
    </div>
  );
}
