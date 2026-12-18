import { SavedGrid } from "@/components/SavedGrid";

export const metadata = { title: "Watchlist · Coin Trench" };
export default function Page() {
  return <SavedGrid kind="watchlist" />;
}
