import { SavedGrid } from "@/components/SavedGrid";

export const metadata = { title: "Recent · Coin Trench" };
export default function Page() {
  return <SavedGrid kind="recent" />;
}
