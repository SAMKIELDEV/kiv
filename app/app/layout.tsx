import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppNav } from "@/app/components/AppNav";
import { getServerUser } from "@/lib/auth";
import { accountsLoginUrl, appReturnUrl } from "@/lib/config/urls";
import { originFromHeaders } from "@/lib/config/request-origin";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getServerUser();

  if (!user) {
    // The middleware normally redirects first and keeps the exact page; this
    // fallback only knows the app root.
    const origin = originFromHeaders(await headers());
    redirect(accountsLoginUrl(appReturnUrl(origin, "/app")));
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "var(--bg)",
        color: "var(--text-primary)",
        fontFamily: "'Plus Jakarta Sans', sans-serif",
      }}
    >
      <AppNav />

      <main
        style={{
          maxWidth: "680px",
          margin: "0 auto",
          paddingTop: "60px",
        }}
      >
        <div
          style={{
            padding: "40px 48px", // Defaulting to original desktop padding; we can re-add mobile logic if needed
          }}
        >
          <script
            id="user-data"
            type="application/json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(user) }}
          />
          {children}
        </div>
      </main>
    </div>
  );
}
