"use client";

import React from "react";
import {
  Layers,
  RefreshCw,
  Download,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Clock,
} from "lucide-react";
import { CronStats } from "@/types/invoice";

interface HeaderProps {
  oracleStatus: { success: boolean; message: string; version?: string } | null;
  postgresStatus: { success: boolean; message: string; version?: string } | null;
  cronStats: CronStats | null;
  isSyncing: boolean;
  onTriggerSync: () => void;
  onRefresh: () => void;
  onOpenCronModal: () => void;
}

export function Header({
  oracleStatus,
  postgresStatus,
  cronStats,
  isSyncing,
  onTriggerSync,
  onRefresh,
  onOpenCronModal,
}: HeaderProps) {
  return (
    <header className="border-b border-slate-800 bg-slate-950/95 backdrop-blur-md sticky top-0 z-40 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shadow-sm">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-base tracking-tight text-white">
                JAGO
              </h1>
              {/* <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 border border-slate-700">
                v2.0
              </span> */}
            </div>
            {/* <p className="text-xs text-slate-300 font-medium">
              CGK Airport Cargo Terminal • Oracle & PostgreSQL Sync Hub
            </p> */}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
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
