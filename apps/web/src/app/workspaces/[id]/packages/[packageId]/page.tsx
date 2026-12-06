"use client";
import { use } from "react";
import { PackageReview } from "@/components/PackageReview";

export default function PackageReviewPage({
  params,
}: {
  params: Promise<{ id: string; packageId: string }>;
}) {
  const { id, packageId } = use(params);
  return <PackageReview workspaceId={id} packageId={packageId} />;
}
