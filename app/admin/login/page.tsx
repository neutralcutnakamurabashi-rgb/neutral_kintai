import { Suspense } from "react";

import { AdminLoginForm } from "@/components/admin/login-form";

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas">
          <p className="text-sm text-muted-foreground">読み込み中...</p>
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
