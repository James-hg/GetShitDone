"use client";

import { CategorySettings } from "@/features/categories/CategorySettings";
import { TimeZoneSettings } from "@/features/preferences/TimeZoneSettings";

export function SettingsPage() {
  return (
    <>
      <h1>Settings</h1>
      <TimeZoneSettings />
      <CategorySettings />
    </>
  );
}
