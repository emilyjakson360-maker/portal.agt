import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  ChevronLeft,
  CloudSun,
  Grid2X2,
  MapPin,
  Moon,
  Search,
  Sun,
  UserRound,
} from "lucide-react";
import { useAccount, useSignOut } from "@/components/app/AccountControls";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "@/components/app/theme-context";
import { toast } from "sonner";
import {
  countUnreadActivities,
  listRecentWorkspaceActivity,
  type RecentActivity,
} from "@/lib/recent-activity";
import { useDocuments, useCustomers } from "@/lib/queries";
import { useProfitLossRecords } from "@/lib/profit-loss-queries";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/profitloss": "Profit & Loss",
  "/documents": "All Documents",
  "/customers": "Customers",
  "/settings": "Company Settings",
  "/ain-control-access": "Owner panel",
  "/statement-of-account": "Statement of Account",
  "/my-profile": "My Profile",
  "/recent-invoices": "AGT Docs",
};

const WORKSPACE_NOTIFICATIONS_ENABLED = false;

type HeaderPath =
  "/" | "/profitloss" | "/documents" | "/customers" | "/settings" | "/statement-of-account";

type WeatherSummary = {
  place: string;
  temperature: number;
  label: string;
};

function weatherLabel(code: number): string {
  if (code === 0) return "Clear";
  if (code === 1 || code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Conditions unavailable";
}

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const Icon = isDark ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      title={`Switch to ${isDark ? "light" : "dark"} theme`}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand-foreground transition-colors hover:bg-brand-foreground/10 hover:text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );
}

function LocationWeather() {
  const [weather, setWeather] = useState<WeatherSummary | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadWeather(latitude: number, longitude: number) {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: "temperature_2m,weather_code",
      timezone: "auto",
    });
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (!response.ok) throw new Error("Weather service could not be reached.");
    const payload: unknown = await response.json();
    if (typeof payload !== "object" || payload === null || !("current" in payload)) {
      throw new Error("Weather service returned an invalid response.");
    }

    const result = payload as {
      timezone?: unknown;
      current?: { temperature_2m?: unknown; weather_code?: unknown };
    };
    const temperature = result.current?.temperature_2m;
    const code = result.current?.weather_code;
    if (typeof temperature !== "number" || typeof code !== "number") {
      throw new Error("Current weather is unavailable for this location.");
    }

    let place = "Location set";
    if (typeof result.timezone === "string") {
      const zoneName = result.timezone.split("/").pop()?.replace(/_/g, " ");
      const offset = new Intl.DateTimeFormat(undefined, {
        timeZone: result.timezone,
        timeZoneName: "short",
      })
        .formatToParts(new Date())
        .find((part) => part.type === "timeZoneName")?.value;
      if (zoneName) place = `${zoneName}${offset ? ` (${offset})` : ""}`;
    }

    setWeather({ place, temperature, label: weatherLabel(code) });
  }

  function setLocation() {
    if (!navigator.geolocation) {
      toast.error("Location is not supported by this browser.");
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        loadWeather(position.coords.latitude, position.coords.longitude)
          .catch((error: unknown) => {
            toast.error(error instanceof Error ? error.message : "Could not load local weather.");
          })
          .finally(() => setLoading(false));
      },
      (error) => {
        setLoading(false);
        const message =
          error.code === error.PERMISSION_DENIED
            ? "Location permission was denied. Allow location access in your browser and try again."
            : error.code === error.TIMEOUT
              ? "Location request timed out. Please try again."
              : "Your location could not be determined. Please try again.";
        toast.error(message);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  return (
    <div className="hidden items-center gap-2 border-l border-brand-foreground/15 pl-3 lg:flex">
      <MapPin className="h-4 w-4 shrink-0 text-brand-foreground/80" aria-hidden />
      <div className="min-w-0 max-w-36 leading-tight">
        <p className="truncate text-[10px] font-medium">
          {weather?.place ?? "Location unavailable"}
        </p>
        <p className="truncate text-[9px] text-brand-foreground/65">
          {weather
            ? `${weather.label} · ${Math.round(weather.temperature)}°C`
            : "Weather unavailable"}
        </p>
      </div>
      {!weather && (
        <button
          type="button"
          onClick={setLocation}
          disabled={loading}
          className="shrink-0 rounded-full border border-brand-foreground/25 px-2 py-1 text-[9px] font-medium transition-colors hover:bg-brand-foreground/10 disabled:opacity-60"
        >
          {loading ? "Loading…" : "Set location"}
        </button>
      )}
      {weather && (
        <button
          type="button"
          onClick={setLocation}
          disabled={loading}
          aria-label="Refresh location and weather"
          title="Refresh location and weather"
          className="rounded-full p-1 transition-colors hover:bg-brand-foreground/10 disabled:opacity-60"
        >
          <CloudSun className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const time = now
    ? new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      }).format(now)
    : "--:--";
  const date = now
    ? new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }).format(now)
    : "";

  return (
    <div className="hidden shrink-0 flex-col items-end leading-tight xl:flex">
      <span className="text-[11px] font-semibold tabular-nums">{time}</span>
      <span className="text-[9px] text-brand-foreground/65">{date}</span>
    </div>
  );
}

