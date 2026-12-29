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

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/profitloss": "Profit & Loss",
  "/documents": "All Documents",
  "/customers": "Customers",
  "/settings": "Company Settings",
  "/ain-control-access": "Owner panel",
};

type HeaderPath = "/" | "/profitloss" | "/documents" | "/customers" | "/settings";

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

function QuickSearch({ onNavigate }: { onNavigate: (path: HeaderPath) => void }) {
  const [open, setOpen] = useState(false);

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
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search pages and actions…" />
        <CommandList>
          <CommandEmpty>No matching pages found.</CommandEmpty>
          <CommandGroup heading="Go to">
            <CommandItem
              onSelect={() => {
                setOpen(false);
                onNavigate("/");
              }}
            >
              Dashboard
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setOpen(false);
                onNavigate("/profitloss");
              }}
            >
              Profit &amp; Loss
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setOpen(false);
                onNavigate("/documents");
              }}
            >
              All Documents
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setOpen(false);
                onNavigate("/customers");
              }}
            >
              Customers
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setOpen(false);
                onNavigate("/settings");
              }}
            >
              Company Settings
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}

function NotificationsMenu() {
  const unreadCount = 5;

  return (
    <DropdownMenu>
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
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <p className="px-2 py-4 text-center text-sm text-muted-foreground">You’re all caught up.</p>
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProfileMenu() {
  const { user, openSignIn, loading } = useAccount();
  const signOut = useSignOut();
  const label = user?.email ?? "Account";
  const initials = user?.email?.slice(0, 1).toUpperCase() ?? null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#214B76] text-xs font-semibold text-white shadow-sm ring-1 ring-white/10 transition-colors hover:bg-[#2A5D8D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {initials ?? <UserRound className="h-4 w-4" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="truncate font-normal">{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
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

  function navigateTo(path: HeaderPath) {
    void navigate({ to: path });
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
        <NotificationsMenu />
        <ThemeToggle />
        <AppLauncher />
        <ProfileMenu />
      </div>
    </header>
  );
}
