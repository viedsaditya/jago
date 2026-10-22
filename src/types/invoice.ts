export interface CargoInvoice {
  no_invoice: string;
  tanggal: string | Date | null;
  smu: string | null;
  kdairline: string | null;
  flight_number: string | null;
  dom_int: string | null;
  inc_out: string | null;
  asal: string | null;
  tujuan: string | null;
  jenis_kargo: string | null;
  tarif_kargo: number;
  koli: number;
  berat: number;
  volume: number | null;
  jml_hari: number;
  cargo_chg: number;
  kade: number;
  total_pendapatan_tanpa_ppn: number;
  total_pendapatan_dengan_ppn: number;
  pjt_handling_fee: number;
  rush_handling_fee: number;
  rush_service_fee: number;
  transhipment_fee: number;
  administration_fee: number;
  documents_fee: number;
  pecah_pu_fee: number;
  cool_cold_storage_fee: number;
  strong_room_fee: number;
  ac_room_fee: number;
  dg_room_fee: number;
  avi_room_fee: number;
  dangerous_good_check_fee: number;
  discount_fee: number;
  rksp_fee: number;
  hawb: string | null;
  hawb_fee: number;
  hawb_mawb_fee: number;
  csc_fee: number;
  envirotainer_elec_fee: number;
  additional_costs: number;
  nawb_fee: number;
  barcode_fee: number;
  cargo_development_fee: number;
  dutiable_shipment_fee: number;
  fhl_fee: number;
  fwb_fee: number;
  cargo_inspection_report_fee: number;
  materai_fee: number;
  ppn_fee: number;
  status: string; // Default: 'N'
  invoice_type: 'STANDARD' | 'CREDIT_NOTE';
  created_at?: string | Date;
  updated_at?: string | Date;
}

export interface SyncResult {
  success: boolean;
  timestamp: string;
  durationMs: number;
  totalFetched: number;
  standardCount: number;
  creditNoteCount: number;
  insertedCount: number;
  skippedCount: number;
  errors?: string[];
}

export interface SyncLogItem extends SyncResult {
  id: string;
  triggerType: 'MANUAL' | 'CRON' | 'WEBHOOK';
}

export type DatePresetMode = "TODAY" | "YESTERDAY" | "LAST_7_DAYS" | "CURRENT_MONTH" | "PREVIOUS_MONTH" | "CUSTOM";

export interface CronDateConfig {
  schedule: string;
  limit: number;
  standardMode: DatePresetMode;
  standardStartDate?: string;
  standardEndDate?: string;
  creditNoteMode: DatePresetMode;
  creditNoteStartDate?: string;
  creditNoteEndDate?: string;
}

export interface CronStats {
  isActive: boolean;
  schedule: string;
  lastRunAt: string | null;
  runCount: number;
  lastResult: SyncResult | null;
  config: CronDateConfig;
}
