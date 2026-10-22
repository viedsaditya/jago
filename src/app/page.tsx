"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Header } from "@/components/Header";
import { MetricCards } from "@/components/MetricCards";
import { InvoiceTable } from "@/components/InvoiceTable";
import { InvoiceDetailModal } from "@/components/InvoiceDetailModal";
import { SyncModal } from "@/components/SyncModal";
import { CronInfoModal } from "@/components/CronInfoModal";
import { CargoInvoice, CronStats } from "@/types/invoice";
import { Database, Activity, Clock } from "lucide-react";

export default function DashboardPage() {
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
  const [isSyncing, setIsSyncing] = useState(false);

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
    fetchHealth();
    fetchInvoices(1);

    // Periodic check every 30s
    const timer = setInterval(() => {
      fetchHealth();
    }, 30000);

    return () => clearInterval(timer);
  }, [fetchHealth, fetchInvoices]);

  const handleFilterChange = (filters: typeof activeFilters) => {
    setActiveFilters((prev) => ({ ...prev, ...filters }));
  };

  const handlePageChange = (newPage: number) => {
    fetchInvoices(newPage);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      {/* Header */}
      <Header
        oracleStatus={oracleStatus}
        postgresStatus={postgresStatus}
        cronStats={cronStats}
        isSyncing={isSyncing}
        onTriggerSync={() => setIsSyncModalOpen(true)}
        onRefresh={() => {
          fetchHealth();
          fetchInvoices(pagination.page);
        }}
        onOpenCronModal={() => setIsCronModalOpen(true)}
      />

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* KPI Summary Cards */}
        <MetricCards stats={stats} loading={loading} />

        {/* Database Quick Notice if PostgreSQL needs credentials */}
        {!postgresStatus?.success && (
          <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Database className="h-5 w-5 text-amber-400 shrink-0" />
              <div>
                <strong className="font-semibold block text-amber-300">
                  Konfigurasi Koneksi PostgreSQL
                </strong>
                <span className="text-slate-400 text-[11px]">
                  Database Oracle terhubung ke <code>192.168.4.71:1521/cosdbcgk</code>. Pastikan konfigurasi PostgreSQL di <code>.env</code> sudah sesuai.
                </span>
              </div>
            </div>
            <button
              onClick={() => {
                fetchHealth();
                fetchInvoices(pagination.page);
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs self-start sm:self-center transition-all cursor-pointer whitespace-nowrap"
            >
              Cek Ulang Koneksi
            </button>
          </div>
        )}

        {/* Invoices Table */}
        <InvoiceTable
          invoices={invoices}
          loading={loading}
          pagination={pagination}
          onPageChange={handlePageChange}
          onFilterChange={handleFilterChange}
          onSelectInvoice={(inv) => setSelectedInvoice(inv)}
        />

        {/* Sync History Audit Card */}
        {stats?.recentSyncLogs && stats.recentSyncLogs.length > 0 && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                <Activity className="h-4 w-4 text-purple-400" />
                <span>Log Riwayat Sinkronisasi Terakhir</span>
              </div>
              <span className="text-xs text-slate-400 font-mono font-medium">
                Tabel Audit: sync_logs (PostgreSQL)
              </span>
            </div>

            <div className="divide-y divide-slate-800/80 text-xs sm:text-sm">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {stats.recentSyncLogs.map((log: any, idx: number) => (
                <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-bold border ${
                        log.status === "SUCCESS"
                          ? "bg-emerald-950/80 text-emerald-300 border-emerald-500/40"
                          : "bg-rose-950/80 text-rose-300 border-rose-500/40"
                      }`}
                    >
                      {log.status}
                    </span>
                    <span className="font-mono text-purple-300 text-xs font-semibold">
                      {log.trigger_type}
                    </span>
                    <span className="text-slate-200 text-xs">
                      Ditarik: <strong className="text-white font-mono font-bold">{log.total_fetched}</strong> ({log.standard_count} Std / {log.credit_note_count} CN)
                    </span>
                    <span className="text-emerald-400 text-xs font-mono font-bold">
                      +{log.inserted_count} baru
                    </span>
                    <span className="text-slate-400 text-xs font-medium">
                      ({log.skipped_count} terdaftar)
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span className="text-slate-300">{log.duration_ms}ms</span>
                    <span>•</span>
                    <span className="text-slate-200">{new Date(log.created_at).toLocaleString("id-ID")}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Modals */}
      <InvoiceDetailModal
        invoice={selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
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
        onConfigUpdated={() => {
          fetchHealth();
          fetchInvoices(pagination.page);
        }}
      />
    </div>
  );
}
