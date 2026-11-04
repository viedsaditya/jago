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
      title: s.isFiltered ? "Filtered Total" : "Total Invoices",
      value: formatNumber(s.totalInvoices),
      subtext: `${formatNumber(s.totalPieces)} pcs • ${formatNumber(Math.round(s.totalWeight))} kg`,
      badge: s.isFiltered ? "Filtered" : "Database",
      badgeColor: s.isFiltered
        ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
        : "bg-slate-800 text-slate-300 border-slate-700",
      valueColor: "text-white",
      icon: Layers,
      iconColor: "text-blue-400",
    },
    {
      title: "Standard Invoices",
      value: formatNumber(s.standardCount),
      subtext: "Standard Transactions (+)",
      badge: "Standard",
      badgeColor: "bg-blue-500/15 text-blue-300 border-blue-500/40",
      valueColor: "text-blue-100",
      icon: CheckCircle2,
      iconColor: "text-blue-400",
    },
    {
      title: "Credit Note (CN)",
      value: formatNumber(s.creditNoteCount),
      subtext: "Deduction Transactions (-)",
      badge: "Credit Note",
      badgeColor: "bg-rose-500/15 text-rose-300 border-rose-500/40",
      valueColor: "text-rose-200",
      icon: AlertOctagon,
      iconColor: "text-rose-400",
    },
    {
      title: "Pending Status (N)",
      value: formatNumber(s.pendingNCount),
      subtext: `${formatNumber(s.processedYCount)} posted (Status Y)`,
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
      title: s.isFiltered ? "Net Revenue (Filtered)" : "Net Revenue",
      parts: netParts,
      subtext: s.isFiltered
        ? "Filtered revenue excl. VAT (CN deducted)"
        : "Total revenue excl. VAT (CN deducted)",
      badge: s.isFiltered ? "Filtered Net" : "Net Excl. PPN",
      badgeColor: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
      valueColor: "text-emerald-300",
      icon: ArrowUpRight,
      glow: "from-emerald-950/30 to-slate-900/90",
    },
    {
      title: s.isFiltered ? "Gross Revenue (Filtered)" : "Gross Revenue",
      parts: grossParts,
      subtext: s.isFiltered
        ? "Filtered transactions incl. VAT"
        : "Total transactions incl. VAT",
      badge: s.isFiltered ? "Filtered Gross" : "Gross Incl. PPN",
      badgeColor: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
      valueColor: "text-cyan-200",
      icon: TrendingUp,
      glow: "from-cyan-950/30 to-slate-900/90",
    },
  ];

  return (
    <div className="space-y-3">
      {/* Filtered Context Banner if active */}
      {s.isFiltered && (
        <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <Filter className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              <strong className="text-amber-300 font-semibold">Filtered Summary:</strong> The metrics below are automatically calculated based on active search criteria and filters.
            </span>
          </div>
          <span className="font-bold text-amber-200 bg-amber-950/80 px-2.5 py-0.5 rounded-full text-xs border border-amber-500/40">
            {formatNumber(s.totalInvoices)} matching invoices
          </span>
        </div>
      )}

      {/* Full-Screen Unified KPI Grid: 4 Operational Cards + 2 Financial Revenue Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* 4 Operational Count Cards */}
        <div className="xl:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {countCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <div
                key={idx}
                className="p-3.5 sm:p-4 rounded-xl border border-slate-800 bg-slate-900/90 hover:border-slate-700 transition-all flex flex-col justify-between shadow-sm"
              >
                <div className="flex items-center justify-between gap-1.5 mb-2">
                  <span className="text-xs font-semibold text-slate-300 truncate">
                    {card.title}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${card.badgeColor}`}
                  >
                    {card.badge}
                  </span>
                </div>

                <div>
                  <div className={`text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums ${card.valueColor}`}>
                    {loading ? (
                      <div className="h-7 w-20 bg-slate-800 rounded animate-pulse" />
                    ) : (
                      card.value
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1.5 font-medium">
                    <Icon className={`h-3.5 w-3.5 ${card.iconColor} shrink-0`} />
                    <span className="truncate">{card.subtext}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 2 Financial Revenue Cards */}
        <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {revenueCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <div
                key={idx}
                className={`p-3.5 sm:p-4 rounded-xl border border-slate-800 bg-gradient-to-br ${card.glow} hover:border-slate-700 transition-all flex flex-col justify-between shadow-sm`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="p-1.5 rounded-lg bg-slate-800/90 border border-slate-700/80 text-slate-200 shrink-0">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-xs sm:text-sm font-bold text-slate-200 truncate">
                      {card.title}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${card.badgeColor}`}
                  >
                    {card.badge}
                  </span>
                </div>

                <div>
                  <div className={`text-xl sm:text-2xl 2xl:text-3xl font-extrabold tracking-tight tabular-nums flex items-baseline ${card.valueColor}`}>
                    {loading ? (
                      <div className="h-8 w-40 bg-slate-800 rounded animate-pulse" />
                    ) : (
                      <>
                        <span className="text-sm sm:text-base font-bold opacity-75 mr-1">
                          {card.parts.prefix}
                        </span>
                        <span className="truncate">{card.parts.amount}</span>
                      </>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5 font-medium truncate">
                    {card.subtext}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
