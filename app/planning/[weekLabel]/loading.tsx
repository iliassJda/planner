import { Skeleton } from "@/components/ui/skeleton";

export default function PlanningLoading() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card px-4 pb-4 pt-2 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-2">
          <div className="flex min-h-11 items-center justify-between gap-4">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-9 w-36" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-11 w-11 rounded-lg" />
            <div className="flex flex-col items-center gap-2">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-4 w-44" />
            </div>
            <Skeleton className="h-11 w-11 rounded-lg" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6">
        <div className="space-y-3">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-6 w-16" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      </main>
    </div>
  );
}
