"use client";

import React, { useState } from "react";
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
}

function formatRupiah(val: number | null | undefined): string {
  if (val === null || val === undefined) return "Rp 0";
  const num = Number(val);
  const isNeg = num < 0;
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(abs);
  return isNeg ? `-${formatted}` : formatted;
}

function formatDate(val: string | Date | null | undefined): string {
  if (!val) return "-";
  try {
    const d = new Date(val);
    return d.toLocaleDateString("id-ID", {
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
  onPageChange,
  onFilterChange,
  onSelectInvoice,
}: InvoiceTableProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [invoiceType, setInvoiceType] = useState("ALL");
  const [selectedDate, setSelectedDate] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Tab switching helper
  const handleTabChange = (type: "ALL" | "STANDARD" | "CREDIT_NOTE" | "PENDING_N") => {
    let nextType = "ALL";
    let nextStatus = "ALL";

    if (type === "STANDARD") {
      nextType = "STANDARD";
    } else if (type === "CREDIT_NOTE") {
      nextType = "CREDIT_NOTE";
    } else if (type === "PENDING_N") {
      nextStatus = "N";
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
    onFilterChange({
      search,
      status,
      invoiceType,
      date: selectedDate || undefined,
      startDate: selectedDate || undefined,
      endDate: selectedDate || undefined,
    });
  };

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
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden shadow-sm">
      {/* Top Filter Tabs */}
      <div className="px-4 sm:px-6 pt-3 pb-0 border-b border-slate-800 bg-slate-950 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {[
            { id: "ALL", label: "Semua Invoice", icon: Layers, active: invoiceType === "ALL" && status === "ALL" },
            { id: "STANDARD", label: "Standar", icon: FileCheck, active: invoiceType === "STANDARD" },
            { id: "CREDIT_NOTE", label: "Credit Note", icon: FileMinus, active: invoiceType === "CREDIT_NOTE" },
            { id: "PENDING_N", label: "Status Pending (N)", icon: Clock, active: status === "N" },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id as any)}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm transition-all border-b-2 cursor-pointer ${
                  tab.active
                    ? "border-blue-500 text-white font-bold"
                    : "border-transparent text-slate-300 hover:text-white font-medium"
                }`}
              >
                <Icon className={`h-4 w-4 ${tab.active ? "text-blue-400" : "text-slate-400"}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {hasActiveFilters && (
          <button
            onClick={handleResetFilters}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-rose-400 transition-colors py-1 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Filter</span>
          </button>
        )}
      </div>

      {/* Focused Toolbar: Search & Date Per Date Filter */}
      <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari No Invoice, SMU, Flight, HAWB..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-20 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-medium"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
          >
            Cari
          </button>
        </form>

        {/* Date Filter (Per Date) */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateSelect(e.target.value)}
              className="bg-transparent text-xs sm:text-sm text-slate-100 font-medium focus:outline-none cursor-pointer"
              title="Pilih tanggal per tanggal"
            />
          </div>

          <button
            type="button"
            onClick={() => handleDateSelect(getTodayDate())}
            className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
              selectedDate === getTodayDate()
                ? "bg-blue-600/30 text-blue-200 border-blue-500/50"
                : "bg-slate-950 border-slate-700 text-slate-200 hover:text-white hover:bg-slate-800"
            }`}
          >
            Hari Ini
          </button>

          {selectedDate && (
            <button
              type="button"
              onClick={() => handleDateSelect("")}
              className="px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-rose-400 border border-slate-700 bg-slate-950 transition-colors cursor-pointer"
              title="Tampilkan semua tanggal"
            >
              Semua
            </button>
          )}

          <span className="text-xs sm:text-sm text-slate-300 font-medium ml-2 hidden lg:inline">
            Total: <strong className="text-white font-mono font-bold">{pagination.total.toLocaleString("id-ID")}</strong>
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-200">
          <thead className="bg-slate-950 uppercase text-xs tracking-wider font-extrabold text-slate-100 border-b border-slate-800 select-none">
            <tr>
              <th className="py-3.5 px-4 font-bold text-slate-100">No. Invoice</th>
              <th className="py-3.5 px-3 font-bold text-slate-100">Tanggal</th>
              <th className="py-3.5 px-3 font-bold text-slate-100">SMU / AWB</th>
              <th className="py-3.5 px-3 font-bold text-slate-100">Maskapai / Flight</th>
              <th className="py-3.5 px-3 font-bold text-slate-100 text-center">Rute</th>
              <th className="py-3.5 px-3 font-bold text-slate-100 text-right">Koli / Berat</th>
              <th className="py-3.5 px-3 font-bold text-slate-100 text-right">Total Net (Tanpa PPN)</th>
              <th className="py-3.5 px-3 font-bold text-slate-100 text-center">Tipe</th>
              <th className="py-3.5 px-3 font-bold text-slate-100 text-center">Status</th>
              <th className="py-3.5 px-4 font-bold text-slate-100 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-16 text-center text-slate-200">
                  <div className="flex flex-col items-center justify-center gap-2.5">
                    <div className="h-7 w-7 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-sm font-semibold text-slate-200">Memuat data invoice...</span>
                  </div>
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-16 text-center text-slate-200">
                  <div className="max-w-xs mx-auto flex flex-col items-center gap-2">
                    <AlertCircle className="h-8 w-8 text-slate-400" />
                    <span className="font-bold text-white text-base">Tidak ada data invoice ditemukan</span>
                    <span className="text-xs sm:text-sm text-slate-300">
                      {selectedDate
                        ? `Tidak ada transaksi invoice pada tanggal ${selectedDate}.`
                        : "Coba sesuaikan kata kunci pencarian atau tarik data baru dari Oracle."}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              invoices.map((inv) => {
                const isCN = inv.invoice_type === "CREDIT_NOTE";
                const isPendingN = inv.status === "N";

                return (
                  <tr
                    key={inv.no_invoice}
                    className="hover:bg-slate-800/80 transition-colors group cursor-pointer"
                    onClick={() => onSelectInvoice(inv)}
                  >
                    {/* No Invoice */}
                    <td className="py-3.5 px-4 font-mono font-bold text-sm">
                      <div className="flex items-center gap-2">
                        <span className={isCN ? "text-rose-300 font-extrabold" : "text-white"}>
                          {inv.no_invoice}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyNoInvoice(inv.no_invoice);
                          }}
                          className="text-slate-400 hover:text-white p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Salin No Invoice"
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
                    <td className="py-3.5 px-3 text-slate-100 text-xs sm:text-sm font-medium whitespace-nowrap">
                      {formatDate(inv.tanggal)}
                    </td>

                    {/* SMU */}
                    <td className="py-3.5 px-3 font-mono text-xs sm:text-sm font-semibold text-slate-100">
                      {inv.smu || "-"}
                    </td>

                    {/* Airline & Flight */}
                    <td className="py-3.5 px-3 text-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-white">{inv.kdairline || "-"}</span>
                        {inv.flight_number && (
                          <span className="text-slate-200 bg-slate-800 px-1.5 py-0.5 rounded font-mono font-medium text-xs">
                            {inv.flight_number}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Rute (Ori - Des) */}
                    <td className="py-3.5 px-3 text-center text-xs">
                      <span className="font-mono text-slate-100 font-semibold bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                        {inv.asal || "?"} → {inv.tujuan || "?"}
                      </span>
                    </td>

                    {/* Koli / Berat */}
                    <td className="py-3.5 px-3 text-right font-mono text-xs sm:text-sm font-semibold text-slate-100 whitespace-nowrap">
                      <span>{inv.koli} koli</span>
                      <span className="text-slate-500 mx-1.5">•</span>
                      <span>{inv.berat} kg</span>
                    </td>

                    {/* Net Revenue */}
                    <td
                      className={`py-3.5 px-3 text-right font-mono font-extrabold text-sm sm:text-base whitespace-nowrap ${
                        isCN ? "text-rose-400" : "text-emerald-300"
                      }`}
                    >
                      {formatRupiah(inv.total_pendapatan_tanpa_ppn)}
                    </td>

                    {/* Type Badge */}
                    <td className="py-3.5 px-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold border ${
                          isCN
                            ? "bg-rose-950/80 text-rose-200 border-rose-500/40"
                            : "bg-blue-950/80 text-blue-200 border-blue-500/40"
                        }`}
                      >
                        {isCN ? "Credit Note" : "Standar"}
                      </span>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-extrabold border ${
                          isPendingN
                            ? "bg-amber-950/80 text-amber-200 border-amber-500/40"
                            : "bg-emerald-950/80 text-emerald-200 border-emerald-500/40"
                        }`}
                      >
                        {inv.status || "N"}
                      </span>
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectInvoice(inv);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm border border-slate-700"
                      >
                        <Eye className="h-3.5 w-3.5 text-blue-400 group-hover:text-white" />
                        <span>Detail</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-4 border-t border-slate-800 bg-slate-950 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-200 font-medium">
        <div>
          Menampilkan baris{" "}
          <strong className="text-white font-mono font-bold">
            {pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0}
          </strong>{" "}
          s/d{" "}
          <strong className="text-white font-mono font-bold">
            {Math.min(pagination.page * pagination.limit, pagination.total)}
          </strong>{" "}
          dari <strong className="text-white font-mono font-bold">{pagination.total.toLocaleString("id-ID")}</strong> invoice
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onPageChange(pagination.page - 1)}
            disabled={pagination.page <= 1 || loading}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 hover:text-white hover:bg-slate-800 text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Sebelumnya</span>
          </button>

          <span className="px-3 text-white font-mono font-extrabold text-sm">
            {pagination.page} / {pagination.totalPages || 1}
          </span>

          <button
            onClick={() => onPageChange(pagination.page + 1)}
            disabled={pagination.page >= pagination.totalPages || loading}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 hover:text-white hover:bg-slate-800 text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Selanjutnya</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
