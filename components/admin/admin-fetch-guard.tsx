"use client";

import { useEffect } from "react";

export function AdminFetchGuard({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const originalFetch = window.fetch.bind(window);

    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      const input = args[0];
      const url =
        typeof input === "string"
          ? input
          : input instanceof Request
            ? input.url
            : "";

      if (
        response.status === 401 &&
        url.includes("/api/admin") &&
        !window.location.pathname.startsWith("/admin/login")
      ) {
        const from = encodeURIComponent(
          `${window.location.pathname}${window.location.search}`,
        );
        window.location.href = `/admin/login?from=${from}`;
      }

      return response;
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  return children;
}
