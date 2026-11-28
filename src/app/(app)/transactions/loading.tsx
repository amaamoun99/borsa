import { ListPageSkeleton } from "@/components/skeleton";

export default function Loading() {
  return <ListPageSkeleton label="Loading transactions…" filters={3} />;
}
