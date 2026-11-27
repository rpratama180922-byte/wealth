import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  Layers,
  ArrowLeftRight,
  Globe,
  Building2,
  Filter,
  Sparkles,
  Calculator,
  CandlestickChart,
  Coins,
  PieChart,
  ShieldAlert,
  FlaskConical,
  Bookmark,
  BookOpen,
  FileSpreadsheet,
  Database,
  Settings,
  Search,
  Sun,
  Moon,
  LogIn,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Info,
  RefreshCw,
} from 'lucide-react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { formatIDR, formatPct } from '../../lib/finance.ts';

interface NavGroup {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Ringkasan & Portofolio',
    items: [
      { to: '/dashboard', label: 'Dasbor', icon: LayoutDashboard },
      { to: '/portfolio', label: 'Portofolio', icon: Briefcase },
      { to: '/holdings', label: 'Kepemilikan', icon: Layers },
      { to: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Pasar & Emiten BEI',
    items: [
      { to: '/markets', label: 'Pasar BEI', icon: Globe },
      { to: '/stocks', label: 'Daftar Saham', icon: Building2 },
      { to: '/screener', label: 'Screener', icon: Filter },
      { to: '/dividends', label: 'Dividen & Aksi', icon: Coins },
      { to: '/sectors', label: 'Intelijen Sektor', icon: PieChart },
    ],
  },
  {
    label: 'Riset & Kuantitatif',
    items: [
      { to: '/research', label: 'Riset & AI', icon: Sparkles },
      { to: '/valuation', label: 'Lab Valuasi', icon: Calculator },
      { to: '/technical', label: 'Analisis Teknikal', icon: CandlestickChart },
      { to: '/risk', label: 'Analitik Risiko', icon: ShieldAlert },
      { to: '/backtest', label: 'Backtesting', icon: FlaskConical },
    ],
  },
  {
    label: 'Alat & Operasi',
    items: [
      { to: '/watchlists', label: 'Watchlist & Alert', icon: Bookmark },
      { to: '/journal', label: 'Jurnal Investasi', icon: BookOpen },
      { to: '/reports', label: 'Pusat Laporan', icon: FileSpreadsheet },
      { to: '/data-center', label: 'Operasi Data', icon: Database },
      { to: '/settings', label: 'Pengaturan', icon: Settings },
    ],
  },
];

export function TerminalShell({ children }: { children: React.ReactNode }) {
  const {
    theme,
    toggleTheme,
    user,
    isAuthenticated,
    signInWithGoogle,
    signOutUser,
    stocks,
    portfolios,
    activePortfolioId,
    setActivePortfolioId,
    overview,
    syncingLive,
    syncLiveMarket,
    toasts,
    dismissToast,
  } = useTerminal();

  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [dbStatus, setDbStatus] = useState<{
    state: 'checking' | 'connected' | 'error';
    latencyMs: number | null;
    checkedAt: string | null;
  }>({ state: 'checking', latencyMs: null, checkedAt: null });
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  const checkDbConnectivity = async (signal?: AbortSignal) => {
    setDbStatus((prev) => ({ ...prev, state: 'checking' }));
    try {
      const res = await fetch('/api/health/db', { signal });
      const data = (await res.json().catch(() => ({}))) as {
        connected?: boolean;
        latencyMs?: number;
        checkedAt?: string;
      };
      if (res.ok && data.connected) {
        setDbStatus({
          state: 'connected',
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : null,
          checkedAt: data.checkedAt ?? null,
        });
      } else {
        setDbStatus({ state: 'error', latencyMs: null, checkedAt: data.checkedAt ?? null });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setDbStatus({ state: 'error', latencyMs: null, checkedAt: null });
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    checkDbConnectivity(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stocks.slice(0, 6);
    return stocks
      .filter(
        (s) =>
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.sectorName.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [searchQuery, stocks]);

  const ihsg = overview?.indices.find((i) => i.symbol === '^JKSE');

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] dark:bg-[#0A111D] text-[#0F172A] dark:text-[#E8EEF5]">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[1px] lg:hidden transition-opacity duration-150"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Left Navigation Rail */}
      <aside
        className={`print:hidden fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col bg-white dark:bg-[#0E1726] border-r border-[#E2E8F0] dark:border-[#1F2F46] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'w-[68px]' : 'w-[244px]'} shrink-0`}
        aria-label="Navigasi Utama"
      >
        {/* Brand Header */}
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#1F2F46] shrink-0">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/50"
            aria-label="WealthTerminal Beranda"
          >
            <div className="w-8 h-8 rounded-md bg-[#0F172A] dark:bg-[#3978E8] border border-[#1E293B] dark:border-[#4F8DF5] flex items-center justify-center shrink-0">
              <span className="font-heading font-semibold text-xs tracking-tight text-white">WT</span>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-heading font-semibold text-[13.5px] leading-tight tracking-tight text-[#0F172A] dark:text-[#E8EEF5] truncate">
                  WealthTerminal
                </div>
                <div className="text-[11px] text-[#475569] dark:text-[#8FA3BC] truncate">
                  IDX Wealth Intelligence
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Perluas bilah sisi' : 'Ciutkan bilah sisi'}
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-md border border-[#E2E8F0] dark:border-[#1F2F46] text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5] hover:bg-[#F8FAFC] dark:hover:bg-[#17253B] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu navigasi"
            className="lg:hidden w-9 h-9 flex items-center justify-center rounded-md text-[#475569] dark:text-[#8FA3BC] hover:bg-[#F8FAFC] dark:hover:bg-[#17253B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Portfolio Switcher inside Drawer */}
        {!collapsed && portfolios.length > 0 && (
          <div className="sm:hidden px-3 py-2 border-b border-[#E2E8F0] dark:border-[#1F2F46] bg-[#F8FAFC] dark:bg-[#0B1322]">
            <label htmlFor="mobile-portfolio-select" className="block text-[10px] font-medium text-[#475569] dark:text-[#8FA3BC] mb-1">
              Portofolio Aktif
            </label>
            <select
              id="mobile-portfolio-select"
              value={activePortfolioId}
              onChange={(e) => setActivePortfolioId(e.target.value)}
              className="wt-select w-full"
            >
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* IHSG Live Benchmark Strip */}
        {!collapsed && ihsg && (
          <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#1F2F46] bg-[#F8FAFC] dark:bg-[#0B1322]">
            <div className="flex items-center justify-between text-[11px] gap-1">
              <span className="font-medium text-[#475569] dark:text-[#8FA3BC]">IHSG (^JKSE)</span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    ihsg.changePct >= 0
                      ? 'text-[#0D946C] dark:text-[#16A37B]'
                      : 'text-[#D63C49] dark:text-[#E15B64]'
                  }`}
                >
                  {formatPct(ihsg.changePct)}
                </span>
                <button
                  type="button"
                  onClick={() => syncLiveMarket()}
                  disabled={syncingLive}
                  aria-label="Sinkronkan data live BEI"
                  title="Sinkronkan harga live IHSG & saham BEI"
                  className="p-1 rounded text-[#475569] dark:text-[#8FA3BC] hover:text-[#2563EB] dark:hover:text-[#3978E8] disabled:opacity-50 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40"
                >
                  <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between mt-0.5">
              <span className="font-mono tabular-nums text-[13px] font-semibold text-[#0F172A] dark:text-[#E8EEF5]">
                {ihsg.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })}
              </span>
              <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#8FA3BC]">
                {ihsg.priceDate ?? '—'}
              </span>
            </div>
          </div>
        )}

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#64748B] dark:text-[#7E92AC]">
                  {group.label}
                </div>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-2.5 h-8 rounded-md text-xs font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40 ${
                            isActive
                              ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#3978E8]/16 dark:text-[#84B9FF] border border-[#BFDBFE] dark:border-[#3978E8]/35'
                              : 'text-[#475569] dark:text-[#8FA3BC] hover:bg-[#F8FAFC] dark:hover:bg-[#17253B] hover:text-[#0F172A] dark:hover:text-[#E8EEF5] border border-transparent'
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom Storage Mode */}
        {!collapsed && (
          <div className="px-3.5 py-2.5 border-t border-[#E2E8F0] dark:border-[#1F2F46] text-[11px] text-[#475569] dark:text-[#8FA3BC]">
            <div className="font-medium text-[#0F172A] dark:text-[#E8EEF5]">
              {isAuthenticated ? 'Cloud SQL PostgreSQL' : 'Mode Pratinjau Lokal'}
            </div>
            <div className="truncate mt-0.5">
              {isAuthenticated ? user?.email : 'Masuk Google untuk sinkronisasi'}
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Single-Row Top Bar */}
        <header className="print:hidden sticky top-0 z-30 h-11 sm:h-14 bg-white/95 dark:bg-[#0E1726]/95 backdrop-blur-sm border-b border-[#E2E8F0] dark:border-[#1F2F46] px-2.5 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Left Zone: Mobile toggle + Global Stock Search */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 flex-1 min-w-0 max-w-md" ref={searchWrapRef}>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center rounded-md border border-[#E2E8F0] dark:border-[#1F2F46] bg-[#F8FAFC] dark:bg-[#0B1322] text-[#475569] dark:text-[#8FA3BC] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40"
            >
              <Menu className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            <div className="relative flex-1 min-w-0">
              <Search className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#64748B] dark:text-[#8FA3BC] absolute left-2 sm:left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="global-stock-search" className="sr-only">
                Cari emiten BEI berdasarkan ticker atau nama perusahaan
              </label>
              <input
                id="global-stock-search"
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults.length > 0) {
                    navigate(`/stocks/${searchResults[0].symbol}`);
                    setSearchOpen(false);
                    setSearchQuery('');
                  } else if (e.key === 'Escape') {
                    setSearchOpen(false);
                  }
                }}
                placeholder="Cari saham (BBCA...)"
                className="wt-input w-full pl-6 sm:pl-8 pr-2 sm:pr-3 placeholder:text-[#64748B] dark:placeholder:text-[#7E92AC]"
              />

              {searchOpen && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-9 z-50 bg-white dark:bg-[#111C2D] border border-[#E2E8F0] dark:border-[#2E4362] rounded-lg shadow-lg max-h-80 overflow-y-auto">
                  {searchResults.map((s) => (
                    <button
                      key={s.symbol}
                      type="button"
                      onClick={() => {
                        navigate(`/stocks/${s.symbol}`);
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#F8FAFC] dark:hover:bg-[#17253B] border-b last:border-b-0 border-[#E2E8F0]/70 dark:border-[#1F2F46]/70 transition-colors duration-120"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                            {s.symbol}
                          </span>
                          <span className="text-[11px] text-[#475569] dark:text-[#8FA3BC] truncate">
                            {s.sectorName}
                          </span>
                        </div>
                        <div className="text-xs text-[#0F172A] dark:text-[#E8EEF5] truncate">{s.name}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums text-xs font-medium">{formatIDR(s.close)}</div>
                        <div
                          className={`font-mono tabular-nums text-[11px] ${
                            s.changePct >= 0
                              ? 'text-[#0D946C] dark:text-[#16A37B]'
                              : 'text-[#D63C49] dark:text-[#E15B64]'
                          }`}
                        >
                          {formatPct(s.changePct)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Zone: DB Status + Active Portfolio Switcher + Theme + Auth */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="db-status-indicator"
              onClick={() => checkDbConnectivity()}
              title={
                dbStatus.state === 'connected'
                  ? `Cloud SQL PostgreSQL terhubung (${dbStatus.latencyMs ?? 0} ms) — Klik untuk verifikasi ulang`
                  : dbStatus.state === 'error'
                    ? 'Koneksi Cloud SQL terputus — Klik untuk coba ulang'
                    : 'Memeriksa koneksi Cloud SQL PostgreSQL...'
              }
              aria-label={
                dbStatus.state === 'connected'
                  ? `Status koneksi database Cloud SQL: Terhubung (${dbStatus.latencyMs ?? 0} ms)`
                  : dbStatus.state === 'error'
                    ? 'Status koneksi database Cloud SQL: Terputus'
                    : 'Status koneksi database Cloud SQL: Memeriksa'
              }
              className="wt-btn-secondary !px-2 sm:!px-2.5"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  dbStatus.state === 'connected'
                    ? 'bg-[#16A37B]'
                    : dbStatus.state === 'error'
                      ? 'bg-[#E15B64]'
                      : 'bg-[#E5A33D] animate-pulse'
                }`}
                aria-hidden="true"
              />
              <span className="hidden md:inline">
                {dbStatus.state === 'connected'
                  ? 'Cloud SQL'
                  : dbStatus.state === 'error'
                    ? 'DB Terputus'
                    : 'Cek DB...'}
              </span>
              {dbStatus.state === 'connected' && dbStatus.latencyMs !== null && (
                <span className="hidden xl:inline font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#8FA3BC]">
                  {dbStatus.latencyMs}ms
                </span>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-1.5">
              <label htmlFor="active-portfolio-select" className="sr-only">
                Pilih portofolio aktif
              </label>
              <select
                id="active-portfolio-select"
                value={activePortfolioId}
                onChange={(e) => setActivePortfolioId(e.target.value)}
                className="wt-select max-w-[240px]"
              >
                {portfolios.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
              className="wt-btn-secondary !w-7 sm:!w-8 !px-0"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={signOutUser}
                aria-label="Keluar dari akun Google"
                className="wt-btn-secondary !px-2 sm:!px-2.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Keluar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                aria-label="Masuk dengan akun Google untuk sinkronisasi cloud"
                className="wt-btn-primary !px-2 sm:!px-3"
              >
                <LogIn className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden xs:inline sm:inline">Masuk Google</span>
                <span className="xs:hidden sm:hidden">Masuk</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Scrollable Canvas */}
        <main className="flex-1 min-w-0 p-2.5 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto space-y-3 sm:space-y-5 overflow-x-hidden">
          {children}
        </main>
      </div>

      {/* Toast Container */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-2.5 p-3 rounded-lg border bg-white dark:bg-[#111C2D] border-[#E2E8F0] dark:border-[#2E4362] shadow-lg text-xs"
            >
              {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#16A37B] shrink-0 mt-0.5" />}
              {t.type === 'error' && <AlertCircle className="w-4 h-4 text-[#E15B64] shrink-0 mt-0.5" />}
              {t.type === 'info' && <Info className="w-4 h-4 text-[#3978E8] shrink-0 mt-0.5" />}
              <div className="flex-1 text-[#0F172A] dark:text-[#E8EEF5] leading-relaxed">{t.text}</div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Tutup notifikasi"
                className="text-[#475569] dark:text-[#8FA3BC] hover:text-[#0F172A] dark:hover:text-[#E8EEF5] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3978E8]/40"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
