import type { ReactNode } from "react";

/** Each admin page says who may open it: the sticker sheet needs a factory, the admin page an admin. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
