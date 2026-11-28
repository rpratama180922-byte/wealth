import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { fetchJson } from '../lib/apiClient.ts';
import {
  reconcilePortfolioLedger,
  type CostBasisMethod,
  type LedgerTransaction,
  type LedgerReconciliationResult,
} from '../lib/finance.ts';
import type {
  AlertRuleDirection,
  AlertRuleMetric,
  HoldingAlertSnapshot,
  PortfolioAlertRule,
  PortfolioNotificationEvent,
} from '../lib/portfolioAlerts.ts';

export interface StockSummary {
  id: string;
  symbol: string;
  yahooSymbol: string;
  name: string;
  board: string;
  listingDate: string | null;
  listingStatus: string;
  isSyariah: boolean;
  indicesMembership: string[];
  sectorCode: string;
  sectorName: string;
  industryName: string;
  sharesOutstanding: number;
  close: number;
  prevClose: number;
  changePct: number;
  volume: number;
  tradingValue: number;
  marketCap: number | null;
  priceDate: string | null;
  sourceProvider: string;
  high52w: number | null;
  low52w: number | null;
  beta1y: number | null;
  ratios: {
    asOfDate: string;
    per: number | null;
    pbv: number | null;
    peg: number | null;
    evEbitda: number | null;
    roePct: number | null;
    roaPct: number | null;
    roicPct: number | null;
    der: number | null;
    currentRatio: number | null;
    grossMarginPct: number | null;
    operatingMarginPct: number | null;
    netMarginPct: number | null;
    revenueGrowthPct: number | null;
    epsGrowthPct: number | null;
    netIncomeGrowthPct: number | null;
    dividendYieldPct: number | null;
    payoutRatioPct: number | null;
    eps: number | null;
    bvps: number | null;
    freeCashFlow: number | null;
  } | null;
  technicals: {
    rsi14: number | null;
    sma20: number | null;
    sma50: number | null;
    sma200: number | null;
    macd: number | null;
    macdSignal: number | null;
    goldenCross: boolean;
    deathCross: boolean;
    volumeBreakout: boolean;
    momentum20dPct: number | null;
  };
}

export interface BrokerAccount {
  id: string;
  portfolioId: string;
  brokerName: string;
  accountCode: string | null;
  rdnBank: string | null;
  buyFeePct: string;
  sellFeePct: string;
}

export interface PortfolioRecord {
  id: string;
  name: string;
  description: string | null;
  strategyType: string;
  baseCurrency: string;
  costBasisMethod: CostBasisMethod;
  benchmarkSymbol: string;
  isDefault: boolean;
  notes: string | null;
  accounts: BrokerAccount[];
  targets: Array<{ symbol: string; targetWeightPct: number }>;
  transactions: LedgerTransaction[];
  summary: LedgerReconciliationResult;
}

export interface MarketOverview {
  indices: Array<{
    symbol: string;
    name: string;
    description: string | null;
    close: number;
    prevClose: number;
    change: number;
    changePct: number;
    priceDate: string | null;
    sourceProvider: string;
    sparkline: Array<{ date: string; close: number }>;
  }>;
  usdIdr: { rate: number; date: string; sourceProvider: string } | null;
  topGainers: Array<{ symbol: string; name: string; sector: string; close: number; changePct: number; tradingValue: number }>;
  topLosers: Array<{ symbol: string; name: string; sector: string; close: number; changePct: number; tradingValue: number }>;
  mostActive: Array<{ symbol: string; name: string; sector: string; close: number; changePct: number; tradingValue: number }>;
  freshness: { latestDate: string | null; isStale: boolean; daysOld: number; lastSyncedAt?: string | null };
}

export interface WatchlistRecord {
  id: string;
  name: string;
  description: string | null;
  items: Array<{
    id: string;
    symbol: string;
    name: string;
    targetBuyPrice: number | null;
    targetSellPrice: number | null;
    note: string | null;
  }>;
}

export interface ThesisRecord {
  id: string;
  symbol: string | null;
  portfolioId: string | null;
  title: string;
  conviction: 'HIGH' | 'MEDIUM' | 'LOW';
  horizon: string;
  targetPrice: number | null;
  entryRationale: string;
  exitRationale: string | null;
  riskFactors: string;
  catalysts: string | null;
  status: string;
  createdAt: string;
}

export interface NoteRecord {
  id: string;
  symbol: string | null;
  portfolioId: string | null;
  title: string;
  category: string;
  content: string;
  tags: string[];
  createdAt: string;
}

export interface UserSettingsData {
  costBasisMethod: CostBasisMethod;
  allowShortPositions: boolean;
  defaultBuyFeePct: number;
  defaultSellFeePct: number;
  dividendTaxPct: number;
  riskMaxVolatilityPct: number;
  riskMaxSingleStockPct: number;
  riskMaxSectorPct: number;
  riskMaxDrawdownPct: number;
}

interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'error';
  text: string;
}

