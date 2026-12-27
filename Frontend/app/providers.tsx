"use client";

import React, { type ReactNode } from "react";
import { LocaleProvider } from "@/context/localeContext";

export function Providers({ children }: { children: ReactNode }) {
  return <LocaleProvider>{children}</LocaleProvider>;
}
