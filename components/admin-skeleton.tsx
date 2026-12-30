import { Skeleton } from "@/components/ui/skeleton";

export default function AdminSkeleton() {
	return (
		<div className="mx-auto flex w-full max-w-5xl flex-col gap-8 p-2 sm:p-6">
			<div>
				<Skeleton className="mb-2 h-9 w-48" />
				<Skeleton className="h-5 w-72" />
			</div>
			<div className="grid gap-4 md:grid-cols-2">
				<Skeleton className="h-48 rounded-xl" />
				<Skeleton className="h-48 rounded-xl" />
			</div>
			<div className="space-y-2">
				{[...Array(4)].map((_, i) => (
					<Skeleton key={i} className="h-16 rounded-xl" />
				))}
			</div>
		</div>
	);
}
