"use client";

import React from "react";
import { FileText, CheckCircle2, AlertOctagon, TrendingUp, Layers, ArrowUpRight } from "lucide-react";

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
}

interface MetricCardsProps {
  stats: StatsData | null;
  loading: boolean;
}

function formatRupiah(value: number): string {
  const isNegative = value < 0;
  const absVal = Math.abs(value);
  const formatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(absVal);

  return isNegative ? `-${formatted}` : formatted;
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
  };

  const countCards = [
    {
      title: "Total Invoice",
      value: formatNumber(s.totalInvoices),
      subtext: `${formatNumber(s.totalPieces)} koli • ${formatNumber(Math.round(s.totalWeight))} kg`,
      badge: "Database",
      badgeColor: "bg-slate-800 text-slate-100 border-slate-700",
      valueColor: "text-white",
      icon: Layers,
    },
    {
      title: "Invoice Standar",
      value: formatNumber(s.standardCount),
      subtext: "Transaksi Standar (Positif)",
      badge: "Standar",
      badgeColor: "bg-blue-950/80 text-blue-200 border-blue-500/40",
      valueColor: "text-blue-200",
      icon: CheckCircle2,
    },
    {
      title: "Credit Note (CN)",
      value: formatNumber(s.creditNoteCount),
      subtext: "Transaksi Pengurang (-)",
      badge: "Credit Note",
      badgeColor: "bg-rose-950/80 text-rose-200 border-rose-500/40",
      valueColor: "text-rose-300",
      icon: AlertOctagon,
    },
    {
      title: "Status Pending (N)",
      value: formatNumber(s.pendingNCount),
      subtext: "Invoice baru tersimpan",
      badge: "Status N",
      badgeColor: "bg-amber-950/80 text-amber-200 border-amber-500/40",
      valueColor: "text-amber-200",
      icon: FileText,
    },
  ];

  const revenueCards = [
    {
      title: "Pendapatan Bersih (Net)",
      value: formatRupiah(s.totalRevenueNet),
      subtext: "Total pendapatan tanpa PPN (Credit Note mengurangi)",
      badge: "Net",
      badgeColor: "bg-emerald-950/80 text-emerald-200 border-emerald-500/40",
      valueColor: "text-emerald-300",
      icon: ArrowUpRight,
    },
    {
      title: "Total Pendapatan Bruto (Gross)",
      value: formatRupiah(s.totalRevenueGross),
      subtext: "Total seluruh transaksi termasuk PPN",
      badge: "Gross",
      badgeColor: "bg-cyan-950/80 text-cyan-200 border-cyan-500/40",
      valueColor: "text-cyan-200",
      icon: TrendingUp,
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* 4 Operational Count Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {countCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className="p-4 rounded-xl border border-slate-800 bg-slate-900/80 hover:bg-slate-900 hover:border-slate-700 transition-all flex flex-col justify-between shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs sm:text-sm font-semibold text-slate-200">
                  {card.title}
                </span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded border shrink-0 ${card.badgeColor}`}
                >
                  {card.badge}
                </span>
              </div>

              <div>
                <div className={`text-2xl sm:text-3xl font-extrabold tracking-tight font-mono ${card.valueColor}`}>
                  {loading ? (
                    <div className="h-8 w-24 bg-slate-800 rounded animate-pulse" />
                  ) : (
                    card.value
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-300 mt-1.5 font-medium">
                  <Icon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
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
              className="p-4 sm:p-5 rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900/90 to-slate-950/90 hover:border-slate-700 transition-all flex flex-col justify-between shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-bold text-slate-100">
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
                <div className={`text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight font-mono ${card.valueColor}`}>
                  {loading ? (
                    <div className="h-9 w-48 bg-slate-800 rounded animate-pulse" />
                  ) : (
                    card.value
                  )}
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 font-medium">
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
