"use client";
import { useEffect, type ReactNode } from "react";
import { Shell } from "@/components/shell";
import { USE_MOCKS } from "@/lib/api";
import { keepSellerOpen } from "@/mocks/db";

export default function SellerLayout({ children }: { children: ReactNode }) {
  useEffect(() => (USE_MOCKS ? keepSellerOpen() : undefined), []);
  return <Shell side="seller">{children}</Shell>;
}
