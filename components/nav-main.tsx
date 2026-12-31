import {
	SidebarContent,
	SidebarGroup,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from "@/components/ui/sidebar";
import { userData, adminData } from "@/lib/sidebar_data";
import SidebarLink from "@/components/sidebar-link";
import { RoleName } from "@/types";

export default function NavMain({ role }: { role: RoleName }) {
	return (
		<SidebarGroup>
			<SidebarMenu>
				{role == "admin"
					? adminData.navMain.map((item) => (
							<SidebarMenuItem key={item.title}>
								<SidebarMenuButton asChild>
									<SidebarLink href={item.url} className="font-medium">
										{item.title}
									</SidebarLink>
								</SidebarMenuButton>
							</SidebarMenuItem>
						))
					: userData.navMain.map((item) => (
							<SidebarMenuItem key={item.title}>
								<SidebarMenuButton asChild>
									<SidebarLink href={item.url} className="font-medium">
										{item.title}
									</SidebarLink>
								</SidebarMenuButton>
							</SidebarMenuItem>
						))}
			</SidebarMenu>
		</SidebarGroup>
	);
}
