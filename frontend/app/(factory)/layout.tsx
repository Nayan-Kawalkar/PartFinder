import type { ReactNode } from "react";
import { Shell } from "@/components/shell";

export default function FactoryLayout({ children }: { children: ReactNode }) {
  return <Shell side="factory">{children}</Shell>;
}
