"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_APP_URL, resolveServiceOrigin } from "@/lib/config/urls";

const SERVER_ORIGIN = resolveServiceOrigin(process.env.NEXT_PUBLIC_APP_URL, DEFAULT_APP_URL);

const subscribe = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => SERVER_ORIGIN;

/**
 * The app's origin. Prerendered HTML uses NEXT_PUBLIC_APP_URL (or
 * production), so links built from it work before hydration; once hydrated,
 * it is the real window origin (localhost, previews).
 */
export function useAppOrigin(): string {
  return useSyncExternalStore(subscribe, getOrigin, getServerOrigin);
}
