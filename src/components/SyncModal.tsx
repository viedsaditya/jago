"use client";

import React, { useState } from "react";
import {
  X,
  Play,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Database,
  Calendar,
  Layers,
  FileText,
  FileMinus,
} from "lucide-react";
import { SyncResult } from "@/types/invoice";

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSyncComplete: () => void;
}

export function SyncModal({ isOpen, onClose, onSyncComplete }: SyncModalProps) {
  const [mode, setMode] = useState<"SIMPLE" | "SEPARATE">("SEPARATE");

  // Simple date range
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Separate date ranges
  const [standardStartDate, setStandardStartDate] = useState("");
  const [standardEndDate, setStandardEndDate] = useState("");
  const [creditNoteStartDate, setCreditNoteStartDate] = useState("");
  const [creditNoteEndDate, setCreditNoteEndDate] = useState("");

  const [limit, setLimit] = useState("500");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleStartSync = async () => {
    setLoading(true);
    setErrorMsg(null);
    setResult(null);

    const payload: Record<string, string | number | undefined> = {
      limit: limit ? parseInt(limit, 10) : undefined,
    };

    if (mode === "SIMPLE") {
      payload.startDate = startDate || undefined;
      payload.endDate = endDate || undefined;
    } else {
      payload.standardStartDate = standardStartDate || undefined;
      payload.standardEndDate = standardEndDate || undefined;
      payload.creditNoteStartDate = creditNoteStartDate || undefined;
      payload.creditNoteEndDate = creditNoteEndDate || undefined;
    }

    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.errors?.[0] || "Sync failed");
      }

      setResult(data);
      onSyncComplete();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Tarik Data dari Oracle</h3>
              <p className="text-xs text-slate-400">
                Ekstrak Invoice Standar & Credit Note (CN) ke PostgreSQL
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-all cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar text-xs">
          {/* Mode Switcher */}
          <div className="flex items-center gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setMode("SEPARATE")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === "SEPARATE"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Filter Tanggal Terpisah (Standar & CN)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("SIMPLE")}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === "SIMPLE"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Rentang Bersama (Satu Periode)</span>
            </button>
          </div>

          {/* Separate Date Settings */}
          {mode === "SEPARATE" ? (
            <div className="space-y-3">
              {/* Standard */}
              <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-950/20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-cyan-300 font-bold text-xs sm:text-sm">
                    <FileText className="h-4 w-4" />
                    <span>Filter Tanggal Invoice Standar</span>
                  </div>
                  <span className="text-xs text-slate-300 font-medium">
                    Kosongkan = Hari Ini (TRUNC SYSDATE)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-200 mb-1 font-medium">Dari Tanggal:</label>
                    <input
                      type="date"
                      value={standardStartDate}
                      onChange={(e) => setStandardStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-cyan-500 font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-200 mb-1 font-medium">Sampai Tanggal:</label>
                    <input
                      type="date"
                      value={standardEndDate}
                      onChange={(e) => setStandardEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-cyan-500 font-medium"
                    />
                  </div>
                </div>
              </div>

              {/* Credit Note */}
              <div className="p-4 rounded-xl border border-purple-500/30 bg-purple-950/20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-purple-300 font-bold text-xs sm:text-sm">
                    <FileMinus className="h-4 w-4" />
                    <span>Filter Tanggal Credit Note (CN)</span>
                  </div>
                  <span className="text-xs text-slate-300 font-medium">
                    Kosongkan = Bulan Berjalan (TRUNC MM)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-200 mb-1 font-medium">Dari Tanggal:</label>
                    <input
                      type="date"
                      value={creditNoteStartDate}
                      onChange={(e) => setCreditNoteStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-purple-500 font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-200 mb-1 font-medium">Sampai Tanggal:</label>
                    <input
                      type="date"
                      value={creditNoteEndDate}
                      onChange={(e) => setCreditNoteEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-purple-500 font-medium"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Simple Date Range */
            <div className="p-4 rounded-xl border border-slate-800 bg-slate-950 space-y-2">
              <label className="block text-slate-200 font-bold text-xs sm:text-sm">
                Rentang Tanggal Bersama (Berlaku untuk Standar & CN):
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1 font-medium">Dari Tanggal:</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1 font-medium">Sampai Tanggal:</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 font-medium"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Limit Option */}
          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              Batas Penarikan (Limit Rows)
            </label>
            <select
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 font-medium"
            >
              <option value="100">100 Invoice Terakhir</option>
              <option value="500">500 Invoice Terakhir - Default</option>
              <option value="1000">1.000 Invoice Terakhir</option>
              <option value="5000">5.000 Invoice Terakhir</option>
              <option value="">Semua Data (Tanpa Limit)</option>
            </select>
          </div>

          {/* Result Card */}
          {result && (
            <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>Sinkronisasi Berhasil Selesai ({result.durationMs} ms)</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                <div className="bg-slate-900/60 p-2 rounded border border-emerald-500/20">
                  <span className="text-slate-400 block">Total Ditarik dari Oracle:</span>
                  <span className="font-bold text-white text-sm">
                    {result.totalFetched} ({result.standardCount} Std / {result.creditNoteCount} CN)
                  </span>
                </div>
                <div className="bg-slate-900/60 p-2 rounded border border-emerald-500/20">
                  <span className="text-slate-400 block">Hasil di PostgreSQL:</span>
                  <span className="font-bold text-emerald-300 text-sm">
                    +{result.insertedCount} Baru (Status N)
                  </span>
                  <span className="text-slate-400 text-[10px] block">
                    {result.skippedCount} dilewati (sudah ada)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Error display */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block">Gagal Melakukan Sinkronisasi:</span>
                <span className="text-[11px] text-rose-300 mt-0.5">{errorMsg}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium transition-all cursor-pointer"
          >
            Tutup
          </button>
          <button
            onClick={handleStartSync}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-lg shadow-blue-500/30 transition-all disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>Memproses Data Oracle...</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Mulai Tarik Data</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
