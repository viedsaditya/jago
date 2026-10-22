"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Clock,
  Calendar,
  Save,
  Play,
  Check,
  AlertCircle,
  RefreshCw,
  Power,
  Sliders,
  FileText,
  FileMinus,
} from "lucide-react";
import { CronStats, CronDateConfig, DatePresetMode } from "@/types/invoice";

interface CronInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  cronStats: CronStats | null;
  onConfigUpdated?: () => void;
}

export function CronInfoModal({
  isOpen,
  onClose,
  cronStats,
  onConfigUpdated,
}: CronInfoModalProps) {
  const [schedule, setSchedule] = useState("*/5 * * * *");
  const [limit, setLimit] = useState("500");

  // Standard invoice date options
  const [standardMode, setStandardMode] = useState<DatePresetMode>("TODAY");
  const [standardStartDate, setStandardStartDate] = useState("");
  const [standardEndDate, setStandardEndDate] = useState("");

  // Credit Note invoice date options
  const [creditNoteMode, setCreditNoteMode] = useState<DatePresetMode>("CURRENT_MONTH");
  const [creditNoteStartDate, setCreditNoteStartDate] = useState("");
  const [creditNoteEndDate, setCreditNoteEndDate] = useState("");

  const [saving, setSaving] = useState(false);
  const [runningNow, setRunningNow] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Load initial config from cronStats
  useEffect(() => {
    if (cronStats?.config) {
      const cfg = cronStats.config;
      setSchedule(cfg.schedule || "*/5 * * * *");
      setLimit(String(cfg.limit || 500));
      setStandardMode(cfg.standardMode || "TODAY");
      setStandardStartDate(cfg.standardStartDate || "");
      setStandardEndDate(cfg.standardEndDate || "");
      setCreditNoteMode(cfg.creditNoteMode || "CURRENT_MONTH");
      setCreditNoteStartDate(cfg.creditNoteStartDate || "");
      setCreditNoteEndDate(cfg.creditNoteEndDate || "");
    }
  }, [cronStats]);

  if (!isOpen) return null;

  const handleSaveConfig = async (andRunNow = false) => {
    if (andRunNow) {
      setRunningNow(true);
    } else {
      setSaving(true);
    }
    setFeedback(null);

    const payloadConfig: Partial<CronDateConfig> = {
      schedule,
      limit: parseInt(limit, 10) || 500,
      standardMode,
      standardStartDate: standardMode === "CUSTOM" ? standardStartDate || undefined : undefined,
      standardEndDate: standardMode === "CUSTOM" ? standardEndDate || undefined : undefined,
      creditNoteMode,
      creditNoteStartDate: creditNoteMode === "CUSTOM" ? creditNoteStartDate || undefined : undefined,
      creditNoteEndDate: creditNoteMode === "CUSTOM" ? creditNoteEndDate || undefined : undefined,
    };

    try {
      const res = await fetch("/api/cron", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: payloadConfig,
          runNow: andRunNow,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan konfigurasi cron");
      }

      setFeedback({
        type: "success",
        message: andRunNow
          ? `Sukses! Data ditarik: ${data.syncResult?.insertedCount ?? 0} baru, ${data.syncResult?.skippedCount ?? 0} sudah ada.`
          : "Pengaturan tanggal dan jadwal cron berhasil disimpan!",
      });

      if (onConfigUpdated) onConfigUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedback({ type: "error", message: msg });
    } finally {
      setSaving(false);
      setRunningNow(false);
    }
  };

  const handleToggleActive = async () => {
    setTogglingActive(true);
    setFeedback(null);
    try {
      const nextActive = !cronStats?.isActive;
      const res = await fetch("/api/cron", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal mengubah status cron");
      }
      setFeedback({
        type: "success",
        message: nextActive ? "Cronjob berhasil diaktifkan!" : "Cronjob berhasil dijeda.",
      });
      if (onConfigUpdated) onConfigUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedback({ type: "error", message: msg });
    } finally {
      setTogglingActive(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Konfigurasi Jadwal & Tanggal Cron</h3>
              <p className="text-xs text-slate-400">
                Sesuaikan rentang tanggal penarikan Invoice Standar & Credit Note secara mandiri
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
        <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar text-xs sm:text-sm text-slate-200">
          {/* Status & Control Banner */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-xs sm:text-sm">Status Eksekusi Latar Belakang:</span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                    cronStats?.isActive
                      ? "bg-emerald-950/80 text-emerald-300 border border-emerald-500/40"
                      : "bg-amber-950/80 text-amber-300 border border-amber-500/40"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      cronStats?.isActive ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                    }`}
                  />
                  {cronStats?.isActive ? "Aktif Berjalan" : "Dijeda (Paused)"}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1.5 font-medium">
                Jadwal aktif: <code className="text-purple-300 font-mono font-bold">{cronStats?.schedule || schedule}</code>
                {cronStats?.lastRunAt && (
                  <span> • Terakhir jalan: {new Date(cronStats.lastRunAt).toLocaleTimeString("id-ID")}</span>
                )}
                <span> • Total run: {cronStats?.runCount || 0}x</span>
              </p>
            </div>

            <button
              onClick={handleToggleActive}
              disabled={togglingActive}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all shrink-0 ${
                cronStats?.isActive
                  ? "bg-rose-950/80 text-rose-200 border border-rose-500/40 hover:bg-rose-900/60"
                  : "bg-emerald-950/80 text-emerald-200 border border-emerald-500/40 hover:bg-emerald-900/60"
              }`}
            >
              <Power className="h-4 w-4" />
              <span>{cronStats?.isActive ? "Jeda Cronjob" : "Aktifkan Cronjob"}</span>
            </button>
          </div>

          {/* Section 1: Pengaturan Tanggal Invoice Standar */}
          <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-950/20 space-y-3">
            <div className="flex items-center justify-between border-b border-blue-500/20 pb-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-cyan-400" />
                <span className="font-bold text-white text-xs sm:text-sm">1. Filter Tanggal: Invoice Standar</span>
              </div>
              <span className="text-xs text-cyan-300 font-mono font-semibold px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/30">
                FLG_CRE_NOTE=&apos;N&apos; AND STATUS=&apos;Y&apos;
              </span>
            </div>

            {/* Presets */}
            <div>
              <label className="block text-xs text-slate-300 mb-1.5 font-medium">
                Pilih Periode Penarikan:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "TODAY", label: "Hari Ini (Default)", desc: "TRUNC(SYSDATE)" },
                  { id: "YESTERDAY", label: "Kemarin", desc: "H-1 Hari Ini" },
                  { id: "LAST_7_DAYS", label: "7 Hari Terakhir", desc: "Rolling 7 Hari" },
                  { id: "CUSTOM", label: "Kustom Tanggal", desc: "Input Mandiri" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStandardMode(item.id as DatePresetMode)}
                    className={`p-2.5 rounded-lg text-left transition-all border cursor-pointer ${
                      standardMode === item.id
                        ? "bg-cyan-500/20 border-cyan-400 text-white shadow-sm shadow-cyan-500/10"
                        : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center justify-between">
                      <span>{item.label}</span>
                      {standardMode === item.id && <Check className="h-3.5 w-3.5 text-cyan-400" />}
                    </div>
                    <span className="text-xs text-slate-400 block mt-0.5">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Range Inputs for Standard */}
            {standardMode === "CUSTOM" && (
              <div className="grid grid-cols-2 gap-3 pt-1 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs text-slate-200 mb-1 font-medium">Dari Tanggal (Start Date):</label>
                  <input
                    type="date"
                    value={standardStartDate}
                    onChange={(e) => setStandardStartDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-200 mb-1 font-medium">Sampai Tanggal (End Date):</label>
                  <input
                    type="date"
                    value={standardEndDate}
                    onChange={(e) => setStandardEndDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Pengaturan Tanggal Credit Note */}
          <div className="p-4 rounded-xl border border-purple-500/30 bg-purple-950/20 space-y-3">
            <div className="flex items-center justify-between border-b border-purple-500/20 pb-2">
              <div className="flex items-center gap-2">
                <FileMinus className="h-4 w-4 text-purple-400" />
                <span className="font-bold text-white text-xs sm:text-sm">2. Filter Tanggal: Credit Note (CN)</span>
              </div>
              <span className="text-xs text-purple-300 font-mono font-semibold px-2 py-0.5 rounded bg-purple-950/80 border border-purple-500/30">
                FLG_CRE_NOTE=&apos;Y&apos; AND STATUS=&apos;CN&apos;
              </span>
            </div>

            {/* Presets */}
            <div>
              <label className="block text-xs text-slate-300 mb-1.5 font-medium">
                Pilih Periode Penarikan:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "CURRENT_MONTH", label: "Bulan Berjalan", desc: "TRUNC(SYSDATE, 'MM')" },
                  { id: "TODAY", label: "Hari Ini Saja", desc: "Hanya Hari Ini" },
                  { id: "PREVIOUS_MONTH", label: "Bulan Lalu", desc: "Bulan Kemarin Penuh" },
                  { id: "CUSTOM", label: "Kustom Tanggal", desc: "Input Mandiri" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCreditNoteMode(item.id as DatePresetMode)}
                    className={`p-2.5 rounded-lg text-left transition-all border cursor-pointer ${
                      creditNoteMode === item.id
                        ? "bg-purple-500/20 border-purple-400 text-white shadow-sm shadow-purple-500/10"
                        : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center justify-between">
                      <span>{item.label}</span>
                      {creditNoteMode === item.id && <Check className="h-3.5 w-3.5 text-purple-400" />}
                    </div>
                    <span className="text-xs text-slate-400 block mt-0.5">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Range Inputs for Credit Note */}
            {creditNoteMode === "CUSTOM" && (
              <div className="grid grid-cols-2 gap-3 pt-1 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs text-slate-200 mb-1 font-medium">Dari Tanggal (Start Date):</label>
                  <input
                    type="date"
                    value={creditNoteStartDate}
                    onChange={(e) => setCreditNoteStartDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-200 mb-1 font-medium">Sampai Tanggal (End Date):</label>
                  <input
                    type="date"
                    value={creditNoteEndDate}
                    onChange={(e) => setCreditNoteEndDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Frekuensi & Limit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-800 bg-slate-950">
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Jadwal Eksekusi Cron (Syntax):
              </label>
              <select
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 font-medium"
              >
                <option value="*/5 * * * *">Setiap 5 Menit (*/5 * * * *) - Default</option>
                <option value="*/10 * * * *">Setiap 10 Menit (*/10 * * * *)</option>
                <option value="*/15 * * * *">Setiap 15 Menit (*/15 * * * *)</option>
                <option value="*/30 * * * *">Setiap 30 Menit (*/30 * * * *)</option>
                <option value="0 * * * *">Setiap Jam Sekali (0 * * * *)</option>
                <option value="0 1 * * *">Setiap Hari Jam 01:00 Pagi (0 1 * * *)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Maksimal Baris per Tarikan (Limit):
              </label>
              <input
                type="number"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
                placeholder="500"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 font-medium"
              />
            </div>
          </div>

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 animate-in fade-in ${
                feedback.type === "success"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-300"
              }`}
            >
              {feedback.type === "success" ? (
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 border-t border-slate-800 bg-slate-950/80 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 text-xs font-medium transition-all cursor-pointer"
          >
            Tutup
          </button>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Simpan & Jalankan Sekarang */}
            <button
              type="button"
              disabled={saving || runningNow}
              onClick={() => handleSaveConfig(true)}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition-all flex items-center justify-center gap-2 shadow-lg shadow-purple-600/20 cursor-pointer disabled:opacity-50"
            >
              {runningNow ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>Tarik Sekarang</span>
            </button>

            {/* Simpan Konfigurasi Saja */}
            <button
              type="button"
              disabled={saving || runningNow}
              onClick={() => handleSaveConfig(false)}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
