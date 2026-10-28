"use client";

import React from "react";
import { FileText, CheckCircle2, AlertOctagon, TrendingUp, Layers, ArrowUpRight, Filter } from "lucide-react";

interface StatsData {
  totalInvoices: number;
  pendingNCount: number;
  processedYCount: number;
  standardCount: number;
  creditNoteCount: number;
  totalRevenueNet: number;
  totalRevenueGross: number;
  totalCargoChg: number;
  totalWeight: number;
  totalPieces: number;
  latestInvoiceDate?: string | null;
  isFiltered?: boolean;
}

interface MetricCardsProps {
  stats: StatsData | null;
  loading: boolean;
}

function formatRupiahComponents(value: number): { prefix: string; amount: string; isNegative: boolean } {
  const isNegative = value < 0;
  const absVal = Math.abs(value);
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(absVal);

  return {
    prefix: isNegative ? "-Rp " : "Rp ",
    amount: formatted,
    isNegative,
  };
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function MetricCards({ stats, loading }: MetricCardsProps) {
  const s = stats || {
    totalInvoices: 0,
    pendingNCount: 0,
    processedYCount: 0,
    standardCount: 0,
    creditNoteCount: 0,
    totalRevenueNet: 0,
    totalRevenueGross: 0,
    totalCargoChg: 0,
    totalWeight: 0,
    totalPieces: 0,
    isFiltered: false,
  };

  const countCards = [
    {
      title: s.isFiltered ? "Total Terfilter" : "Total Invoice",
      value: formatNumber(s.totalInvoices),
      subtext: `${formatNumber(s.totalPieces)} koli • ${formatNumber(Math.round(s.totalWeight))} kg`,
      badge: s.isFiltered ? "Terfilter" : "Database",
      badgeColor: s.isFiltered
        ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
        : "bg-slate-800 text-slate-300 border-slate-700",
      valueColor: "text-white",
      icon: Layers,
      iconColor: "text-blue-400",
    },
    {
      title: "Invoice Standar",
      value: formatNumber(s.standardCount),
      subtext: "Transaksi Standar (Positif)",
      badge: "Standar",
      badgeColor: "bg-blue-500/15 text-blue-300 border-blue-500/40",
      valueColor: "text-blue-100",
      icon: CheckCircle2,
      iconColor: "text-blue-400",
    },
    {
      title: "Credit Note (CN)",
      value: formatNumber(s.creditNoteCount),
      subtext: "Transaksi Pengurang (-)",
      badge: "Credit Note",
      badgeColor: "bg-rose-500/15 text-rose-300 border-rose-500/40",
      valueColor: "text-rose-200",
      icon: AlertOctagon,
      iconColor: "text-rose-400",
    },
    {
      title: "Status Pending (N)",
      value: formatNumber(s.pendingNCount),
      subtext: `${formatNumber(s.processedYCount)} terposting (Status Y)`,
      badge: "Status N",
      badgeColor: "bg-amber-500/15 text-amber-300 border-amber-500/40",
      valueColor: "text-amber-100",
      icon: FileText,
      iconColor: "text-amber-400",
    },
  ];

  const netParts = formatRupiahComponents(s.totalRevenueNet);
  const grossParts = formatRupiahComponents(s.totalRevenueGross);

  const revenueCards = [
    {
      title: s.isFiltered ? "Pendapatan Bersih (Terfilter)" : "Pendapatan Bersih (Net)",
      parts: netParts,
      subtext: s.isFiltered
        ? "Total pendapatan terfilter tanpa PPN (Credit Note mengurangi)"
        : "Total pendapatan tanpa PPN (Credit Note mengurangi)",
      badge: s.isFiltered ? "Net Terfilter" : "Net",
      badgeColor: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
      valueColor: "text-emerald-300",
      icon: ArrowUpRight,
      glow: "from-emerald-950/30 to-slate-900/90",
    },
    {
      title: s.isFiltered ? "Total Pendapatan Bruto (Terfilter)" : "Total Pendapatan Bruto (Gross)",
      parts: grossParts,
      subtext: s.isFiltered
        ? "Total seluruh transaksi terfilter termasuk PPN"
        : "Total seluruh transaksi termasuk PPN",
      badge: s.isFiltered ? "Gross Terfilter" : "Gross",
      badgeColor: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
      valueColor: "text-cyan-200",
      icon: TrendingUp,
      glow: "from-cyan-950/30 to-slate-900/90",
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* Filtered Context Banner if active */}
      {s.isFiltered && (
        <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <Filter className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              <strong className="text-amber-300 font-semibold">Ringkasan Terfilter:</strong> Metrik di bawah ini otomatis dihitung sesuai kriteria pencarian dan filter aktif.
            </span>
          </div>
          <span className="font-bold text-amber-200 bg-amber-950/80 px-2.5 py-0.5 rounded-full text-xs border border-amber-500/40">
            {formatNumber(s.totalInvoices)} invoice cocok
          </span>
        </div>
      )}

      {/* 4 Operational Count Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {countCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className="p-4 rounded-xl border border-slate-800 bg-slate-900/90 hover:border-slate-700 transition-all flex flex-col justify-between shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs sm:text-sm font-semibold text-slate-300">
                  {card.title}
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded border shrink-0 ${card.badgeColor}`}
                >
                  {card.badge}
                </span>
              </div>

              <div>
                <div className={`text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${card.valueColor}`}>
                  {loading ? (
                    <div className="h-8 w-24 bg-slate-800 rounded animate-pulse" />
                  ) : (
                    card.value
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-2 font-medium">
                  <Icon className={`h-3.5 w-3.5 ${card.iconColor} shrink-0`} />
                  <span className="truncate">{card.subtext}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2 Financial Revenue Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {revenueCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className={`p-4 sm:p-5 rounded-xl border border-slate-800 bg-gradient-to-br ${card.glow} hover:border-slate-700 transition-all flex flex-col justify-between shadow-sm`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-slate-800/90 border border-slate-700/80 text-slate-200">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-bold text-slate-200">
                    {card.title}
                  </span>
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded border shrink-0 ${card.badgeColor}`}
                >
                  {card.badge}
                </span>
              </div>

              <div>
                <div className={`text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight tabular-nums flex items-baseline ${card.valueColor}`}>
                  {loading ? (
                    <div className="h-9 w-48 bg-slate-800 rounded animate-pulse" />
                  ) : (
                    <>
                      <span className="text-lg sm:text-xl font-bold opacity-75 mr-1.5">
                        {card.parts.prefix}
                      </span>
                      <span>{card.parts.amount}</span>
                    </>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 font-medium">
                  {card.subtext}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