type SearchNavigation = {
  path: HeaderPath | "/documents/$id";
  params?: { id: string };
  search?: Record<string, string>;
};

function QuickSearch({ onNavigate }: { onNavigate: (navigation: SearchNavigation) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { data: documents = [] } = useDocuments(open);
  const { data: customers = [] } = useCustomers();
  const { data: profitRecords = [] } = useProfitLossRecords(open);

  const normalizedQuery = query.trim().toLowerCase();
  const matchingDocuments = normalizedQuery
    ? documents
        .filter((document) =>
          [
            document.number,
            document.customer.company_name,
            document.reference,
            document.quotation_ref,
            document.customer.contact_person,
          ]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(normalizedQuery)),
        )
        .slice(0, 8)
    : [];
  const matchingProfitRecords = normalizedQuery
    ? profitRecords
        .filter((record) =>
          [record.invoice_number, record.customer_name, record.po_number]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(normalizedQuery)),
        )
        .slice(0, 8)
    : [];
  const matchingCustomers = normalizedQuery
    ? customers
        .filter((customer) =>
          [
            customer.company_name,
            customer.contact_person,
            customer.phone,
            customer.email,
            customer.trn,
          ]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(normalizedQuery)),
        )
        .slice(0, 8)
    : [];

  function closeAndNavigate(navigation: SearchNavigation) {
    setOpen(false);
    setQuery("");
    onNavigate(navigation);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search pages"
        title="Search pages (Ctrl+K)"
        className="inline-flex h-9 items-center gap-2 rounded-md border border-brand-foreground/20 px-2 text-xs transition-colors hover:bg-brand-foreground/10 sm:px-3"
      >
        <Search className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">Search</span>
        <kbd className="hidden rounded border border-brand-foreground/20 px-1 text-[9px] sm:inline">
          Ctrl K
        </kbd>
      </button>
      <CommandDialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) setQuery("");
        }}
      >
        <CommandInput
          value={query}
          onValueChange={setQuery}
          placeholder="Search invoices, documents, customers, pages…"
        />
        <CommandList>
          <CommandEmpty>No matching results found.</CommandEmpty>
          <CommandGroup heading="Go to">
            <CommandItem
              onSelect={() => {
                closeAndNavigate({ path: "/" });
              }}
            >
              Dashboard
            </CommandItem>
            <CommandItem
              onSelect={() => {
                closeAndNavigate({ path: "/profitloss", search: { month: "all" } });
              }}
            >
              Profit &amp; Loss
            </CommandItem>
            <CommandItem
              onSelect={() => {
                closeAndNavigate({ path: "/documents" });
              }}
            >
              All Documents
            </CommandItem>
            <CommandItem
              onSelect={() => {
                closeAndNavigate({ path: "/customers" });
              }}
            >
              Customers
            </CommandItem>
            <CommandItem
              onSelect={() => {
                closeAndNavigate({ path: "/settings" });
              }}
            >
              Company Settings
            </CommandItem>
            <CommandItem
              onSelect={() => {
                closeAndNavigate({ path: "/statement-of-account" });
              }}
            >
              Statement of Account
            </CommandItem>
          </CommandGroup>
          {normalizedQuery && matchingProfitRecords.length > 0 && (
            <CommandGroup heading="Invoices in Profit &amp; Loss">
              {matchingProfitRecords.map((record) => (
                <CommandItem
                  key={`profit-${record.id}`}
                  value={`${record.invoice_number} ${record.customer_name} ${record.po_number}`}
                  onSelect={() =>
                    closeAndNavigate({
                      path: "/profitloss",
                      search: { month: "all", q: record.invoice_number, highlight: record.id },
                    })
                  }
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{record.invoice_number}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {record.customer_name}
                    </span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {normalizedQuery && matchingDocuments.length > 0 && (
            <CommandGroup heading="Documents">
              {matchingDocuments.map((document) => (
                <CommandItem
                  key={`document-${document.id}`}
                  value={`${document.number} ${document.customer.company_name} ${document.type}`}
                  onSelect={() =>
                    closeAndNavigate({
                      path: "/documents/$id",
                      params: { id: document.id },
                    })
                  }
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{document.number}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {document.customer.company_name || "Unnamed customer"}
                    </span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {normalizedQuery && matchingCustomers.length > 0 && (
            <CommandGroup heading="Customers">
              {matchingCustomers.map((customer) => (
                <CommandItem
                  key={`customer-${customer.id}`}
                  value={`${customer.company_name} ${customer.contact_person} ${customer.phone} ${customer.email}`}
                  onSelect={() =>
                    closeAndNavigate({
                      path: "/customers",
                      search: { highlight: customer.id },
                    })
                  }
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{customer.company_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[customer.contact_person, customer.phone].filter(Boolean).join(" · ") ||
                        "Saved customer"}
                    </span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}

function NotificationsMenu() {
  const { user } = useAccount();
  const userId = user?.id;
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [lastSeen, setLastSeen] = useState<string | null>(() =>
    typeof window !== "undefined" && user?.id
      ? window.localStorage.getItem(`ain.notifications.last-seen:${user.id}`)
      : null,
  );

  useEffect(() => {
    if (!userId) {
      setActivities([]);
      setActivityError(null);
      setLoading(false);
      setLastSeen(null);
      return;
    }
    const key = `ain.notifications.last-seen:${userId}`;
    setLastSeen(typeof window !== "undefined" ? window.localStorage.getItem(key) : null);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let requestPending = false;
    let timer: number | undefined;
    const controller = new AbortController();

    async function load() {
      if (!active || requestPending) return;
      requestPending = true;
      setLoading(true);
      let succeeded = false;
      try {
        const items = await listRecentWorkspaceActivity(controller.signal);
        if (active) {
          setActivities(items);
          setActivityError(null);
          succeeded = true;
        }
      } catch (error) {
        if (active) {
          setActivityError(
            error instanceof Error ? error.message : "Could not load workspace activity.",
          );
        }
      } finally {
        requestPending = false;
        if (active) {
          setLoading(false);
          if (succeeded) timer = window.setTimeout(() => void load(), 30000);
        }
      }
    }

    function onOnline() {
      if (timer !== undefined) window.clearTimeout(timer);
      void load();
    }

    void load();
    window.addEventListener("online", onOnline);
    return () => {
      active = false;
      controller.abort();
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
    };
  }, [userId]);

  const unreadCount = countUnreadActivities(activities, lastSeen);

  function markAsRead() {
    if (!user) return;
    const seenAt = new Date().toISOString();
    window.localStorage.setItem(`ain.notifications.last-seen:${user.id}`, seenAt);
    setLastSeen(seenAt);
  }

  function relativeTime(value: string): string {
    const elapsed = Date.now() - Date.parse(value);
    if (!Number.isFinite(elapsed) || elapsed < 0) return "Just now";
    const minutes = Math.floor(elapsed / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return days < 7 ? `${days}d ago` : new Date(value).toLocaleDateString();
  }

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) markAsRead();
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Notifications"
          title="Notifications"
          className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#214B76] text-white shadow-sm transition-colors hover:bg-[#2A5D8D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unreadCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EF3B57] px-1 text-[9px] font-bold leading-none text-white ring-2 ring-brand">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[340px] p-0">
        <DropdownMenuLabel className="px-3 py-3">Recent workspace activity</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {loading && activities.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">Loading activity…</p>
        ) : (
          <>
            {activityError && (
              <p role="alert" className="px-3 py-3 text-sm text-destructive">
                Could not refresh recent activity: {activityError}
              </p>
            )}
            {activities.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {activityError ? "Activity is unavailable right now." : "No recent activity."}
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto py-1">
                {activities.map((item) => (
                  <DropdownMenuItem key={item.id} asChild className="cursor-pointer px-3 py-2">
                    <Link to={item.href} className="flex items-start gap-3">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#EF3B57]" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium leading-tight">
                          {item.action}: {item.subject}
                        </span>
                        {item.detail && (
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                            {item.detail}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {relativeTime(item.occurredAt)}
                      </span>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </div>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AppLauncher() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Open apps"
          title="Open apps"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand-foreground transition-colors hover:bg-brand-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Grid2X2 className="h-[18px] w-[18px]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>Quick links</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/">Dashboard</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/profitloss">Profit &amp; Loss</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/documents">All Documents</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/customers">Customers</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/settings">Company Settings</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/statement-of-account">Statement of Account</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProfileMenu() {
  const { user, openSignIn, loading } = useAccount();
  const signOut = useSignOut();
  const label = user?.email ?? "Account";
  const fullName =
    typeof user?.user_metadata.full_name === "string" ? user.user_metadata.full_name : "";
  const profileImage =
    typeof user?.user_metadata.profile_image === "string" ? user.user_metadata.profile_image : null;
  const initials =
    (fullName || user?.email || "U")
      .split(/[\s@]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#214B76] text-xs font-semibold text-white shadow-sm ring-1 ring-white/10 transition-colors hover:bg-[#2A5D8D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {user ? (
            <Avatar className="h-9 w-9">
              {profileImage && <AvatarImage src={profileImage} alt={fullName || label} />}
              <AvatarFallback className="bg-[#214B76] text-xs font-semibold text-white">
                {initials}
              </AvatarFallback>
            </Avatar>
          ) : (
            <UserRound className="h-4 w-4" />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="truncate font-normal">{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user && (
          <DropdownMenuItem asChild>
            <Link to="/my-profile">
              <UserRound className="h-4 w-4" />
              My Profile
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          disabled={loading}
          onSelect={() => {
            if (user) void signOut();
            else openSignIn();
          }}
        >
          {user ? "Sign out" : "Sign in"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BackButton() {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) window.history.back();
        else void navigate({ to: "/" });
      }}
      aria-label="Go back"
      title="Go back"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#F3A63B] text-[#17243D] shadow-sm transition-colors hover:bg-[#F7B85B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
    </button>
  );
}

export function AppHeader() {
  const path = useRouterState({ select: (router) => router.location.pathname });
  const navigate = useNavigate();
  const pageTitle =
    pageTitles[path] ?? (path.startsWith("/create/") ? "Create document" : "AIN Documents");

  function navigateTo(navigation: SearchNavigation) {
    if (navigation.path === "/documents/$id" && navigation.params) {
      void navigate({ to: "/documents/$id", params: navigation.params });
      return;
    }
    if (navigation.path === "/profitloss") {
      void navigate({
        to: "/profitloss",
        search: navigation.search as { month?: string; q?: string; highlight?: string },
      });
      return;
    }
    if (navigation.path === "/customers") {
      void navigate({ to: "/customers", search: navigation.search as { highlight?: string } });
      return;
    }
    void navigate({ to: navigation.path });
  }

  return (
    <header className="brand-rule sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b border-brand-foreground/15 bg-brand px-3 text-brand-foreground print:hidden sm:gap-3 sm:px-6">
      <BackButton />
      <SidebarTrigger className="shrink-0 rounded-lg text-brand-foreground hover:bg-brand-foreground/10 hover:text-brand-foreground" />
      <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
        <span className="hidden font-semibold tracking-wide sm:inline">AIN FINANCE</span>
        <span className="hidden text-brand-foreground/40 sm:inline">/</span>
        <span className="truncate font-semibold">{pageTitle}</span>
      </div>
      <Clock />
      <LocationWeather />
      <div className="flex shrink-0 items-center gap-0.5 border-l border-brand-foreground/15 pl-2 sm:gap-1 sm:pl-3">
        <QuickSearch onNavigate={navigateTo} />
        {WORKSPACE_NOTIFICATIONS_ENABLED && <NotificationsMenu />}
        <ThemeToggle />
        <AppLauncher />
        <ProfileMenu />
      </div>
    </header>
  );
}
