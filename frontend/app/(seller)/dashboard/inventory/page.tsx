import { StockManager } from "@/components/stock-manager";

export default function InventoryPage() {
  return <StockManager scope="seller" importHref="/dashboard/import" />;
}
