import { PageSkeleton } from "@/components/shared/page-skeleton";

export default function RootLoading() {
  return (
    <main className="mx-auto w-full max-w-5xl p-6">
      <PageSkeleton />
    </main>
  );
}
