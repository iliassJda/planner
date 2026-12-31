"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebar } from "@/components/ui/sidebar";

/** A menu link that swaps the page instead of loading the whole app again. */
export default function SidebarLink({ href, ...props }: ComponentProps<"a"> & { href: string }) {
	const pathname = usePathname();
	const { setOpenMobile } = useSidebar();

	// The page you are on: a plain link, which starts it afresh.
	if (pathname === href) return <a href={href} aria-current="page" {...props} />;

	return (
		<Link
			href={href}
			{...props}
			// On a phone the menu covers the page.
			onNavigate={() => setOpenMobile(false)}
		/>
	);
}
