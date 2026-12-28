import React from "react";
import { AgentQuotePortal } from "@/components/portals/AgentQuotePortal";

export default async function AgentPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>;
}) {
  const params = await searchParams;
  return <AgentQuotePortal initialProductId={params.product} />;
}
