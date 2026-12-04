"use client";

import React, { useState, useEffect, useRef } from "react";
import { CargoInvoice } from "@/types/invoice";
import {
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  AlertCircle,
  RotateCcw,
  Layers,
  FileCheck,
  FileMinus,
  Clock,
  Calendar,
  Send,
  CheckCircle2,
  Loader2,
  X,
  ArrowRight,
  FileSpreadsheet,
} from "lucide-react";

interface InvoiceTableProps {
  invoices: CargoInvoice[];
  loading: boolean;
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats?: {
    totalInvoices?: number;
    standardCount?: number;
    creditNoteCount?: number;
    pendingNCount?: number;
    processedYCount?: number;
  } | null;
  onPageChange: (newPage: number) => void;
  onFilterChange: (filters: {
    search?: string;
    status?: string;
    invoiceType?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  }) => void;
  onSelectInvoice: (invoice: CargoInvoice) => void;
  onRefresh?: () => void;
  onExportSelected?: (invoiceNumbers: string[]) => void;
}

function formatRupiah(val: number | null | undefined): string {
  if (val === null || val === undefined) return "Rp 0";
  const num = Number(val);
  const isNeg = num < 0;
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(abs);
  return isNeg ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || isNaN(Number(val))) return "0";
  return new Intl.NumberFormat("id-ID").format(Number(val));
}

