import { Suspense } from "react";
import { TokenView } from "@/components/TokenView";

export default async function Page({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  return (
    <Suspense>
      <TokenView key={mint} mint={mint} />
    </Suspense>
  );
}
