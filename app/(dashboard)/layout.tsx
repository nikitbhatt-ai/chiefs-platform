import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";

// Protected layout. Server-checks the Supabase session up front (in addition
// to middleware) so we can fetch the staff/clinic record once and pass real
// data into the sidebar / topbar.
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Look up the staff record + their clinic. We tolerate missing data so a
  // freshly invited admin who hasn't had their staff row created yet still
  // sees a usable shell instead of a crash.
  const { data: staff } = await supabase
    .from("staff")
    .select("full_name, role, clinic:clinics(name)")
    .eq("user_id", user.id)
    .maybeSingle();

  const clinicName =
    (staff?.clinic as { name?: string } | null)?.name ?? "Your Clinic";
  const fullName = staff?.full_name ?? user.email ?? "Account";
  const role = staff?.role ?? "member";

  return (
    <div className="flex min-h-screen bg-raemy-gray-bg">
      <Sidebar
        clinicName={clinicName}
        userName={fullName}
        userRole={role}
        userEmail={user.email ?? ""}
      />
      <div className="flex flex-1 flex-col">
        <Topbar />
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
