import { Skeleton } from "@/components/ui/skeleton";

export default function UserSkeleton() {
	return (
		<div className="flex flex-col gap-6 sm:p-6">
			<div className="flex items-center gap-3 sm:gap-4">
				<Skeleton className="h-11 w-11 rounded-full sm:h-16 sm:w-16" />
				<div className="space-y-2">
					<Skeleton className="h-7 w-48 sm:h-9 sm:w-64" />
					<Skeleton className="h-5 w-40" />
				</div>
			</div>
			<div>
				<Skeleton className="mb-3 h-7 w-44" />
				<Skeleton className="h-52 rounded-xl" />
			</div>
			<Skeleton className="h-32 rounded-xl" />
			<div className="space-y-3">
				<Skeleton className="h-7 w-52" />
				{[...Array(3)].map((_, i) => (
					<Skeleton key={i} className="h-20 rounded-xl" />
				))}
			</div>
		</div>
	);
}
