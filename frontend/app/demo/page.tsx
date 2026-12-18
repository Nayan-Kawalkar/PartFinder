import { notFound } from "next/navigation";
import { DEMO_LOGIN } from "@/lib/api";
import { DemoEntry } from "./demo-entry";

export default function DemoPage() {
  if (!DEMO_LOGIN) notFound();
  return <DemoEntry />;
}
