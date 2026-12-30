import { Link, useRouterState } from "@tanstack/react-router";
import {
  Banknote,
  BarChart3,
  FileBarChart,
  FileText,
  History,
  LayoutDashboard,
  Mail,
  Receipt,
  ReceiptText,
  Settings,
  UserRound,
  Users,
  ScrollText,
  Truck,
  WalletCards,
} from "lucide-react";
import { useAccount } from "./AccountControls";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const main = [
  { title: "Dashboard", to: "/", icon: LayoutDashboard },
  { title: "Profit & Loss", to: "/profitloss", icon: BarChart3 },
] as const;

const finance = [
  { title: "Revenue & Sales", to: "/documents", icon: ReceiptText },
  { title: "Expenses", to: "/profitloss", icon: Banknote },
  { title: "Reports", to: "/profitloss", icon: FileBarChart },
] as const;

const documents = [
  { title: "Quotation", type: "quotation", icon: FileText },
  { title: "Delivery Note", type: "delivery-note", icon: Truck },
  { title: "Tax Invoice", type: "tax-invoice", icon: Receipt },
  { title: "Statement of Account", to: "/statement-of-account", icon: ScrollText },
] as const;

export function AppSidebar() {
  const { state, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const path = useRouterState({ select: (r) => r.location.pathname });
  const close = () => setOpenMobile(false);
  const { access } = useAccount();

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border shadow-xl shadow-black/10"
    >
      <SidebarHeader className="relative border-b border-sidebar-border bg-sidebar/95 after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-gradient-to-r after:from-transparent after:via-sidebar-primary/60 after:to-transparent">
        <Link to="/" onClick={close} className="flex items-center justify-center gap-3 px-0.5 py-1">
          <span
            className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl ${
              collapsed ? "h-10 w-10" : "h-28 w-52"
            }`}
          >
            <img
              src="/ain-logo-3d.png"
              alt="AIN General Trading LLC"
              className="h-full w-full object-contain p-0.5"
            />
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="gap-1 px-1.5 py-2">
        <SidebarGroup>
          <SidebarGroupLabel className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
            Workspace
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {main.map((item) => {
                const active =
                  (item.title === "Dashboard" && path === "/") ||
                  (item.title === "Profit & Loss" && path === "/profitloss");
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.title}
                      className={
                        active
                          ? "relative bg-sidebar-accent text-sidebar-accent-foreground shadow-sm before:absolute before:inset-y-1 before:left-0 before:w-1 before:rounded-r-full before:bg-sidebar-primary hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                          : "text-sidebar-foreground/75 transition duration-200 hover:translate-x-0.5 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                      }
                    >
                      <Link to={item.to} onClick={close}>
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
            Documents
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {documents.map((item) => {
                if ("to" in item) {
                  const active = path === item.to;
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.title}
                        className={
                          active
                            ? "bg-brand text-brand-foreground hover:bg-brand hover:text-brand-foreground"
                            : undefined
                        }
                      >
                        <Link to={item.to} onClick={close}>
                          <item.icon className="h-4 w-4" />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }
                if ("disabled" in item) {
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton disabled tooltip={item.title}>
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }
                const active = path === `/create/${item.type}`;
                return (
                  <SidebarMenuItem key={item.type}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.title}
                      className={
                        active
                          ? "bg-brand text-brand-foreground hover:bg-brand hover:text-brand-foreground"
                          : undefined
                      }
                    >
                      <Link
                        to="/create/$type"
                        params={{ type: item.type }}
                        search={{ from: undefined }}
                        onClick={close}
                      >
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
            Records
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={path.startsWith("/documents/")}
                  tooltip="Document History"
                  className={
                    path.startsWith("/documents/")
                      ? "relative bg-sidebar-accent text-sidebar-accent-foreground shadow-sm before:absolute before:inset-y-1 before:left-0 before:w-1 before:rounded-r-full before:bg-sidebar-primary hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      : undefined
                  }
                >
                  <Link to="/documents" onClick={close}>
                    <History className="h-4 w-4" />
                    <span>Document History</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={path === "/recent-invoices"}
                  tooltip="Recent Invoices"
                  className={
                    path === "/recent-invoices"
                      ? "relative bg-sidebar-accent text-sidebar-accent-foreground shadow-sm before:absolute before:inset-y-1 before:left-0 before:w-1 before:rounded-r-full before:bg-sidebar-primary hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      : undefined
                  }
                >
                  <Link to="/recent-invoices" onClick={close}>
                    <Receipt className="h-4 w-4" />
                    <span>Recent Invoices</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={path === "/recent-emails"}
                  tooltip="Recent Emails"
                >
                  <Link to="/recent-emails" onClick={close}>
                    <Mail className="h-4 w-4" />
                    <span>Recent Emails</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
            Finance
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {finance.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    tooltip={item.title}
                    className="text-sidebar-foreground/75 transition duration-200 hover:translate-x-0.5 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                  >
                    <Link to={item.to} onClick={close}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip="Cash Flow"
                  className="text-sidebar-foreground/75 transition duration-200 hover:translate-x-0.5 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                >
                  <Link to="/" hash="cash-flow" onClick={close}>
                    <WalletCards className="h-4 w-4" />
                    <span>Cash Flow</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
            Directory
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={path === "/customers" || path.startsWith("/customers/")}
                  tooltip="Clients"
                >
                  <Link to="/customers" onClick={close}>
                    <Users className="h-4 w-4" />
                    <span>Clients</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
            Management
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {access?.isOwner ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={path === "/ain-control-access"}
                    tooltip="Owner panel"
                  >
                    <Link to="/ain-control-access" onClick={close}>
                      <Users className="h-4 w-4" />
                      <span>Team</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : (
                <SidebarMenuItem>
                  <SidebarMenuButton disabled tooltip="Team">
                    <Users className="h-4 w-4" />
                    <span>Team</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={path === "/my-profile"}
                  tooltip="My Profile"
                  className={
                    path === "/my-profile"
                      ? "relative bg-sidebar-accent text-sidebar-accent-foreground shadow-sm before:absolute before:inset-y-1 before:left-0 before:w-1 before:rounded-r-full before:bg-sidebar-primary hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/75 transition duration-200 hover:translate-x-0.5 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                  }
                >
                  <Link to="/my-profile" onClick={close}>
                    <UserRound className="h-4 w-4" />
                    <span>My Profile</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
            Settings
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={path === "/settings"}
                  tooltip="Workspace settings"
                  className={
                    path === "/settings"
                      ? "relative bg-sidebar-accent text-sidebar-accent-foreground shadow-sm before:absolute before:inset-y-1 before:left-0 before:w-1 before:rounded-r-full before:bg-sidebar-primary hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/75 transition duration-200 hover:translate-x-0.5 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                  }
                >
                  <Link to="/settings" onClick={close}>
                    <Settings className="h-4 w-4" />
                    <span>Workspace settings</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