function formatDate(val: string | Date | null | undefined): string {
  if (!val) return "-";
  try {
    const d = new Date(val);
    return d.toLocaleDateString("en-US", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(val);
  }
}

function getTodayDate(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function InvoiceTable({
  invoices,
  loading,
  pagination,
  stats,
  onPageChange,
  onFilterChange,
  onSelectInvoice,
  onRefresh,
  onExportSelected,
}: InvoiceTableProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [invoiceType, setInvoiceType] = useState("ALL");
  const [selectedDate, setSelectedDate] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Selection State (Multi-select)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Posting State & Feedback
  const [isPosting, setIsPosting] = useState(false);
  const [showResponseDetails, setShowResponseDetails] = useState(true);
  const [postNotification, setPostNotification] = useState<{
    type: "success" | "error";
    text: string;
    endpoint?: string;
    results?: Array<{
      no_invoice: string;
      success: boolean;
      httpStatus: number;
      endpoint: string;
      response: unknown;
      error?: string;
    }>;
  } | null>(null);

  // Split search keywords by comma for UI count badge
  const searchKeywords = search
    .split(/[,;\n]+/)
    .map((k) => k.trim())
    .filter((k) => k.length > 0);

  // Selection calculations
  const isAllSelected =
    invoices.length > 0 && invoices.every((inv) => selectedIds.has(inv.no_invoice));
  const isSomeSelected =
    invoices.some((inv) => selectedIds.has(inv.no_invoice)) && !isAllSelected;

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      // Uncheck all invoices on this page
      setSelectedIds((prev) => {
        const next = new Set(prev);
        invoices.forEach((inv) => next.delete(inv.no_invoice));
        return next;
      });
    } else {
      // Check all invoices on this page
      setSelectedIds((prev) => {
        const next = new Set(prev);
        invoices.forEach((inv) => next.add(inv.no_invoice));
        return next;
      });
    }
  };

  const handleToggleSelectOne = (noInvoice: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(noInvoice)) {
        next.delete(noInvoice);
      } else {
        next.add(noInvoice);
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleCopySelectedInvoices = () => {
    const arr = Array.from(selectedIds);
    if (arr.length === 0) return;
    navigator.clipboard.writeText(arr.join(", "));
    setCopyFeedback(`${arr.length} Invoice No. copied!`);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  const handleCopySelectedSMU = () => {
    const selectedInvs = invoices.filter((inv) => selectedIds.has(inv.no_invoice));
    const smus = selectedInvs.map((inv) => inv.smu).filter(Boolean);
    if (smus.length === 0) return;
    navigator.clipboard.writeText(smus.join(", "));
    setCopyFeedback(`${smus.length} SMU/AWB copied!`);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  // Selected revenue sum (for selected invoices on current page)
  const selectedRevenueSum = invoices
    .filter((inv) => selectedIds.has(inv.no_invoice))
    .reduce((acc, inv) => acc + (inv.total_pendapatan_tanpa_ppn || 0), 0);

  // POST multiple selected invoices to JAGO AP2 API (and change status N -> Y on success)
  const handlePostSelected = async () => {
    const arr = Array.from(selectedIds);
    if (arr.length === 0) return;

    setIsPosting(true);
    setPostNotification(null);
    setShowResponseDetails(true);
    try {
      const res = await fetch("/api/invoices/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceNumbers: arr, status: "Y" }),
      });
      const data = await res.json();
      if (data.success) {
        setPostNotification({
          type: "success",
          text: data.message || `Successfully posted ${data.updatedCount} invoices to JAGO API!`,
          endpoint: data.endpoint,
          results: data.results,
        });
        setSelectedIds(new Set());
        if (onRefresh) onRefresh();
      } else {
        setPostNotification({
          type: "error",
          text: data.error || data.message || "Failed to post invoices to JAGO API.",
          endpoint: data.endpoint,
          results: data.results,
        });
        if (data.updatedCount > 0 && onRefresh) onRefresh();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setPostNotification({
        type: "error",
        text: `Error posting invoices: ${msg}`,
      });
    } finally {
      setIsPosting(false);
    }
  };

  // POST single invoice to JAGO AP2 API (and change status N -> Y on success)
  const handlePostSingle = async (noInvoice: string) => {
    setIsPosting(true);
    setPostNotification(null);
    setShowResponseDetails(true);
    try {
      const res = await fetch("/api/invoices/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceNumbers: [noInvoice], status: "Y" }),
      });
      const data = await res.json();
      if (data.success) {
        setPostNotification({
          type: "success",
          text: data.message || `Invoice ${noInvoice} berhasil dikirim ke JAGO API (status 'Y')!`,
          endpoint: data.endpoint,
          results: data.results,
        });
        if (onRefresh) onRefresh();
      } else {
        setPostNotification({
          type: "error",
          text: data.error || data.message || "Failed to post invoice to JAGO API.",
          endpoint: data.endpoint,
          results: data.results,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setPostNotification({
        type: "error",
        text: `Error: ${msg}`,
      });
    } finally {
      setIsPosting(false);
    }
  };

  // Tab switching helper
  const handleTabChange = (type: "ALL" | "STANDARD" | "CREDIT_NOTE" | "PENDING_N" | "POSTED_Y") => {
    let nextType = "ALL";
    let nextStatus = "ALL";

    if (type === "STANDARD") {
      nextType = "STANDARD";
    } else if (type === "CREDIT_NOTE") {
      nextType = "CREDIT_NOTE";
    } else if (type === "PENDING_N") {
      nextStatus = "N";
    } else if (type === "POSTED_Y") {
      nextStatus = "Y";
    }

    setInvoiceType(nextType);
    setStatus(nextStatus);

    onFilterChange({
      search,
      status: nextStatus,
      invoiceType: nextType,
      date: selectedDate || undefined,
      startDate: selectedDate || undefined,
      endDate: selectedDate || undefined,
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
  };

  // Auto-search as the user types (debounced 250ms)
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      onFilterChange({
        search,
        status,
        invoiceType,
        date: selectedDate || undefined,
        startDate: selectedDate || undefined,
        endDate: selectedDate || undefined,
      });
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const handleDateSelect = (newDate: string) => {
    setSelectedDate(newDate);
    onFilterChange({
      search,
      status,
      invoiceType,
      date: newDate || undefined,
      startDate: newDate || undefined,
      endDate: newDate || undefined,
    });
  };

  const handleResetFilters = () => {
    setSearch("");
    setStatus("ALL");
    setInvoiceType("ALL");
    setSelectedDate("");
    onFilterChange({
      search: "",
      status: "ALL",
      invoiceType: "ALL",
      date: undefined,
      startDate: undefined,
      endDate: undefined,
    });
  };

  const copyNoInvoice = (noInvoice: string) => {
    navigator.clipboard.writeText(noInvoice);
    setCopiedId(noInvoice);
    setTimeout(() => setCopiedId(null), 1200);
  };

  const hasActiveFilters = search || status !== "ALL" || invoiceType !== "ALL" || selectedDate !== "";

  return (
    <div className="h-full min-h-0 flex flex-col rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden shadow-sm">
      {/* Top Filter Tabs */}
      <div className="shrink-0 px-4 py-2 border-b border-slate-800 bg-slate-950 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {[
            { id: "ALL", label: "All", count: stats?.totalInvoices, icon: Layers, active: invoiceType === "ALL" && status === "ALL" },
            { id: "STANDARD", label: "Standard", count: stats?.standardCount, icon: FileCheck, active: invoiceType === "STANDARD" },
            { id: "CREDIT_NOTE", label: "Credit Note", count: stats?.creditNoteCount, icon: FileMinus, active: invoiceType === "CREDIT_NOTE" },
            { id: "PENDING_N", label: "Pending (N)", count: stats?.pendingNCount, icon: Clock, active: status === "N" },
            { id: "POSTED_Y", label: "Posted (Y)", count: stats?.processedYCount, icon: CheckCircle2, active: status === "Y" },
          ].map((tab) => {
            const Icon = tab.icon;
            const countVal = tab.count !== undefined && tab.count !== null ? formatNumber(tab.count) : null;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id as any)}
                className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
                  tab.active
                    ? "bg-blue-600 text-white font-bold shadow-sm shadow-blue-600/30"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/80 font-medium"
                }`}
              >
                <Icon className={`h-4 w-4 ${tab.active ? "text-white" : "text-slate-400"}`} />
                <span>{tab.label}</span>
                {countVal !== null && (
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.2 rounded-full tabular-nums ${
                      tab.active
                        ? "bg-blue-800 text-blue-100"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {countVal}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {hasActiveFilters && (
          <button
            onClick={handleResetFilters}
            className="flex items-center gap-1.5 text-xs font-semibold text-rose-300 hover:text-rose-200 bg-rose-950/40 hover:bg-rose-950/80 px-2.5 py-1 rounded-md border border-rose-500/30 transition-all cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {/* Toast / Notification Banner for Posting with JAGO API Response */}
      {postNotification && (
        <div
          className={`shrink-0 px-4 py-2.5 border-b text-xs transition-all space-y-2 ${
            postNotification.type === "success"
              ? "bg-emerald-950/90 text-emerald-200 border-emerald-500/40"
              : "bg-rose-950/90 text-rose-200 border-rose-500/40"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 font-semibold">
              {postNotification.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
              )}
              <span className="truncate">{postNotification.text}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {postNotification.results && postNotification.results.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowResponseDetails((v) => !v)}
                  className="text-slate-200 hover:text-white text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-900/70 border border-slate-700 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {showResponseDetails ? "Hide Response" : "Show Response"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPostNotification(null)}
                className="text-slate-400 hover:text-white text-xs font-semibold px-2 py-0.5 rounded hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          {showResponseDetails && postNotification.results && postNotification.results.length > 0 && (
            <div className="rounded-lg bg-slate-950/90 border border-slate-800 p-2.5 max-h-44 overflow-auto custom-scrollbar space-y-1.5 font-mono text-[11px]">
              {postNotification.endpoint && (
                <div className="text-slate-400">
                  Endpoint: <span className="text-cyan-300">{postNotification.endpoint}</span>
                </div>
              )}
              {postNotification.results.map((item, idx) => (
                <div
                  key={`${item.no_invoice}-${idx}`}
                  className="p-2 rounded bg-slate-900/80 border border-slate-800/80 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{item.no_invoice}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        item.success
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                      }`}
                    >
                      HTTP {item.httpStatus || "ERR"} • {item.success ? "SUCCESS" : "FAILED"}
                    </span>
                  </div>
                  <pre className="text-slate-300 whitespace-pre-wrap break-all">
                    {item.response !== null && item.response !== undefined
                      ? typeof item.response === "string"
                        ? item.response
                        : JSON.stringify(item.response, null, 2)
                      : item.error || "No response body"}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Focused Toolbar: Search & Date Filter */}
      <div className="shrink-0 px-4 py-2.5 border-b border-slate-800 bg-slate-900/60 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        {/* Search Input supporting comma delimiters (auto-searches on typing) */}
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-xl">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Ketik Invoice No, SMU, Flight (pisahkan koma untuk banyak data)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-20 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-medium h-10"
          />

          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {searchKeywords.length > 1 && (
              <span
                className="hidden md:inline-flex items-center text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-950 border border-blue-500/50 text-blue-300"
                title={`${searchKeywords.length} search keywords detected`}
              >
                {searchKeywords.length} items
              </span>
            )}
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                title="Clear search keywords"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* Date Filter Controls */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-3 h-10">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateSelect(e.target.value)}
              className="bg-transparent text-xs sm:text-sm text-slate-100 font-medium focus:outline-none cursor-pointer"
              title="Filter by specific date"
            />
          </div>

          <button
            type="button"
            onClick={() => handleDateSelect(getTodayDate())}
            className={`px-3.5 h-10 rounded-lg text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
              selectedDate === getTodayDate()
                ? "bg-blue-600 text-white border-blue-500 shadow-sm"
                : "bg-slate-950 border-slate-700 text-slate-200 hover:text-white hover:bg-slate-800"
            }`}
          >
            Today
          </button>

          {selectedDate && (
            <button
              type="button"
              onClick={() => handleDateSelect("")}
              className="px-3 h-10 rounded-lg text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-950/60 border border-slate-700 bg-slate-950 transition-all cursor-pointer whitespace-nowrap"
              title="Show all dates"
            >
              All Dates
            </button>
          )}

          <div className="hidden xl:flex items-center gap-1.5 pl-3 border-l border-slate-800 text-xs text-slate-400 whitespace-nowrap font-medium">
            <span>Total:</span>
            <strong className="text-white font-mono font-bold">{pagination.total.toLocaleString("en-US")}</strong>
          </div>
        </div>
      </div>

      {/* Batch Action Bar (Displayed when 1 or more invoices are selected) */}
      {selectedIds.size > 0 && (
        <div className="shrink-0 px-4 py-2 bg-blue-950/60 border-b border-blue-500/40 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm animate-in fade-in duration-150">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-bold text-white bg-blue-600 px-2.5 py-1 rounded-md text-xs shadow-sm">
              <Check className="h-3.5 w-3.5" />
              {selectedIds.size} Selected
            </span>
            {selectedRevenueSum !== 0 && (
              <span className="text-xs text-slate-200 font-medium hidden md:inline">
                Selected Subtotal: <strong className="text-emerald-300 font-mono font-bold">{formatRupiah(selectedRevenueSum)}</strong>
              </span>
            )}
            {copyFeedback && (
              <span className="text-xs font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-500/40 px-2.5 py-0.5 rounded-full animate-in fade-in">
                {copyFeedback}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Post Button */}
            <button
              type="button"
              onClick={handlePostSelected}
              disabled={isPosting}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs border border-emerald-400/50 shadow-md transition-all cursor-pointer"
              title="Post selected invoices (Status N becomes Y)"
            >
              {isPosting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Posting...</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  <span>Post ({selectedIds.size})</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopySelectedInvoices}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700 transition-all cursor-pointer shadow-sm"
              title="Copy selected invoice numbers (comma-separated)"
            >
              <Copy className="h-3.5 w-3.5 text-blue-400" />
              <span>Copy Invoice Nos ({selectedIds.size})</span>
            </button>

            <button
              type="button"
              onClick={handleCopySelectedSMU}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700 transition-all cursor-pointer shadow-sm"
              title="Copy selected SMU numbers"
            >
              <Copy className="h-3.5 w-3.5 text-cyan-400" />
              <span>Copy SMU</span>
            </button>

            {onExportSelected && (
              <button
                type="button"
                onClick={() => onExportSelected(Array.from(selectedIds))}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700 transition-all cursor-pointer shadow-sm"
                title="Export selected invoices to Excel"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                <span>Export Excel ({selectedIds.size})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleClearSelection}
              className="px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-rose-400 hover:bg-slate-800 font-medium text-xs transition-colors cursor-pointer"
            >
              Deselect All
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
        <table className="w-full text-left text-sm text-slate-200">
          <thead className="sticky top-0 z-10 bg-slate-950 uppercase text-[11px] tracking-wider font-bold text-slate-400 border-b border-slate-800 select-none">
            <tr>
              {/* Select All Checkbox */}
              <th className="py-3 px-3.5 w-10 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = isSomeSelected;
                  }}
                  onChange={handleToggleSelectAll}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500 focus:ring-offset-slate-950 cursor-pointer accent-blue-600"
                  title={isAllSelected ? "Deselect all on this page" : "Select all on this page"}
                />
              </th>
              <th className="py-3 px-4 whitespace-nowrap">Invoice No.</th>
              <th className="py-3 px-3 whitespace-nowrap">Date</th>
              <th className="py-3 px-3 whitespace-nowrap">SMU / AWB</th>
              <th className="py-3 px-3 whitespace-nowrap">Airline / Flight</th>
              <th className="py-3 px-3 text-center whitespace-nowrap">Route</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">Pieces / Weight</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">Net Total</th>
              <th className="py-3 px-3 text-center whitespace-nowrap">Type</th>
              <th className="py-3 px-3 text-center whitespace-nowrap">Status</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {loading ? (
              <tr>
                <td colSpan={11} className="py-16 text-center text-slate-200">
                  <div className="flex flex-col items-center justify-center gap-2.5">
                    <div className="h-7 w-7 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-sm font-semibold text-slate-200">Loading invoices...</span>
                  </div>
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-16 text-center text-slate-200">
                  <div className="max-w-xs mx-auto flex flex-col items-center gap-2">
                    <AlertCircle className="h-8 w-8 text-slate-400" />
                    <span className="font-bold text-white text-base">No invoice records found</span>
                    <span className="text-xs sm:text-sm text-slate-400">
                      {selectedDate
                        ? `No invoice transactions on ${selectedDate}.`
                        : "Try adjusting your search keywords or active filters."}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              invoices.map((inv) => {
                const isCN = inv.invoice_type === "CREDIT_NOTE";
                const isPendingN = inv.status === "N";
                const isSelected = selectedIds.has(inv.no_invoice);
                const netAmount = Number(inv.total_pendapatan_tanpa_ppn || 0);
                const isZeroNet = netAmount === 0;
                const koliNum = Number(inv.koli || 0);
                const beratNum = Number(inv.berat || 0);
                const isZeroShipment = koliNum === 0 && beratNum === 0;

                return (
                  <tr
                    key={inv.no_invoice}
                    className={`transition-colors group cursor-pointer ${
                      isSelected
                        ? "bg-blue-950/40 hover:bg-blue-950/60 border-l-4 border-l-blue-500"
                        : "hover:bg-slate-800/70"
                    }`}
                    onClick={() => onSelectInvoice(inv)}
                  >
                    {/* Checkbox Select Satu-Satu */}
                    <td
                      className="py-3 px-3.5 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelectOne(inv.no_invoice)}
                        className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500 focus:ring-offset-slate-950 cursor-pointer accent-blue-600"
                        title={isSelected ? "Deselect this invoice" : "Select this invoice"}
                      />
                    </td>

                    {/* No Invoice */}
                    <td className="py-3 px-4 font-mono font-bold text-xs sm:text-sm whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className={`tracking-tight ${isCN ? "text-rose-300 font-extrabold" : "text-white"}`}>
                          {inv.no_invoice}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyNoInvoice(inv.no_invoice);
                          }}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Copy Invoice No"
                        >
                          {copiedId === inv.no_invoice ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>

                    {/* Tanggal */}
                    <td className="py-3 px-3 text-slate-300 text-xs font-medium whitespace-nowrap">
                      {formatDate(inv.tanggal)}
                    </td>

                    {/* SMU */}
                    <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-300 whitespace-nowrap tracking-wide">
                      {inv.smu || <span className="text-slate-600">-</span>}
                    </td>

                    {/* Airline & Flight */}
                    <td className="py-3 px-3 text-xs whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-white bg-slate-800/80 px-1.5 py-0.5 rounded border border-slate-700/60 tracking-wider">
                          {inv.kdairline || "-"}
                        </span>
                        {inv.flight_number && (
                          <span className="text-slate-300 font-mono font-medium text-[11px]">
                            {inv.flight_number}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Rute (Ori - Des) */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 font-mono text-slate-200 font-bold bg-slate-800/90 px-2 py-0.5 rounded border border-slate-700/80 text-xs">
                        <span>{inv.asal || "?"}</span>
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                        <span>{inv.tujuan || "?"}</span>
                      </span>
                    </td>

                    {/* Koli / Berat */}
                    <td className="py-3 px-3 text-right text-xs whitespace-nowrap">
                      {isZeroShipment ? (
                        <span className="text-slate-500 font-mono text-xs">0 pcs • 0 kg</span>
                      ) : (
                        <span className="font-medium text-slate-300 font-mono">
                          <strong className="text-white font-bold">{formatNumber(koliNum)}</strong>
                          <span className="text-slate-400 text-[11px] ml-0.5">pcs</span>
                          <span className="text-slate-600 mx-1.5">•</span>
                          <strong className="text-white font-bold">{formatNumber(beratNum)}</strong>
                          <span className="text-slate-400 text-[11px] ml-0.5">kg</span>
                        </span>
                      )}
                    </td>

                    {/* Net Revenue */}
                    <td
                      className={`py-3 px-3 text-right font-mono text-sm whitespace-nowrap tabular-nums ${
                        isZeroNet
                          ? "text-slate-500 font-medium"
                          : isCN
                          ? "text-rose-400 font-bold"
                          : "text-emerald-400 font-bold"
                      }`}
                    >
                      {formatRupiah(inv.total_pendapatan_tanpa_ppn)}
                    </td>

                    {/* Type Badge */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border tracking-wide ${
                          isCN
                            ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                            : "bg-blue-500/15 text-blue-300 border-blue-500/40"
                        }`}
                      >
                        {isCN ? "Credit Note" : "Standard"}
                      </span>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          isPendingN
                            ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                            : "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${isPendingN ? "bg-amber-400" : "bg-emerald-400"}`} />
                        <span>{inv.status || "N"}</span>
                      </span>
                    </td>

                    {/* Action */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2 min-w-[140px]">
                        {isPendingN ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePostSingle(inv.no_invoice);
                            }}
                            disabled={isPosting}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shadow-sm border border-emerald-400/40"
                            title="Post this invoice (status N -> Y)"
                          >
                            <Send className="h-3 w-3" />
                            <span>Post</span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/30 px-2 py-1 rounded inline-flex items-center gap-1 select-none">
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span>Posted</span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectInvoice(inv);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm border border-slate-700"
                        >
                          <Eye className="h-3.5 w-3.5 text-blue-400 group-hover:text-white" />
                          <span>Details</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="shrink-0 px-4 py-2 border-t border-slate-800 bg-slate-950 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <span>Showing</span>
          <strong className="text-white font-mono font-bold bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
            {pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0} - {Math.min(pagination.page * pagination.limit, pagination.total)}
          </strong>
          <span>of</span>
          <strong className="text-white font-mono font-bold">{pagination.total.toLocaleString("en-US")}</strong>
          <span>invoices</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onPageChange(pagination.page - 1)}
            disabled={pagination.page <= 1 || loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:text-white hover:bg-slate-800 text-xs font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Previous</span>
          </button>

          <span className="font-mono font-bold text-xs text-white px-2.5 py-1 rounded bg-slate-900 border border-slate-800">
            {pagination.page} / {pagination.totalPages || 1}
          </span>

          <button
            onClick={() => onPageChange(pagination.page + 1)}
            disabled={pagination.page >= pagination.totalPages || loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:text-white hover:bg-slate-800 text-xs font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
