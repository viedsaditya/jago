"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Header, HeaderUser } from "@/components/Header";
import { MetricCards } from "@/components/MetricCards";
import { InvoiceTable } from "@/components/InvoiceTable";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { SyncModal } from "@/components/SyncModal";
import { CronInfoModal } from "@/components/CronInfoModal";
import { UserManagementModal } from "@/components/UserManagementModal";
import { CargoInvoice, CronStats } from "@/types/invoice";
import { Database, Activity, Clock } from "lucide-react";

export default function DashboardPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<HeaderUser | null>(null);
  const [isUsersModalOpen, setIsUsersModalOpen] = useState(false);
  // Invoices & Pagination State
  const [invoices, setInvoices] = useState<CargoInvoice[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [stats, setStats] = useState<any>(null);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [isSyncing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // System Health
  const [oracleStatus, setOracleStatus] = useState<{
    success: boolean;
    message: string;
    version?: string;
  } | null>(null);
  const [postgresStatus, setPostgresStatus] = useState<{
    success: boolean;
    message: string;
    version?: string;
  } | null>(null);
  const [cronStats, setCronStats] = useState<CronStats | null>(null);

  // Modals state
  const [selectedInvoice, setSelectedInvoice] = useState<CargoInvoice | null>(null);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isCronModalOpen, setIsCronModalOpen] = useState(false);

  // Filter state
  const [activeFilters, setActiveFilters] = useState<{
    search?: string;
    status?: string;
    invoiceType?: string;
    domInt?: string;
    incOut?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  }>({});

  // 0. Fetch current logged-in user
  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      if (data.authenticated && data.user) {
        setCurrentUser(data.user);
      } else {
        router.replace("/login");
      }
    } catch {
      // ignore transient errors
    }
  }, [router]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setCurrentUser(null);
      router.replace("/login");
      router.refresh();
    }
  };

  // 1. Fetch Health Status
  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health");
      const data = await res.json();
      setOracleStatus(data.oracle);
      setPostgresStatus(data.postgres);
      setCronStats(data.cron);
    } catch {
      // ignore
    }
  }, []);

  // 2. Fetch Invoices and Stats
  const fetchInvoices = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("page", page.toString());
        params.set("limit", "20");

        if (activeFilters.search) params.set("search", activeFilters.search);
        if (activeFilters.status) params.set("status", activeFilters.status);
        if (activeFilters.invoiceType) params.set("invoiceType", activeFilters.invoiceType);
        if (activeFilters.domInt) params.set("domInt", activeFilters.domInt);
        if (activeFilters.incOut) params.set("incOut", activeFilters.incOut);
        if (activeFilters.date) params.set("date", activeFilters.date);
        if (activeFilters.startDate) params.set("startDate", activeFilters.startDate);
        if (activeFilters.endDate) params.set("endDate", activeFilters.endDate);

        const res = await fetch(`/api/invoices?${params.toString()}`);
        const json = await res.json();

        if (json.success) {
          setInvoices(json.data || []);
          if (json.pagination) {
            setPagination(json.pagination);
          }
          if (json.stats) {
            setStats(json.stats);
          }
        }
      } catch (err) {
        console.error("Failed to fetch invoices:", err);
      } finally {
        setLoading(false);
      }
    },
    [activeFilters]
  );

  useEffect(() => {
    fetchCurrentUser();
    fetchHealth();
    fetchInvoices(1);

    // Periodic check every 30s
    const timer = setInterval(() => {
      fetchHealth();
    }, 30000);

    return () => clearInterval(timer);
  }, [fetchCurrentUser, fetchHealth, fetchInvoices]);

  const handleFilterChange = (filters: typeof activeFilters) => {
    setActiveFilters((prev) => ({ ...prev, ...filters }));
  };

  const handlePageChange = (newPage: number) => {
    fetchInvoices(newPage);
  };

  const refreshAll = () => {
    fetchHealth();
    fetchInvoices(pagination.page);
  };

  // 3. Export to Excel (all rows matching active filters, or selected rows)
  const handleExportExcel = async (invoiceNumbers?: string[]) => {
    setIsExporting(true);
    try {
      const res = await fetch("/api/invoices/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...activeFilters, invoiceNumbers }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="?([^"]+)"?/);
      const fileName = match?.[1] || "JAGO_Cargo_Invoices.xlsx";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(`Export Excel gagal: ${msg}`);
    } finally {
      setIsExporting(false);
    }
  };

  const hasSyncLogs = stats?.recentSyncLogs && stats.recentSyncLogs.length > 0;

  // Label for active tab filter: All / Standard / Credit Note / Pending / Posted
  const exportLabel = (() => {
    const parts: string[] = [];
    if (activeFilters.invoiceType === "STANDARD") parts.push("Standard");
    else if (activeFilters.invoiceType === "CREDIT_NOTE") parts.push("Credit Note");
    if (activeFilters.status === "N") parts.push("Pending");
    else if (activeFilters.status === "Y") parts.push("Posted");
    return parts.length > 0 ? parts.join(" ") : "All";
  })();

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Header */}
      <Header
        oracleStatus={oracleStatus}
        postgresStatus={postgresStatus}
        cronStats={cronStats}
        currentUser={currentUser}
        isSyncing={isSyncing}
        isExporting={isExporting}
        exportLabel={exportLabel}
        exportCount={loading ? undefined : pagination.total}
        onTriggerSync={() => setIsSyncModalOpen(true)}
        onExportExcel={() => handleExportExcel()}
        onRefresh={refreshAll}
        onOpenCronModal={() => setIsCronModalOpen(true)}
        onOpenUsersModal={() => setIsUsersModalOpen(true)}
        onLogout={handleLogout}
      />

      {/* Main Content: fills remaining viewport height */}
      <main className="flex-1 min-h-0 w-full px-4 sm:px-6 py-3 flex flex-col gap-3">
        {/* KPI Summary Cards */}
        <div className="shrink-0">
          <MetricCards stats={stats} loading={loading} />
        </div>

        {/* Database Quick Notice if PostgreSQL needs credentials */}
        {postgresStatus && !postgresStatus.success && (
          <div className="shrink-0 px-4 py-2 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-200 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Database className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="truncate">
                <strong className="font-semibold text-amber-300">PostgreSQL Connection Notice:</strong>{" "}
                <span className="text-slate-400">Please ensure PostgreSQL credentials in <code>.env</code> are correct.</span>
              </span>
            </div>
            <button
              onClick={refreshAll}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs transition-all cursor-pointer whitespace-nowrap"
            >
              Re-check
            </button>
          </div>
        )}

        {/* Workspace: Invoice table (left) + Sync logs (right) */}
        <div
          className={`flex-1 min-h-0 grid grid-cols-1 gap-3 ${
            hasSyncLogs ? "xl:grid-cols-[minmax(0,1fr)_360px]" : ""
          }`}
        >
          {/* Invoices Table (scrolls internally) */}
          <div className="min-h-0">
            <InvoiceTable
              invoices={invoices}
              loading={loading}
              pagination={pagination}
              stats={stats}
              onPageChange={handlePageChange}
              onFilterChange={handleFilterChange}
              onSelectInvoice={(inv) => setSelectedInvoice(inv)}
              onRefresh={refreshAll}
              onExportSelected={(ids) => handleExportExcel(ids)}
            />
          </div>

          {/* Sync History Audit Panel */}
          {hasSyncLogs && (
            <aside className="hidden xl:flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/80 shadow-sm overflow-hidden">
              <div className="shrink-0 flex items-center gap-2.5 px-4 py-2.5 border-b border-slate-800 bg-slate-950">
                <div className="p-1.5 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-300">
                  <Activity className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">Recent Sync Logs</h3>
                  <p className="text-[11px] text-slate-400 font-medium truncate">Oracle → PostgreSQL audit history</p>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-slate-800/60 text-xs">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {stats.recentSyncLogs.map((log: any, idx: number) => (
                  <div key={idx} className="px-4 py-2.5 space-y-1.5 hover:bg-slate-800/30 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border tracking-wide ${
                            log.status === "SUCCESS"
                              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                              : "bg-rose-500/15 text-rose-300 border-rose-500/40"
                          }`}
                        >
                          {log.status}
                        </span>
                        <span className="font-mono text-purple-300 text-[10px] font-semibold bg-purple-500/10 border border-purple-500/30 px-1.5 py-0.5 rounded">
                          {log.trigger_type}
                        </span>
                      </div>
                      <span className="text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">
                        +{log.inserted_count} new
                      </span>
                    </div>
                    <div className="text-slate-300 text-[11px]">
                      Fetched <strong className="text-white font-mono">{Number(log.total_fetched).toLocaleString("en-US")}</strong>
                      <span className="text-slate-400"> ({log.standard_count} Std • {log.credit_note_count} CN • {log.skipped_count} existing)</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                      <Clock className="h-3 w-3" />
                      <span>{log.duration_ms}ms</span>
                      <span className="text-slate-600">•</span>
                      <span suppressHydrationWarning>
                        {new Date(log.created_at).toLocaleString("en-US", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          )}
        </div>
      </main>

      {/* Modals */}
      <InvoiceDetailModal
        invoice={selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
        onPostSuccess={refreshAll}
      />

      <SyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onSyncComplete={() => {
          fetchHealth();
          fetchInvoices(1);
        }}
      />

      <CronInfoModal
        isOpen={isCronModalOpen}
        onClose={() => setIsCronModalOpen(false)}
        cronStats={cronStats}
        onConfigUpdated={refreshAll}
      />

      <UserManagementModal
        isOpen={isUsersModalOpen}
        onClose={() => setIsUsersModalOpen(false)}
        currentUserId={currentUser?.id}
      />
    </div>
  );
}
