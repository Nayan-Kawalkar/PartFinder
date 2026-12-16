import type { ReactNode } from "react";
import { SignedIn } from "@/components/session";
import { Shell } from "@/components/shell";

export default function FactoryLayout({ children }: { children: ReactNode }) {
  return <SignedIn side="factory"><Shell side="factory">{children}</Shell></SignedIn>;
}
