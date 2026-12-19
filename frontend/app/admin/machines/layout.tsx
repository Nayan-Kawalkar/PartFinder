import type { ReactNode } from "react";
import { SignedIn } from "@/components/session";

export default function StickerLayout({ children }: { children: ReactNode }) {
  return <SignedIn side="factory">{children}</SignedIn>;
}