interface TerminalContextValue {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  user: User | null;
  authLoading: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
  stocks: StockSummary[];
  overview: MarketOverview | null;
  marketLoading: boolean;
  syncingLive: boolean;
  lastSyncedAt: string | null;
  refreshMarket: (opts?: { silent?: boolean }) => Promise<void>;
  syncLiveMarket: () => Promise<void>;
  portfolios: PortfolioRecord[];
  activePortfolioId: string;
  setActivePortfolioId: (id: string) => void;
  activePortfolio: PortfolioRecord | null;
  refreshPortfolios: (opts?: { throwOnError?: boolean }) => Promise<void>;
  addTransaction: (input: {
    portfolioId: string;
    accountId?: string | null;
    symbol?: string | null;
    txType: LedgerTransaction['txType'];
    txDate: string;
    units: number;
    price: number;
    feeAmount: number;
    taxAmount: number;
    splitRatio?: number | null;
    notes?: string | null;
  }) => Promise<void>;
  deleteTransaction: (txId: string) => Promise<void>;
  createPortfolio: (input: {
    name: string;
    description?: string;
    strategyType: string;
    costBasisMethod: CostBasisMethod;
    initialCash?: number;
  }) => Promise<void>;
  deletePortfolio: (portfolioId: string) => Promise<void>;
  createBrokerAccount: (input: { portfolioId: string; brokerName: string; accountCode?: string; rdnBank?: string; buyFeePct: number; sellFeePct: number }) => Promise<void>;
  savePortfolioTargets: (portfolioId: string, targets: Array<{ symbol: string; targetWeightPct: number }>) => Promise<void>;
  watchlists: WatchlistRecord[];
  alerts: Array<{ id: string; symbol: string; conditionType: string; thresholdValue: number; isActive: boolean }>;
  refreshWatchlists: () => Promise<void>;
  addWatchlistItem: (watchlistId: string, symbol: string, targetBuyPrice?: number, note?: string) => Promise<void>;
  removeWatchlistItem: (watchlistId: string, itemId: string) => Promise<void>;
  createAlert: (symbol: string, conditionType: string, thresholdValue: number) => Promise<void>;
  deleteAlert: (alertId: string) => Promise<void>;
  theses: ThesisRecord[];
  notes: NoteRecord[];
  refreshJournal: () => Promise<void>;
  createThesis: (input: Omit<ThesisRecord, 'id' | 'status' | 'createdAt'>) => Promise<void>;
  createNote: (input: { symbol?: string | null; title: string; category: string; content: string; tags: string[] }) => Promise<void>;
  settings: UserSettingsData;
  updateSettings: (patch: Partial<UserSettingsData>) => Promise<void>;
  lastBacktestResult: Record<string, unknown> | null;
  setLastBacktestResult: (res: Record<string, unknown> | null) => void;
  portfolioAlertRules: PortfolioAlertRule[];
  portfolioNotifications: PortfolioNotificationEvent[];
  unreadNotificationCount: number;
  realtimeConnected: boolean;
  refreshPortfolioAlerts: () => Promise<void>;
  createPortfolioAlertRule: (input: {
    portfolioId: string;
    symbol: string;
    direction: AlertRuleDirection;
    metric: AlertRuleMetric;
    thresholdValue: number;
    cooldownMinutes?: number;
    note?: string;
  }) => Promise<PortfolioAlertRule>;
  updatePortfolioAlertRule: (
    ruleId: string,
    patch: { isActive?: boolean; thresholdValue?: number; cooldownMinutes?: number; resetTrigger?: boolean }
  ) => Promise<void>;
  deletePortfolioAlertRule: (ruleId: string) => Promise<void>;
  evaluatePortfolioAlertsNow: (portfolioId?: string) => Promise<number>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: (portfolioId?: string) => Promise<void>;
  deletePortfolioNotification: (notificationId: string) => Promise<void>;
  notify: (type: 'info' | 'success' | 'error', text: string) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const DEFAULT_SETTINGS: UserSettingsData = {
  costBasisMethod: 'AVG_COST',
  allowShortPositions: false,
  defaultBuyFeePct: 0.0015,
  defaultSellFeePct: 0.0025,
  dividendTaxPct: 0.1,
  riskMaxVolatilityPct: 25,
  riskMaxSingleStockPct: 25,
  riskMaxSectorPct: 40,
  riskMaxDrawdownPct: 20,
};

const PREVIEW_INITIAL_TXS: LedgerTransaction[] = [
  { id: 'pv-1', txType: 'DEPOSIT', txDate: '2025-01-10T03:00:00Z', units: 1, price: 250_000_000, feeAmount: 0, taxAmount: 0, notes: 'Modal awal RDN BCA' },
  { id: 'pv-2', symbol: 'BBCA', assetName: 'PT Bank Central Asia Tbk', sectorName: 'Keuangan', txType: 'BUY', txDate: '2025-01-15T04:00:00Z', units: 5500, price: 9350, feeAmount: 77137, taxAmount: 0, notes: 'Posisi inti perbankan' },
  { id: 'pv-3', symbol: 'BBRI', assetName: 'PT Bank Rakyat Indonesia (Persero) Tbk', sectorName: 'Keuangan', txType: 'BUY', txDate: '2025-02-04T04:00:00Z', units: 9000, price: 4320, feeAmount: 58320, taxAmount: 0, notes: 'Value akumulasi' },
  { id: 'pv-4', symbol: 'BMRI', assetName: 'PT Bank Mandiri (Persero) Tbk', sectorName: 'Keuangan', txType: 'BUY', txDate: '2025-03-03T04:00:00Z', units: 6000, price: 5950, feeAmount: 53550, taxAmount: 0, notes: 'Wholesale growth' },
  { id: 'pv-5', symbol: 'TLKM', assetName: 'PT Telkom Indonesia (Persero) Tbk', sectorName: 'Infrastruktur', txType: 'BUY', txDate: '2025-04-08T04:00:00Z', units: 10000, price: 2820, feeAmount: 42300, taxAmount: 0, notes: 'Yield defensif' },
  { id: 'pv-6', symbol: 'ASII', assetName: 'PT Astra International Tbk', sectorName: 'Perindustrian', txType: 'BUY', txDate: '2025-05-14T04:00:00Z', units: 4500, price: 4950, feeAmount: 33412, taxAmount: 0, notes: 'Konglomerasi dividen tinggi' },
  { id: 'pv-7', symbol: 'ICBP', assetName: 'PT Indofood CBP Sukses Makmur Tbk', sectorName: 'Barang Konsumen Primer', txType: 'BUY', txDate: '2025-06-05T04:00:00Z', units: 2000, price: 10900, feeAmount: 32700, taxAmount: 0, notes: 'Consumer staple' },
  { id: 'pv-8', symbol: 'BBCA', assetName: 'PT Bank Central Asia Tbk', sectorName: 'Keuangan', txType: 'DIVIDEND', txDate: '2025-04-11T04:00:00Z', units: 5500, price: 250, feeAmount: 0, taxAmount: 137500, notes: 'Dividen Tunai Final FY2024' },
  { id: 'pv-9', symbol: 'BMRI', assetName: 'PT Bank Mandiri (Persero) Tbk', sectorName: 'Keuangan', txType: 'DIVIDEND', txDate: '2025-04-25T04:00:00Z', units: 6000, price: 466, feeAmount: 0, taxAmount: 279600, notes: 'Dividen Tunai Final FY2024' },
  { id: 'pv-10', symbol: 'ASII', assetName: 'PT Astra International Tbk', sectorName: 'Perindustrian', txType: 'DIVIDEND', txDate: '2025-06-05T04:00:00Z', units: 4500, price: 308, feeAmount: 0, taxAmount: 138600, notes: 'Dividen Tunai Final FY2024' },
];

function readLocalPreview<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalPreview<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

const DEFAULT_PREVIEW_PORTFOLIOS = [
  {
    id: 'preview-core',
    name: 'Portofolio Inti BEI (Pratinjau)',
    description: 'Workspace pratinjau lokal — masuk dengan Google untuk sinkronisasi permanen ke Cloud SQL PostgreSQL.',
    strategyType: 'CORE_VALUE_DIVIDEND',
    baseCurrency: 'IDR',
    costBasisMethod: 'AVG_COST' as CostBasisMethod,
    benchmarkSymbol: '^JKSE',
    isDefault: true,
    notes: 'Portofolio blue-chip LQ45 dengan fokus ROE tinggi dan arus dividen konsisten.',
    accounts: [
      { id: 'acc-xl', portfolioId: 'preview-core', brokerName: 'Stockbit Sekuritas (XL)', accountCode: 'XL-PREVIEW', rdnBank: 'BCA', buyFeePct: '0.001500', sellFeePct: '0.002500' },
      { id: 'acc-cc', portfolioId: 'preview-core', brokerName: 'Mandiri Sekuritas (CC)', accountCode: 'CC-PREVIEW', rdnBank: 'Mandiri', buyFeePct: '0.001800', sellFeePct: '0.002800' },
    ],
    targets: [
      { symbol: 'BBCA', targetWeightPct: 25 },
      { symbol: 'BBRI', targetWeightPct: 20 },
      { symbol: 'BMRI', targetWeightPct: 20 },
      { symbol: 'TLKM', targetWeightPct: 15 },
      { symbol: 'ASII', targetWeightPct: 10 },
      { symbol: 'ICBP', targetWeightPct: 10 },
    ],
    transactions: PREVIEW_INITIAL_TXS,
  },
];

const DEFAULT_PREVIEW_WATCHLISTS: WatchlistRecord[] = [
  {
    id: 'wl-preview',
    name: 'Pantauan Blue-Chip BEI',
    description: 'Kandidat akumulasi nilai dan dividen',
    items: [
      { id: 'wli-1', symbol: 'BBCA', name: 'PT Bank Central Asia Tbk', targetBuyPrice: 9200, targetSellPrice: 11500, note: 'CASA terkuat' },
      { id: 'wli-2', symbol: 'UNTR', name: 'PT United Tractors Tbk', targetBuyPrice: 24000, targetSellPrice: 29500, note: 'Dividend yield > 8%' },
      { id: 'wli-3', symbol: 'MIKA', name: 'PT Mitra Keluarga Karyasehat Tbk', targetBuyPrice: 2500, targetSellPrice: 3100, note: 'Bebas utang' },
    ],
  },
];

const DEFAULT_PREVIEW_ALERTS = [
  { id: 'al-1', symbol: 'BBRI', conditionType: 'PRICE_BELOW', thresholdValue: 4300, isActive: true },
];

const DEFAULT_PREVIEW_PORTFOLIO_ALERT_RULES: PortfolioAlertRule[] = [
  {
    id: 'par-bbri-drop',
    portfolioId: 'preview-core',
    symbol: 'BBRI',
    direction: 'DROP_BELOW',
    metric: 'PRICE',
    thresholdValue: 3800,
    cooldownMinutes: 60,
    isActive: true,
    lastTriggeredAt: null,
    lastEvaluatedAt: null,
    note: 'Pantau support psikologis Rp 3.800',
    createdAt: '2026-11-24T09:00:00.000Z',
  },
  {
    id: 'par-bmri-tp',
    portfolioId: 'preview-core',
    symbol: 'BMRI',
    direction: 'TARGET_PROFIT_ABOVE',
    metric: 'PNL_PCT',
    thresholdValue: 25,
    cooldownMinutes: 60,
    isActive: true,
    lastTriggeredAt: null,
    lastEvaluatedAt: null,
    note: 'Target profit bertahap +25%',
    createdAt: '2026-11-24T09:05:00.000Z',
  },
];

const DEFAULT_PREVIEW_PORTFOLIO_NOTIFICATIONS: PortfolioNotificationEvent[] = [];

const DEFAULT_PREVIEW_THESES: ThesisRecord[] = [
  {
    id: 'th-1',
    symbol: 'BBCA',
    portfolioId: 'preview-core',
    title: 'Tesis Akumulasi Jangka Panjang BBCA — Dominasi CASA & Kualitas Aset',
    conviction: 'HIGH',
    horizon: '3-5 Tahun',
    targetPrice: 11500,
    entryRationale: 'CASA di atas 80% menjaga biaya dana terendah di industri perbankan nasional dengan ROE > 20%.',
    exitRationale: 'Tinjau ulang jika rasio NPL meningkat di atas 2.5% atau PBV melampaui 5.5x.',
    riskFactors: 'Perlambatan pertumbuhan kredit korporasi dan volatilitas arus modal asing.',
    catalysts: 'Ekspansi ekosistem digital myBCA dan pertumbuhan fee-based income.',
    status: 'ACTIVE',
    createdAt: '2025-01-15T04:00:00Z',
  },
];

const DEFAULT_PREVIEW_NOTES: NoteRecord[] = [
  {
    id: 'nt-1',
    symbol: 'BMRI',
    portfolioId: 'preview-core',
    title: 'Evaluasi Kinerja Wholesale & Livin by Mandiri',
    category: 'RESEARCH',
    content: 'Pertumbuhan dana murah konsisten menopang NIM di tengah suku bunga tinggi.',
    tags: ['banking', 'lq45', 'dividend'],
    createdAt: '2025-03-04T04:00:00Z',
  },
];

const TerminalContext = createContext<TerminalContextValue | null>(null);

export function TerminalProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => readLocalPreview('wt_theme_v1', 'dark'));
  const [user, setUser] = useState<User | null>(null);
  const idTokenRef = useRef<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [stocks, setStocks] = useState<StockSummary[]>([]);
  const [overview, setOverview] = useState<MarketOverview | null>(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const [syncingLive, setSyncingLive] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [dbPortfolios, setDbPortfolios] = useState<PortfolioRecord[]>([]);
  const [previewRawPortfolios, setPreviewRawPortfolios] = useState<
    Array<{
      id: string;
      name: string;
      description: string | null;
      strategyType: string;
      baseCurrency: string;
      costBasisMethod: CostBasisMethod;
      benchmarkSymbol: string;
      isDefault: boolean;
      notes: string | null;
      accounts: BrokerAccount[];
      targets: Array<{ symbol: string; targetWeightPct: number }>;
      transactions: LedgerTransaction[];
    }>
  >(() => readLocalPreview('wt_preview_portfolios_v1', DEFAULT_PREVIEW_PORTFOLIOS));

  const [activePortfolioId, setActivePortfolioId] = useState<string>(() =>
    readLocalPreview('wt_active_portfolio_v1', 'preview-core')
  );
  const [watchlists, setWatchlists] = useState<WatchlistRecord[]>(() =>
    readLocalPreview('wt_preview_watchlists_v1', DEFAULT_PREVIEW_WATCHLISTS)
  );
  const [alerts, setAlerts] = useState<Array<{ id: string; symbol: string; conditionType: string; thresholdValue: number; isActive: boolean }>>(() =>
    readLocalPreview('wt_preview_alerts_v1', DEFAULT_PREVIEW_ALERTS)
  );
  const [theses, setTheses] = useState<ThesisRecord[]>(() =>
    readLocalPreview('wt_preview_theses_v1', DEFAULT_PREVIEW_THESES)
  );
  const [notes, setNotes] = useState<NoteRecord[]>(() =>
    readLocalPreview('wt_preview_notes_v1', DEFAULT_PREVIEW_NOTES)
  );
  const [settings, setSettings] = useState<UserSettingsData>(() =>
    readLocalPreview('wt_preview_settings_v1', DEFAULT_SETTINGS)
  );
  const [lastBacktestResult, setLastBacktestResult] = useState<Record<string, unknown> | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [dbPortfolioAlertRules, setDbPortfolioAlertRules] = useState<PortfolioAlertRule[]>([]);
  const [dbPortfolioNotifications, setDbPortfolioNotifications] = useState<PortfolioNotificationEvent[]>([]);
  const [previewPortfolioAlertRules, setPreviewPortfolioAlertRules] = useState<PortfolioAlertRule[]>(() =>
    readLocalPreview('wt_preview_portfolio_alert_rules_v1', DEFAULT_PREVIEW_PORTFOLIO_ALERT_RULES)
  );
  const [previewPortfolioNotifications, setPreviewPortfolioNotifications] = useState<PortfolioNotificationEvent[]>(() =>
    readLocalPreview('wt_preview_portfolio_notifications_v1', DEFAULT_PREVIEW_PORTFOLIO_NOTIFICATIONS)
  );
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  const notify = useCallback((type: 'info' | 'success' | 'error', text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    writeLocalPreview('wt_theme_v1', theme);
  }, [theme]);

  useEffect(() => {
    if (!user) writeLocalPreview('wt_preview_portfolios_v1', previewRawPortfolios);
  }, [user, previewRawPortfolios]);

  useEffect(() => {
    if (!user) writeLocalPreview('wt_preview_watchlists_v1', watchlists);
  }, [user, watchlists]);

  useEffect(() => {
    if (!user) writeLocalPreview('wt_preview_alerts_v1', alerts);
  }, [user, alerts]);

  useEffect(() => {
    if (!user) writeLocalPreview('wt_preview_theses_v1', theses);
  }, [user, theses]);

  useEffect(() => {
    if (!user) writeLocalPreview('wt_preview_notes_v1', notes);
  }, [user, notes]);

  useEffect(() => {
    if (!user) writeLocalPreview('wt_preview_settings_v1', settings);
  }, [user, settings]);

  useEffect(() => {
    if (!user) writeLocalPreview('wt_preview_portfolio_alert_rules_v1', previewPortfolioAlertRules);
  }, [user, previewPortfolioAlertRules]);

  useEffect(() => {
    if (!user) writeLocalPreview('wt_preview_portfolio_notifications_v1', previewPortfolioNotifications);
  }, [user, previewPortfolioNotifications]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    writeLocalPreview('wt_active_portfolio_v1', activePortfolioId);
  }, [activePortfolioId]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          idTokenRef.current = await fbUser.getIdToken();
        } catch {
          idTokenRef.current = null;
        }
      } else {
        idTokenRef.current = null;
      }
      setUser(fbUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers);
      if (!headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json');
      }
      const activeUser = user ?? auth.currentUser;
      if (activeUser) {
        const freshToken = await activeUser.getIdToken();
        idTokenRef.current = freshToken;
        headers.set('Authorization', `Bearer ${freshToken}`);
      } else if (idTokenRef.current) {
        headers.set('Authorization', `Bearer ${idTokenRef.current}`);
      }
      return fetchJson<T>(url, { ...init, headers });
    },
    [user]
  );

  const refreshMarket = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setMarketLoading(true);
    try {
      const [ov, st] = await Promise.all([
        fetchJson<MarketOverview>('/api/market/overview'),
        fetchJson<{ stocks: StockSummary[]; freshness?: { lastSyncedAt?: string | null } }>('/api/market/stocks'),
      ]);
      if (ov && ov.indices) setOverview(ov);
      if (st && st.stocks) setStocks(st.stocks);
      const syncedAt = ov?.freshness?.lastSyncedAt ?? st?.freshness?.lastSyncedAt ?? null;
      if (syncedAt) setLastSyncedAt(syncedAt);
    } catch (err) {
      console.error('Failed loading market data:', err);
    } finally {
      if (!opts?.silent) setMarketLoading(false);
    }
  }, []);

  const syncLiveMarket = useCallback(async () => {
    setSyncingLive(true);
    try {
      const res = await fetchJson<{ status?: string; updatedSymbols?: string[] }>('/api/market/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      await refreshMarket({ silent: true });
      const count = Array.isArray(res?.updatedSymbols) ? res.updatedSymbols.length : 0;
      notify('success', `Data live BEI tersinkronisasi (${res?.status ?? 'OK'}): ${count} instrumen diperbarui.`);
    } catch {
      notify('error', 'Gagal menyinkronkan data live BEI.');
    } finally {
      setSyncingLive(false);
    }
  }, [refreshMarket, notify]);

  useEffect(() => {
    refreshMarket();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshMarket({ silent: true });
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [refreshMarket]);

  const refreshPortfolios = useCallback(
    async (opts?: { throwOnError?: boolean }) => {
      if (!user) return;
      try {
        const data = await apiFetch<{ portfolios: PortfolioRecord[] }>('/api/portfolios');
        setDbPortfolios(data.portfolios);
        if (data.portfolios.length > 0) {
          setActivePortfolioId((prev) =>
            data.portfolios.some((p) => p.id === prev) ? prev : data.portfolios[0].id
          );
        }
      } catch (err) {
        console.error('Failed loading portfolios:', err);
        if (opts?.throwOnError) throw err;
        notify('error', err instanceof Error ? err.message : 'Gagal memuat portofolio dari Cloud SQL.');
      }
    },
    [user, apiFetch, notify]
  );

  const refreshWatchlists = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ watchlists: WatchlistRecord[]; alerts: typeof alerts }>('/api/watchlists');
      setWatchlists(data.watchlists);
      setAlerts(data.alerts);
    } catch (err) {
      console.error('Failed loading watchlists:', err);
    }
  }, [user, apiFetch]);

  const refreshJournal = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ theses: ThesisRecord[]; notes: NoteRecord[] }>('/api/journal');
      setTheses(data.theses);
      setNotes(data.notes);
    } catch (err) {
      console.error('Failed loading journal:', err);
    }
  }, [user, apiFetch]);

  const refreshPortfolioAlerts = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{
        rules: PortfolioAlertRule[];
        notifications: PortfolioNotificationEvent[];
      }>('/api/portfolio-alerts');
      setDbPortfolioAlertRules(data.rules ?? []);
      setDbPortfolioNotifications(data.notifications ?? []);
      for (const n of data.notifications ?? []) {
        seenNotifIdsRef.current.add(n.id);
      }
    } catch (err) {
      console.error('Failed loading portfolio alerts:', err);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    if (user) {
      refreshPortfolios();
      refreshWatchlists();
      refreshJournal();
      refreshPortfolioAlerts();
      apiFetch<{ settings?: Record<string, unknown>; preferences?: { theme?: 'dark' | 'light' } }>('/api/settings')
        .then((res) => {
          if (res.settings) {
            setSettings({
              costBasisMethod: (res.settings.costBasisMethod as CostBasisMethod) || 'AVG_COST',
              allowShortPositions: Boolean(res.settings.allowShortPositions),
              defaultBuyFeePct: Number(res.settings.defaultBuyFeePct ?? 0.0015),
              defaultSellFeePct: Number(res.settings.defaultSellFeePct ?? 0.0025),
              dividendTaxPct: Number(res.settings.dividendTaxPct ?? 0.1),
              riskMaxVolatilityPct: Number(res.settings.riskMaxVolatilityPct ?? 25),
              riskMaxSingleStockPct: Number(res.settings.riskMaxSingleStockPct ?? 25),
              riskMaxSectorPct: Number(res.settings.riskMaxSectorPct ?? 40),
              riskMaxDrawdownPct: Number(res.settings.riskMaxDrawdownPct ?? 20),
            });
          }
          if (res.preferences?.theme) setTheme(res.preferences.theme);
        })
        .catch(() => {});
    }
  }, [user, refreshPortfolios, refreshWatchlists, refreshJournal, refreshPortfolioAlerts, apiFetch]);

  const priceLookup = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of previewRawPortfolios) {
      for (const t of p.transactions) {
        if (t.symbol && t.price > 0 && (t.txType === 'BUY' || t.txType === 'SELL' || t.txType === 'TRANSFER_IN')) {
          map[t.symbol] = t.price;
        }
      }
    }
    for (const s of stocks) map[s.symbol] = s.close;
    return map;
  }, [stocks, previewRawPortfolios]);

  const previewPortfolios: PortfolioRecord[] = useMemo(() => {
    return previewRawPortfolios.map((p) => ({
      ...p,
      summary: reconcilePortfolioLedger(
        p.transactions,
        priceLookup,
        settings.costBasisMethod,
        settings.allowShortPositions
      ),
    }));
  }, [previewRawPortfolios, priceLookup, settings.costBasisMethod, settings.allowShortPositions]);

  const portfolios = user ? dbPortfolios : previewPortfolios;

  useEffect(() => {
    if (portfolios.length > 0 && !portfolios.some((p) => p.id === activePortfolioId)) {
      setActivePortfolioId(portfolios[0].id);
    }
  }, [portfolios, activePortfolioId]);

  const activePortfolio = useMemo(
    () => portfolios.find((p) => p.id === activePortfolioId) ?? portfolios[0] ?? null,
    [portfolios, activePortfolioId]
  );

  const previewHoldingsByPortfolio = useMemo(() => {
    const map: Record<string, HoldingAlertSnapshot[]> = {};
    for (const p of previewPortfolios) {
      map[p.id] = p.summary.holdings.map((h) => ({
        symbol: h.symbol,
        assetName: h.assetName,
        units: h.units,
        avgCost: h.avgCost,
        marketPrice: h.marketPrice,
        unrealizedPnl: h.unrealizedPnl,
        unrealizedPnlPct: h.unrealizedPnlPct,
      }));
    }
    return map;
  }, [previewPortfolios]);

  const ingestTriggeredNotifications = useCallback(
    (incoming: PortfolioNotificationEvent[], updatedRules?: PortfolioAlertRule[]) => {
      if (incoming.length > 0) {
        const setter = user ? setDbPortfolioNotifications : setPreviewPortfolioNotifications;
        setter((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          const fresh = incoming.filter((n) => !existingIds.has(n.id));
          if (fresh.length === 0) return prev;
          return [...fresh, ...prev].slice(0, 120);
        });
        for (const n of incoming) {
          if (!seenNotifIdsRef.current.has(n.id)) {
            seenNotifIdsRef.current.add(n.id);
            notify(n.severity === 'positive' ? 'success' : 'error', `${n.title}: ${n.message}`);
          }
        }
      }
      if (updatedRules && updatedRules.length > 0) {
        const ruleSetter = user ? setDbPortfolioAlertRules : setPreviewPortfolioAlertRules;
        const mapById = new Map(updatedRules.map((r) => [r.id, r]));
        ruleSetter((prev) => prev.map((r) => mapById.get(r.id) ?? r));
      }
    },
    [user, notify]
  );

  const ingestRef = useRef(ingestTriggeredNotifications);
  const previewPayloadRef = useRef({ rules: previewPortfolioAlertRules, holdingsByPortfolio: previewHoldingsByPortfolio });
  const userRef = useRef(user);
  const refreshMarketRef = useRef(refreshMarket);
  const refreshPortfolioAlertsRef = useRef(refreshPortfolioAlerts);

  useEffect(() => {
    ingestRef.current = ingestTriggeredNotifications;
  }, [ingestTriggeredNotifications]);
  useEffect(() => {
    previewPayloadRef.current = { rules: previewPortfolioAlertRules, holdingsByPortfolio: previewHoldingsByPortfolio };
  }, [previewPortfolioAlertRules, previewHoldingsByPortfolio]);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    refreshMarketRef.current = refreshMarket;
  }, [refreshMarket]);
  useEffect(() => {
    refreshPortfolioAlertsRef.current = refreshPortfolioAlerts;
  }, [refreshPortfolioAlerts]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/notifications`);
      wsRef.current = ws;

      ws.onopen = async () => {
        attempt = 0;
        setRealtimeConnected(true);
        const curUser = userRef.current ?? auth.currentUser;
        if (curUser) {
          try {
            const token = await curUser.getIdToken();
            ws.send(JSON.stringify({ type: 'auth', token }));
          } catch {
            // fallback to REST
          }
        } else {
          ws.send(
            JSON.stringify({
              type: 'preview:sync',
              rules: previewPayloadRef.current.rules,
              holdingsByPortfolio: previewPayloadRef.current.holdingsByPortfolio,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (msg.type === 'notification:triggered' && Array.isArray(msg.notifications)) {
            ingestRef.current(
              msg.notifications as PortfolioNotificationEvent[],
              Array.isArray(msg.updatedRules) ? (msg.updatedRules as PortfolioAlertRule[]) : undefined
            );
          } else if (msg.type === 'market:synced') {
            refreshMarketRef.current({ silent: true });
            if (userRef.current) {
              refreshPortfolioAlertsRef.current();
            }
          } else if (msg.type === 'auth:ok' && userRef.current) {
            refreshPortfolioAlertsRef.current();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setRealtimeConnected(false);
        if (wsRef.current === ws) wsRef.current = null;
        if (!cancelled) {
          const delay = Math.min(15_000, 1000 * Math.pow(2, attempt));
          attempt++;
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        // close handler schedules reconnect
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setRealtimeConnected(false);
    };
  }, []);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (user) {
      user
        .getIdToken()
        .then((token) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'auth', token }));
          }
        })
        .catch(() => {});
    } else {
      ws.send(
        JSON.stringify({
          type: 'preview:sync',
          rules: previewPortfolioAlertRules,
          holdingsByPortfolio: previewHoldingsByPortfolio,
        })
      );
    }
  }, [user, previewPortfolioAlertRules, previewHoldingsByPortfolio]);

  const signInWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      idTokenRef.current = await cred.user.getIdToken();
      notify('success', `Berhasil masuk sebagai ${cred.user.email}`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Login Google dibatalkan atau gagal.');
    }
  }, [notify]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    idTokenRef.current = null;
    setDbPortfolios([]);
    setDbPortfolioAlertRules([]);
    setDbPortfolioNotifications([]);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'auth:logout' }));
    }
    setActivePortfolioId('preview-core');
    notify('info', 'Anda telah keluar. Kembali ke mode pratinjau lokal.');
  }, [notify]);

  const addTransaction: TerminalContextValue['addTransaction'] = useCallback(
    async (input) => {
      if (user) {
        await apiFetch('/api/transactions', { method: 'POST', body: JSON.stringify(input) });
        await refreshPortfolios();
        notify('success', `Transaksi ${input.txType} ${input.symbol ?? ''} berhasil disimpan ke PostgreSQL.`);
      } else {
        const stockMeta = input.symbol ? stocks.find((s) => s.symbol === input.symbol?.toUpperCase()) : null;
        const newTx: LedgerTransaction = {
          id: `pv-${Date.now()}`,
          symbol: input.symbol?.toUpperCase() ?? null,
          assetName: stockMeta?.name ?? input.symbol ?? null,
          sectorName: stockMeta?.sectorName ?? 'Lainnya',
          txType: input.txType,
          txDate: input.txDate,
          units: input.units,
          price: input.price,
          feeAmount: input.feeAmount,
          taxAmount: input.taxAmount,
          splitRatio: input.splitRatio ?? null,
          notes: input.notes ?? null,
        };
        // Validate via pure ledger engine first
        const targetPort = previewRawPortfolios.find((p) => p.id === input.portfolioId) ?? previewRawPortfolios[0];
        reconcilePortfolioLedger(
          [...targetPort.transactions, newTx],
          priceLookup,
          settings.costBasisMethod,
          settings.allowShortPositions
        );
        setPreviewRawPortfolios((prev) =>
          prev.map((p) => (p.id === targetPort.id ? { ...p, transactions: [...p.transactions, newTx] } : p))
        );
        notify('success', `Transaksi ${input.txType} ${input.symbol ?? ''} dicatat di pratinjau.`);
      }
    },
    [user, apiFetch, refreshPortfolios, notify, stocks, previewRawPortfolios, priceLookup, settings]
  );

  const deleteTransaction = useCallback(
    async (txId: string) => {
      if (user) {
        await apiFetch(`/api/transactions/${txId}`, { method: 'DELETE' });
        await refreshPortfolios();
        notify('success', 'Transaksi dihapus dan posisi direkonsiliasi ulang.');
      } else {
        const targetPort = activePortfolio;
        if (!targetPort) return;
        const nextTxs = targetPort.transactions.filter((t) => t.id !== txId);
        reconcilePortfolioLedger(nextTxs, priceLookup, settings.costBasisMethod, settings.allowShortPositions);
        setPreviewRawPortfolios((prev) =>
          prev.map((p) => (p.id === targetPort.id ? { ...p, transactions: nextTxs } : p))
        );
        notify('success', 'Transaksi dihapus dari pratinjau.');
      }
    },
    [user, apiFetch, refreshPortfolios, notify, activePortfolio, priceLookup, settings]
  );

  const createPortfolio: TerminalContextValue['createPortfolio'] = useCallback(
    async (input) => {
      const cleanName = input.name.trim();
      if (cleanName.length < 2) {
        const err = new Error('Nama portofolio minimal 2 karakter.');
        notify('error', err.message);
        throw err;
      }
      const cleanDesc = input.description?.trim() || undefined;
      const initialCash = input.initialCash && Number.isFinite(input.initialCash) && input.initialCash > 0 ? input.initialCash : 0;

      try {
        if (user) {
          const created = await apiFetch<{ id: string }>('/api/portfolios', {
            method: 'POST',
            body: JSON.stringify({
              name: cleanName,
              description: cleanDesc,
              strategyType: input.strategyType,
              costBasisMethod: input.costBasisMethod,
              initialCash: initialCash > 0 ? initialCash : undefined,
            }),
          });
          await refreshPortfolios({ throwOnError: true });
          setActivePortfolioId(created.id);
          notify('success', `Portofolio "${cleanName}" berhasil dibuat di Cloud SQL.`);
        } else {
          const id = `preview-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const initialTxs: LedgerTransaction[] =
            initialCash > 0
              ? [
                  {
                    id: `pv-dep-${Date.now()}`,
                    txType: 'DEPOSIT',
                    txDate: new Date().toISOString(),
                    units: 1,
                    price: initialCash,
                    feeAmount: 0,
                    taxAmount: 0,
                    notes: 'Setoran modal awal portofolio',
                  },
                ]
              : [];
          setPreviewRawPortfolios((prev) => {
            const next = [
              ...prev,
              {
                id,
                name: cleanName,
                description: cleanDesc ?? null,
                strategyType: input.strategyType,
                baseCurrency: 'IDR',
                costBasisMethod: input.costBasisMethod,
                benchmarkSymbol: '^JKSE',
                isDefault: false,
                notes: null,
                accounts: [],
                targets: [],
                transactions: initialTxs,
              },
            ];
            writeLocalPreview('wt_preview_portfolios_v1', next);
            return next;
          });
          setActivePortfolioId(id);
          writeLocalPreview('wt_active_portfolio_v1', id);
          notify('success', `Portofolio "${cleanName}" berhasil dibuat di pratinjau.`);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal membuat portofolio baru.';
        notify('error', msg);
        throw err;
      }
    },
    [user, apiFetch, refreshPortfolios, notify]
  );

  const deletePortfolio = useCallback(
    async (portfolioId: string) => {
      try {
        if (user) {
          await apiFetch(`/api/portfolios/${portfolioId}`, { method: 'DELETE' });
          await refreshPortfolios({ throwOnError: true });
        } else {
          if (previewRawPortfolios.length <= 1) {
            throw new Error('Tidak dapat menghapus satu-satunya portofolio aktif.');
          }
          setPreviewRawPortfolios((prev) => {
            const next = prev.filter((p) => p.id !== portfolioId);
            writeLocalPreview('wt_preview_portfolios_v1', next);
            return next;
          });
        }
        notify('info', 'Portofolio berhasil dihapus.');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal menghapus portofolio.';
        notify('error', msg);
        throw err;
      }
    },
    [user, apiFetch, refreshPortfolios, previewRawPortfolios.length, notify]
  );

  const createBrokerAccount: TerminalContextValue['createBrokerAccount'] = useCallback(
    async (input) => {
      if (user) {
        await apiFetch('/api/accounts', { method: 'POST', body: JSON.stringify(input) });
        await refreshPortfolios();
        notify('success', `Akun sekuritas ${input.brokerName} ditambahkan.`);
      } else {
        setPreviewRawPortfolios((prev) =>
          prev.map((p) =>
            p.id === input.portfolioId
              ? {
                  ...p,
                  accounts: [
                    ...p.accounts,
                    {
                      id: `acc-${Date.now()}`,
                      portfolioId: p.id,
                      brokerName: input.brokerName,
                      accountCode: input.accountCode ?? null,
                      rdnBank: input.rdnBank ?? null,
                      buyFeePct: input.buyFeePct.toFixed(6),
                      sellFeePct: input.sellFeePct.toFixed(6),
                    },
                  ],
                }
              : p
          )
        );
        notify('success', `Akun sekuritas ${input.brokerName} ditambahkan.`);
      }
    },
    [user, apiFetch, refreshPortfolios, notify]
  );

  const savePortfolioTargets = useCallback(
    async (portfolioId: string, targets: Array<{ symbol: string; targetWeightPct: number }>) => {
      if (user) {
        await apiFetch(`/api/portfolios/${portfolioId}/targets`, {
          method: 'PUT',
          body: JSON.stringify({ targets }),
        });
        await refreshPortfolios();
      } else {
        setPreviewRawPortfolios((prev) => prev.map((p) => (p.id === portfolioId ? { ...p, targets } : p)));
      }
      notify('success', 'Target bobot rebalancing diperbarui.');
    },
    [user, apiFetch, refreshPortfolios, notify]
  );

  const addWatchlistItem = useCallback(
    async (watchlistId: string, symbol: string, targetBuyPrice?: number, note?: string) => {
      const sym = symbol.toUpperCase();
      if (user) {
        await apiFetch(`/api/watchlists/${watchlistId}/items`, {
          method: 'POST',
          body: JSON.stringify({ symbol: sym, targetBuyPrice, note }),
        });
        await refreshWatchlists();
      } else {
        const st = stocks.find((s) => s.symbol === sym);
        setWatchlists((prev) =>
          prev.map((w) =>
            w.id === watchlistId && !w.items.some((i) => i.symbol === sym)
              ? {
                  ...w,
                  items: [
                    ...w.items,
                    {
                      id: `wli-${Date.now()}`,
                      symbol: sym,
                      name: st?.name ?? sym,
                      targetBuyPrice: targetBuyPrice ?? null,
                      targetSellPrice: null,
                      note: note ?? null,
                    },
                  ],
                }
              : w
          )
        );
      }
      notify('success', `${sym} ditambahkan ke watchlist.`);
    },
    [user, apiFetch, refreshWatchlists, stocks, notify]
  );

  const removeWatchlistItem = useCallback(
    async (watchlistId: string, itemId: string) => {
      if (user) {
        await apiFetch(`/api/watchlists/${watchlistId}/items/${itemId}`, { method: 'DELETE' });
        await refreshWatchlists();
      } else {
        setWatchlists((prev) =>
          prev.map((w) => (w.id === watchlistId ? { ...w, items: w.items.filter((i) => i.id !== itemId) } : w))
        );
      }
      notify('info', 'Item dihapus dari watchlist.');
    },
    [user, apiFetch, refreshWatchlists, notify]
  );

  const createAlert = useCallback(
    async (symbol: string, conditionType: string, thresholdValue: number) => {
      const sym = symbol.toUpperCase();
      if (user) {
        await apiFetch('/api/alerts', {
          method: 'POST',
          body: JSON.stringify({ symbol: sym, conditionType, thresholdValue }),
        });
        await refreshWatchlists();
      } else {
        setAlerts((prev) => [...prev, { id: `al-${Date.now()}`, symbol: sym, conditionType, thresholdValue, isActive: true }]);
      }
      notify('success', `Alert harga ${sym} dibuat.`);
    },
    [user, apiFetch, refreshWatchlists, notify]
  );

  const deleteAlert = useCallback(
    async (alertId: string) => {
      if (user) {
        await apiFetch(`/api/alerts/${alertId}`, { method: 'DELETE' });
        await refreshWatchlists();
      } else {
        setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      }
      notify('info', 'Alert dihapus.');
    },
    [user, apiFetch, refreshWatchlists, notify]
  );

  const createThesis: TerminalContextValue['createThesis'] = useCallback(
    async (input) => {
      if (user) {
        await apiFetch('/api/journal/theses', { method: 'POST', body: JSON.stringify(input) });
        await refreshJournal();
      } else {
        setTheses((prev) => [
          { ...input, id: `th-${Date.now()}`, status: 'ACTIVE', createdAt: new Date().toISOString() },
          ...prev,
        ]);
      }
      notify('success', 'Tesis investasi disimpan.');
    },
    [user, apiFetch, refreshJournal, notify]
  );

  const createNote: TerminalContextValue['createNote'] = useCallback(
    async (input) => {
      if (user) {
        await apiFetch('/api/journal/notes', { method: 'POST', body: JSON.stringify(input) });
        await refreshJournal();
      } else {
        setNotes((prev) => [
          { ...input, symbol: input.symbol ?? null, portfolioId: activePortfolio?.id ?? null, id: `nt-${Date.now()}`, createdAt: new Date().toISOString() },
          ...prev,
        ]);
      }
      notify('success', 'Catatan riset disimpan.');
    },
    [user, apiFetch, refreshJournal, activePortfolio, notify]
  );

  const updateSettings = useCallback(
    async (patch: Partial<UserSettingsData>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      if (user) {
        await apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) });
      }
      notify('success', 'Pengaturan diperbarui.');
    },
    [user, apiFetch, notify]
  );

  const createPortfolioAlertRule: TerminalContextValue['createPortfolioAlertRule'] = useCallback(
    async (input) => {
      const cleanSymbol = input.symbol.trim().toUpperCase();
      if (user) {
        const res = await apiFetch<{
          rule: PortfolioAlertRule;
          triggeredNotifications: PortfolioNotificationEvent[];
        }>('/api/portfolio-alerts', {
          method: 'POST',
          body: JSON.stringify({
            ...input,
            symbol: cleanSymbol,
          }),
        });
        await refreshPortfolioAlerts();
        if (res.triggeredNotifications?.length) {
          ingestTriggeredNotifications(res.triggeredNotifications);
        } else {
          notify('success', `Aturan alert ${cleanSymbol} diaktifkan.`);
        }
        return res.rule;
      }

      const newRule: PortfolioAlertRule = {
        id: `par-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        portfolioId: input.portfolioId,
        symbol: cleanSymbol,
        direction: input.direction,
        metric: input.metric,
        thresholdValue: input.thresholdValue,
        cooldownMinutes: input.cooldownMinutes ?? 60,
        isActive: true,
        lastTriggeredAt: null,
        lastEvaluatedAt: null,
        note: input.note?.trim() || null,
        createdAt: new Date().toISOString(),
      };

      const nextRules = [newRule, ...previewPortfolioAlertRules];

      try {
        const evalRes = await fetchJson<{
          updatedRules?: PortfolioAlertRule[];
          notifications?: PortfolioNotificationEvent[];
        }>('/api/portfolio-alerts/preview-evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rules: nextRules,
            holdingsByPortfolio: previewHoldingsByPortfolio,
          }),
        });
        const committedRules = Array.isArray(evalRes?.updatedRules)
          ? (evalRes.updatedRules as PortfolioAlertRule[])
          : nextRules;
        setPreviewPortfolioAlertRules(committedRules);
        if (evalRes?.notifications?.length) {
          ingestTriggeredNotifications(evalRes.notifications);
        } else {
          notify('success', `Aturan alert real-time ${cleanSymbol} ditambahkan.`);
        }
      } catch {
        setPreviewPortfolioAlertRules(nextRules);
        notify('success', `Aturan alert real-time ${cleanSymbol} ditambahkan.`);
      }

      return newRule;
    },
    [user, apiFetch, refreshPortfolioAlerts, ingestTriggeredNotifications, notify, previewPortfolioAlertRules, previewHoldingsByPortfolio]
  );

  const updatePortfolioAlertRule: TerminalContextValue['updatePortfolioAlertRule'] = useCallback(
    async (ruleId, patch) => {
      if (user) {
        const res = await apiFetch<{
          rule: PortfolioAlertRule;
          triggeredNotifications: PortfolioNotificationEvent[];
        }>(`/api/portfolio-alerts/${ruleId}`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
        await refreshPortfolioAlerts();
        if (res.triggeredNotifications?.length) {
          ingestTriggeredNotifications(res.triggeredNotifications);
        }
      } else {
        const nextRules = previewPortfolioAlertRules.map((r) =>
          r.id === ruleId
            ? {
                ...r,
                ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
                ...(patch.thresholdValue !== undefined ? { thresholdValue: patch.thresholdValue } : {}),
                ...(patch.cooldownMinutes !== undefined ? { cooldownMinutes: patch.cooldownMinutes } : {}),
                ...(patch.resetTrigger || patch.thresholdValue !== undefined || patch.isActive === true
                  ? { lastTriggeredAt: null }
                  : {}),
              }
            : r
        );
        if (patch.isActive !== false) {
          try {
            const evalRes = await fetchJson<{
              updatedRules?: PortfolioAlertRule[];
              notifications?: PortfolioNotificationEvent[];
            }>('/api/portfolio-alerts/preview-evaluate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                rules: nextRules,
                holdingsByPortfolio: previewHoldingsByPortfolio,
              }),
            });
            const committedRules = Array.isArray(evalRes?.updatedRules)
              ? (evalRes.updatedRules as PortfolioAlertRule[])
              : nextRules;
            setPreviewPortfolioAlertRules(committedRules);
            if (evalRes?.notifications?.length) {
              ingestTriggeredNotifications(evalRes.notifications);
            }
          } catch {
            setPreviewPortfolioAlertRules(nextRules);
          }
        } else {
          setPreviewPortfolioAlertRules(nextRules);
        }
      }
      notify('info', 'Status aturan alert diperbarui.');
    },
    [user, apiFetch, refreshPortfolioAlerts, ingestTriggeredNotifications, previewPortfolioAlertRules, previewHoldingsByPortfolio, notify]
  );

  const deletePortfolioAlertRule = useCallback(
    async (ruleId: string) => {
      if (user) {
        await apiFetch(`/api/portfolio-alerts/${ruleId}`, { method: 'DELETE' });
        await refreshPortfolioAlerts();
      } else {
        setPreviewPortfolioAlertRules((prev) => prev.filter((r) => r.id !== ruleId));
      }
      notify('info', 'Aturan alert dihapus.');
    },
    [user, apiFetch, refreshPortfolioAlerts, notify]
  );

  const evaluatePortfolioAlertsNow = useCallback(
    async (portfolioId?: string): Promise<number> => {
      if (user) {
        const res = await apiFetch<{ notifications: PortfolioNotificationEvent[] }>('/api/portfolio-alerts/evaluate', {
          method: 'POST',
          body: JSON.stringify({ portfolioId }),
        });
        await refreshPortfolioAlerts();
        if (res.notifications?.length) {
          ingestTriggeredNotifications(res.notifications);
        } else {
          notify('info', 'Evaluasi selesai: belum ada posisi yang melewati ambang batas.');
        }
        return res.notifications?.length ?? 0;
      }

      const rulesToEval = portfolioId
        ? previewPortfolioAlertRules.filter((r) => r.portfolioId === portfolioId)
        : previewPortfolioAlertRules;
      const res = await fetchJson<{
        updatedRules?: PortfolioAlertRule[];
        notifications?: PortfolioNotificationEvent[];
      }>('/api/portfolio-alerts/preview-evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rules: rulesToEval,
          holdingsByPortfolio: previewHoldingsByPortfolio,
        }),
      });

      const count = Array.isArray(res?.notifications) ? res.notifications.length : 0;
      if (count > 0) {
        ingestTriggeredNotifications(res.notifications ?? [], res.updatedRules);
      } else {
        if (Array.isArray(res?.updatedRules)) {
          const mapById = new Map((res.updatedRules as PortfolioAlertRule[]).map((r) => [r.id, r]));
          setPreviewPortfolioAlertRules((prev) => prev.map((r) => mapById.get(r.id) ?? r));
        }
        notify('info', 'Evaluasi selesai: belum ada posisi yang melewati ambang batas.');
      }
      return count;
    },
    [user, apiFetch, refreshPortfolioAlerts, ingestTriggeredNotifications, previewPortfolioAlertRules, previewHoldingsByPortfolio, notify]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      const readAt = new Date().toISOString();
      if (user) {
        setDbPortfolioNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, isRead: true, readAt } : n))
        );
        await apiFetch(`/api/portfolio-notifications/${notificationId}/read`, { method: 'PATCH' });
      } else {
        setPreviewPortfolioNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, isRead: true, readAt } : n))
        );
      }
    },
    [user, apiFetch]
  );

  const markAllNotificationsRead = useCallback(
    async (portfolioId?: string) => {
      const readAt = new Date().toISOString();
      if (user) {
        setDbPortfolioNotifications((prev) =>
          prev.map((n) => (!portfolioId || n.portfolioId === portfolioId ? { ...n, isRead: true, readAt } : n))
        );
        await apiFetch('/api/portfolio-notifications/read-all', {
          method: 'POST',
          body: JSON.stringify({ portfolioId }),
        });
      } else {
        setPreviewPortfolioNotifications((prev) =>
          prev.map((n) => (!portfolioId || n.portfolioId === portfolioId ? { ...n, isRead: true, readAt } : n))
        );
      }
      notify('info', 'Semua notifikasi ditandai sudah dibaca.');
    },
    [user, apiFetch, notify]
  );

  const deletePortfolioNotification = useCallback(
    async (notificationId: string) => {
      if (user) {
        setDbPortfolioNotifications((prev) => prev.filter((n) => n.id !== notificationId));
        await apiFetch(`/api/portfolio-notifications/${notificationId}`, { method: 'DELETE' });
      } else {
        setPreviewPortfolioNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      }
    },
    [user, apiFetch]
  );

  const portfolioAlertRules = user ? dbPortfolioAlertRules : previewPortfolioAlertRules;
  const portfolioNotifications = user ? dbPortfolioNotifications : previewPortfolioNotifications;
  const unreadNotificationCount = useMemo(
    () => portfolioNotifications.filter((n) => !n.isRead).length,
    [portfolioNotifications]
  );

  return (
    <TerminalContext.Provider
      value={{
        theme,
        toggleTheme,
        user,
        authLoading,
        isAuthenticated: Boolean(user),
        signInWithGoogle,
        signOutUser,
        apiFetch,
        stocks,
        overview,
        marketLoading,
        syncingLive,
        lastSyncedAt,
        refreshMarket,
        syncLiveMarket,
        portfolios,
        activePortfolioId,
        setActivePortfolioId,
        activePortfolio,
        refreshPortfolios,
        addTransaction,
        deleteTransaction,
        createPortfolio,
        deletePortfolio,
        createBrokerAccount,
        savePortfolioTargets,
        watchlists,
        alerts,
        refreshWatchlists,
        addWatchlistItem,
        removeWatchlistItem,
        createAlert,
        deleteAlert,
        theses,
        notes,
        refreshJournal,
        createThesis,
        createNote,
        settings,
        updateSettings,
        lastBacktestResult,
        setLastBacktestResult,
        portfolioAlertRules,
        portfolioNotifications,
        unreadNotificationCount,
        realtimeConnected,
        refreshPortfolioAlerts,
        createPortfolioAlertRule,
        updatePortfolioAlertRule,
        deletePortfolioAlertRule,
        evaluatePortfolioAlertsNow,
        markNotificationRead,
        markAllNotificationsRead,
        deletePortfolioNotification,
        notify,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </TerminalContext.Provider>
  );
}

export function useTerminal() {
  const ctx = useContext(TerminalContext);
  if (!ctx) throw new Error('useTerminal must be used within TerminalProvider');
  return ctx;
}
