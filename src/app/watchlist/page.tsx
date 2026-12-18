import { SavedGrid } from "@/components/SavedGrid";

export const metadata = { title: "Watchlist · Rugger" };
export default function Page() {
  return <SavedGrid kind="watchlist" />;
}
