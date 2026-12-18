import { Board } from "@/components/Board";

export const metadata = { title: "Trending · Rugger" };
export default function Page() {
  return <Board only="trending" title="Trending" />;
}
