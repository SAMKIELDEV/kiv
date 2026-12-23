"use client";

import { useEffect } from "react";
import { AuthProvider as BaseAuthProvider, useAuthContext } from "@samkiel/authsdk/react";
import { accountsLoginUrl, appReturnUrl } from "@/lib/config/urls";

function AuthLogoutRedirect() {
  const { auth } = useAuthContext();
  useEffect(() => {
    const unsubscribe = auth.onAuthLogout(() => {
      if (typeof window === "undefined") return;
      // Skip the redirect on public pages — there's nothing to protect.
      const { origin, pathname, search } = window.location;
      if (!pathname.startsWith("/app")) return;
      // Any check-in draft is already saved on this device, so leaving the
      // page here loses nothing; the user comes back to the same page.
      window.location.replace(
        accountsLoginUrl(appReturnUrl(origin, `${pathname}${search}`), "session_expired"),
      );
    });
    return unsubscribe;
  }, [auth]);
  return null;
}

export function AuthProvider({
  children,
  baseUrl,
}: {
  children: React.ReactNode;
  baseUrl: string;
}) {
  return (
    // productSlug records a "Kiv" product session on the user's SAMKIEL ID so it
    // shows on the account products page with real activity.
    <BaseAuthProvider baseUrl={baseUrl} productSlug="kiv">
      <AuthLogoutRedirect />
      {children}
    </BaseAuthProvider>
  );
}
