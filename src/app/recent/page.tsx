import { SavedGrid } from "@/components/SavedGrid";

export const metadata = { title: "Recent · Rugger" };
export default function Page() {
  return <SavedGrid kind="recent" />;
}
