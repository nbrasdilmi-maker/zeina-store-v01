"use client";

import { useEffect } from "react";
import { AUTH_CHANGED_EVENT, readAnyUser } from "@/lib/client-session";
import { clearMyPermissions, loadMyPermissions } from "@/lib/api-client";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";

/**
 * يحمّل صلاحيات المستخدم الفعلية من الخادم مرة واحدة،
 * ويُحدّثها عند تغيّر الجلسة من تبويب آخر. لا يعرض شيئاً.
 */
export function PermissionsLoader() {
  useEffect(() => {
    const sync = () => {
      if (readAnyUser()) void loadMyPermissions(true);
      else clearMyPermissions();
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(AUTH_CHANGED_EVENT, sync);
    const user = readAnyUser();
    const offPermission = user
      ? subscribeToChannel(CHANNELS.user(user.id), "permission:changed", sync)
      : () => {};
    const offRole = user
      ? subscribeToChannel(CHANNELS.user(user.id), "role:changed", sync)
      : () => {};

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(AUTH_CHANGED_EVENT, sync);
      offPermission();
      offRole();
    };
  }, []);

  return null;
}
