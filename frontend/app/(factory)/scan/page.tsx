import { ScanScreen, type ScanTab } from "./scan-screen";

const TABS = ["photo", "number", "qr"];
export default async function ScanPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "photo" } = await searchParams;
  return <ScanScreen initialTab={(TABS.includes(tab) ? tab : "photo") as ScanTab} />;
}
