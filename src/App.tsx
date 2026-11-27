import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { TerminalProvider } from './context/TerminalContext.tsx';
import { TerminalShell } from './components/layout/TerminalShell.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import {
  PortfolioListPage,
  PortfolioDetailPage,
  HoldingsPage,
  TransactionsPage,
} from './pages/PortfolioPages.tsx';
import { MarketsPage, StocksListPage, StockDetailPage } from './pages/MarketPages.tsx';
import { ScreenerPage } from './pages/ScreenerPage.tsx';
import { ValuationPage, ResearchPage } from './pages/ResearchAndValuationPages.tsx';
import { TechnicalPage } from './pages/TechnicalPage.tsx';
import { DividendsPage, SectorsPage } from './pages/DividendsAndSectorsPages.tsx';
import { RiskPage } from './pages/RiskPage.tsx';
import { BacktestBuilderPage, BacktestDetailPage } from './pages/BacktestPages.tsx';
import {
  WatchlistsPage,
  JournalPage,
  ReportsPage,
  DataCenterPage,
  SettingsPage,
} from './pages/WorkspaceToolsPages.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <TerminalProvider>
        <TerminalShell>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/portfolio" element={<PortfolioListPage />} />
            <Route path="/portfolio/:id" element={<PortfolioDetailPage />} />
            <Route path="/holdings" element={<HoldingsPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/markets" element={<MarketsPage />} />
            <Route path="/stocks" element={<StocksListPage />} />
            <Route path="/stocks/:symbol" element={<StockDetailPage />} />
            <Route path="/screener" element={<ScreenerPage />} />
            <Route path="/research" element={<ResearchPage />} />
            <Route path="/valuation" element={<ValuationPage />} />
            <Route path="/technical" element={<TechnicalPage />} />
            <Route path="/dividends" element={<DividendsPage />} />
            <Route path="/sectors" element={<SectorsPage />} />
            <Route path="/risk" element={<RiskPage />} />
            <Route path="/backtest" element={<BacktestBuilderPage />} />
            <Route path="/backtest/:id" element={<BacktestDetailPage />} />
            <Route path="/watchlists" element={<WatchlistsPage />} />
            <Route path="/journal" element={<JournalPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/data-center" element={<DataCenterPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </TerminalShell>
      </TerminalProvider>
    </BrowserRouter>
  );
}
