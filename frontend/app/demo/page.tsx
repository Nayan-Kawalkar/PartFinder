import { notFound } from "next/navigation";
import { USE_MOCKS } from "@/lib/api";
import { DemoEntry } from "./demo-entry";

export default function DemoPage() {
  if (!USE_MOCKS) notFound();
  return <DemoEntry />;
}
