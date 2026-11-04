"use client";

import React from "react";
import {
  Layers,
  RefreshCw,
  Download,
  Sliders,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";
import { CronStats } from "@/types/invoice";

interface HeaderProps {
  oracleStatus: { success: boolean; message: string; version?: string } | null;
  postgresStatus: { success: boolean; message: string; version?: string } | null;
  cronStats: CronStats | null;
  isSyncing: boolean;
  isExporting?: boolean;
  exportLabel?: string;
  exportCount?: number;
  onTriggerSync: () => void;
  onExportExcel?: () => void;
  onRefresh: () => void;
  onOpenCronModal: () => void;
}

export function Header({
  oracleStatus,
  postgresStatus,
  cronStats,
  isSyncing,
  isExporting = false,
  exportLabel = "All",
  exportCount,
  onTriggerSync,
  onExportExcel,
  onRefresh,
  onOpenCronModal,
}: HeaderProps) {
  return (
    <header className="border-b border-slate-800 bg-slate-950/95 backdrop-blur-md sticky top-0 z-40 transition-colors">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand Identity & System Status Pills */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-3 shrink-0">
            <div className="h-10 w-10 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shadow-sm">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-base tracking-tight text-white">
                  JAGO
                </h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 uppercase tracking-wider">
                  Cargo Hub
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium hidden sm:block">
                CGK Airport Cargo Terminal • Oracle & PostgreSQL Automated Sync
              </p>
            </div>
          </div>

          {/* Live System Status Badges on Wide Screens */}
          <div className="hidden xl:flex items-center gap-2 pl-4 border-l border-slate-800">
            {/* Oracle Status */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                oracleStatus?.success
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : oracleStatus === null
                  ? "bg-slate-900 text-slate-400 border-slate-800"
                  : "bg-rose-500/10 text-rose-300 border-rose-500/30"
              }`}
              title={oracleStatus?.message || "Checking Oracle connection..."}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  oracleStatus?.success
                    ? "bg-emerald-400"
                    : oracleStatus === null
                    ? "bg-slate-500 animate-pulse"
                    : "bg-rose-400"
                }`}
              />
              <span>Oracle DB</span>
            </div>

            {/* PostgreSQL Status */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                postgresStatus?.success
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : postgresStatus === null
                  ? "bg-slate-900 text-slate-400 border-slate-800"
                  : "bg-amber-500/10 text-amber-300 border-amber-500/30"
              }`}
              title={postgresStatus?.message || "Checking PostgreSQL connection..."}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  postgresStatus?.success
                    ? "bg-emerald-400"
                    : postgresStatus === null
                    ? "bg-slate-500 animate-pulse"
                    : "bg-amber-400"
                }`}
              />
              <span>PostgreSQL</span>
            </div>

            {/* Cron Schedule Badge */}
            {cronStats && (
              <button
                type="button"
                onClick={onOpenCronModal}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-purple-500/10 text-purple-300 border border-purple-500/30 hover:bg-purple-500/20 transition-colors cursor-pointer"
                title="Click to configure automated Cron schedule"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    cronStats.isActive ? "bg-purple-400 animate-pulse" : "bg-slate-500"
                  }`}
                />
                <span>Cron: {cronStats.schedule}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Export Excel Button */}
          {onExportExcel && (
            <button
              type="button"
              onClick={onExportExcel}
              disabled={isExporting || exportCount === 0}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-300 hover:text-emerald-200 text-xs sm:text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-sm"
              title={`Export ${exportLabel} invoices${
                exportCount !== undefined ? ` (${exportCount.toLocaleString("en-US")} rows)` : ""
              } to Microsoft Excel (.xlsx)`}
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              ) : (
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
              )}
              <span className="hidden md:inline">
                {isExporting ? "Exporting..." : `Export ${exportLabel}`}
              </span>
              {!isExporting && exportCount !== undefined && (
                <span className="hidden md:inline text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 tabular-nums">
                  {exportCount.toLocaleString("en-US")}
                </span>
              )}
            </button>
          )}

          {/* Cron Adjustment Button */}
          <button
            onClick={onOpenCronModal}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer"
          >
            <Sliders className="h-4 w-4 text-purple-400" />
            <span className="hidden sm:inline">Configure Cron</span>
          </button>

          {/* Refresh Data */}
          <button
            onClick={onRefresh}
            disabled={isSyncing}
            className="p-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white transition-all disabled:opacity-50 cursor-pointer"
            title="Refresh View"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                isSyncing ? "animate-spin text-blue-400" : ""
              }`}
            />
          </button>

          {/* Trigger Sync Modal */}
          <button
            onClick={onTriggerSync}
            disabled={isSyncing}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold shadow-md shadow-blue-600/30 transition-all disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{isSyncing ? "Syncing..." : "Sync Data"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
