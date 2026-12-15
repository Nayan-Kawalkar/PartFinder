import { StockManager } from "@/components/stock-manager";

export default function SparesPage() {
  return <StockManager scope="factory" importHref="/spares/import" />;
}
