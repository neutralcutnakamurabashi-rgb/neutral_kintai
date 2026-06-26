import { AdminFetchGuard } from "@/components/admin/admin-fetch-guard";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminFetchGuard>{children}</AdminFetchGuard>;
}
