import { ListPageSkeleton } from "@/components/skeleton";

export default function Loading() {
  return <ListPageSkeleton label="Loading holdings…" filters={4} />;
}
