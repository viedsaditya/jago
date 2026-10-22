# SIGO 2.0 - Cargo Invoice Data Ingestion & Sync Hub

Aviation cargo invoicing data pipeline and executive dashboard built with **Next.js (App Router)**, **TypeScript**, **Oracle Database (node-oracledb Thick Mode)**, and **PostgreSQL**.

---

## 🎯 Fitur & Spesifikasi Sesuai Permintaan

1. **Koneksi Oracle (`cosdbcgk`)**:
   - Host: `192.168.4.71:1521/cosdbcgk`
   - User: `cgk3`, Password: `cgk3`
   - Menggunakan Instant Client Thick Mode (`/opt/oracle/instantclient_23_3`) untuk mendukung Oracle Database 10g/11g.

2. **Dua Jenis Query & Filter Periode Penarikan Data**:
   - **Invoice Standar (Ditarik Per Hari Ini)**:
     ```sql
     SELECT ... FROM ACC_BIL_INV a 
     JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
     WHERE a.FLG_CRE_NOTE = 'N' AND b.STATUS = 'Y'
       AND a.DAT_INV >= TRUNC(SYSDATE) AND a.DAT_INV < TRUNC(SYSDATE) + 1
     ```
   - **Credit Note / CN (Ditarik Satu Bulan Ini Saat Berjalan)**:
     ```sql
     SELECT ... FROM ACC_BIL_INV a 
     JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
     WHERE a.FLG_CRE_NOTE = 'Y' AND b.STATUS = 'CN'
       AND a.DAT_INV >= TRUNC(SYSDATE, 'MM') AND a.DAT_INV < TRUNC(SYSDATE) + 1
     ```
     *Catatan & Aturan 2 Rows Data:* Sesuai instruksi, untuk transaksi Credit Note (`FLG_CRE_NOTE = 'Y' AND b.STATUS = 'CN'`) otomatis menghasilkan **2 rows data**:
     1. **Row 1 (Invoice Standar Asli)**: `NO_INVOICE` asli (contoh: `I25C144578`), `TOTAL_PENDAPATAN_TANPA_PPN` dan `TOTAL_PENDAPATAN_DENGAN_PPN` bernilai positif (+), `INVOICE_TYPE = 'STANDARD'`.
     2. **Row 2 (Invoice Credit Note)**: `NO_INVOICE` ditambahkan **CN** di depan (contoh: `CNI25C144578`), `TOTAL_PENDAPATAN_TANPA_PPN` dan `TOTAL_PENDAPATAN_DENGAN_PPN` bertanda minus (-), `INVOICE_TYPE = 'CREDIT_NOTE'`.

3. **Penyimpanan PostgreSQL dengan Prisma ORM**:
   - Model Prisma: `CargoInvoice` (tabel `cargo_invoices` memuat 49 field lengkap sesuai spesifikasi).
   - Skema Prisma: [prisma/schema.prisma](file:///Users/davidadityawinarto/Downloads/04%20Archieves/NextJS/latihan/sigo-kedua/prisma/schema.prisma) & [prisma.config.ts](file:///Users/davidadityawinarto/Downloads/04%20Archieves/NextJS/latihan/sigo-kedua/prisma.config.ts).
   - Driver Adapter: `@prisma/adapter-pg` untuk performa tinggi dan koneksi langsung ke PostgreSQL.
   - Nilai default kolom `status` adalah `'N'`.
   - Logika: `prisma.cargoInvoice.createMany({ data, skipDuplicates: true })` (di PostgreSQL secara otomatis menghasilkan `ON CONFLICT (no_invoice) DO NOTHING` - jika nomor invoice sudah ada, otomatis dilewati; jika belum ada, otomatis diinsert dengan status `N`).

4. **Cronjob Otomatis**:
   - **Internal Cron**: Berjalan otomatis di Next.js saat server dijalankan (`src/instrumentation.ts` & `src/lib/cron.ts`). Jadwal default: `*/5 * * * *` (setiap 5 menit).
   - **Standalone Worker Daemon**: Dapat dijalankan lewat terminal/PM2 via command `npm run cron`.
   - **Webhook Endpoint**: `/api/cron/sync` untuk integrasi dengan Linux crontab atau curl.

---

## 📋 Pemetaan 49 Kolom (Data Mapping)

| No | Kolom Tujuan (PostgreSQL) | Sumber Oracle (ACC_BIL_INV / INV_NEW_TAB) | Keterangan / Formula |
|---|---|---|---|
| 1 | `NO_INVOICE` | `b.INV_NBR` / `a.COD_INV` | Primary Key / Unique |
| 2 | `TANGGAL` | `a.DAT_INV` / `b.INV_DATE` | Tanggal Invoice |
| 3 | `SMU` | `b.AWB_NBR` / `a.COD_AWB_PFX + COD_AWB_NUM` | Nomor Air Waybill (AWB) |
| 4 | `KDAIRLINE` | `a.COD_CAR` / `b.COD_CAR` | Kode Maskapai Penerbangan |
| 5 | `FLIGHT_NUMBER` | `b.FLT_NBR` | Nomor Penerbangan |
| 6 | `DOM_INT` | `b.INL_DOM` / `a.FLG_DOM_ITL` | Domestik (D) / Internasional (I) |
| 7 | `INC_OUT` | `b.IN_OUT` / `a.FLG_IMP_EXP` | Inbound (I) / Outbound/Export (O/E) |
| 8 | `ASAL` | `b.ORI` | Airport Origin |
| 9 | `TUJUAN` | `b.DES` | Airport Destination |
| 10 | `JENIS_KARGO` | `b.NOG` | Nature of Goods / Komoditas |
| 11 | `TARIF_KARGO` | `'0'` | Default 0 |
| 12 | `KOLI` | `b.PCS` | Jumlah koli / pieces |
| 13 | `BERAT` | `b.CWT` | Chargeable weight (kg) |
| 14 | `VOLUME` | `b.VOL` | Volume kargo |
| 15 | `JML_HARI` | `b.AMT_UNIT` | Hari sewa / inap |
| 16 | `CARGO_CHG` | `b.JASAGUDANG + b.CGO_HNDL` | Total Jasa Gudang & Cargo Handling |
| 17 | `KADE` | `'0'` | Default 0 |
| 18 | `TOTAL_PENDAPATAN_TANPA_PPN` | `b.NET_AMT_IDR` / `a.AMT_NET` | **Nilai Minus (-) jika Credit Note** |
| 19 | `TOTAL_PENDAPATAN_DENGAN_PPN` | `b.AMT_TOTAL` / `a.AMT_TOTAL` | **Nilai Minus (-) jika Credit Note** |
| 20 | `PJT_HANDLING_FEE` | `'0'` | Default 0 |
| 21 | `RUSH_HANDLING_FEE` | `b.RUSH_FEE` | Biaya Rush Handling |
| 22 | `RUSH_SERVICE_FEE` | `b.JASAGUDRUS` | Jasa Gudang Rush |
| 23 | `TRANSHIPMENT_FEE` | `'0'` | Default 0 |
| 24 | `ADMINISTRATION_FEE` | `'0'` | Default 0 |
| 25 | `DOCUMENTS_FEE` | `b.DOC_FEE` | Biaya Dokumen |
| 26 | `PECAH_PU_FEE` | `'0'` | Default 0 |
| 27 | `COOL_COLD_STORAGE_FEE` | `b.COOL_ROOM + b.COLD_ROOM` | Biaya Cold & Cool Storage |
| 28 | `STRONG_ROOM_FEE` | `b.STRN_ROOM` | Biaya Strong Room |
| 29 | `AC_ROOM_FEE` | `b.AC_ROOM` | Biaya AC Room |
| 30 | `DG_ROOM_FEE` | `b.DG_ROOM` | Biaya Dangerous Goods Room |
| 31 | `AVI_ROOM_FEE` | `b.AVI_ROOM` | Biaya Live Animals Room |
| 32 | `DANGEROUS_GOOD_CHECK_FEE` | `b.DG_FEE` | Biaya Pemeriksaan DG |
| 33 | `DISCOUNT_FEE` | `b.WAIVE_AMT` | Nilai Diskon / Pemotongan |
| 34 | `RKSP_FEE` | `'0'` | Default 0 |
| 35 | `HAWB` | `b.HWB_NBR` / `a.COD_HWB_NUM` | Nomor House AWB |
| 36 | `HAWB_FEE` | `b.SPLIT_MAWB` | Biaya Split MAWB / HAWB |
| 37 | `HAWB_MAWB_FEE` | `'0'` | Default 0 |
| 38 | `CSC_FEE` | `b.CARGO_FEE` | Cargo Security Charge |
| 39 | `ENVIROTAINER_ELEC_FEE` | `'0'` | Default 0 |
| 40 | `ADDITIONAL_COSTS` | `b.ACC` | Biaya Tambahan |
| 41 | `NAWB_FEE` | `b.NAWB_FEE` | Biaya NAWB |
| 42 | `BARCODE_FEE` | `b.BARCODE` | Biaya Barcode |
| 43 | `CARGO_DEVELOPMENT_FEE` | `'0'` | Default 0 |
| 44 | `DUTIABLE_SHIPMENT_FEE` | `b.PVG_HANDL` | Biaya Dutiable Shipment |
| 45 | `FHL_FEE` | `b.FHL_FEE` | Biaya FHL Message |
| 46 | `FWB_FEE` | `b.FWB_FEE` | Biaya FWB Message |
| 47 | `CARGO_INSPECTION_REPORT_FEE` | `b.CIR` | Biaya Laporan Inspeksi (CIR) |
| 48 | `MATERAI_FEE` | `'0'` | Default 0 |
| 49 | `PPN_FEE` | `'0'` | Default 0 |
| 50 | `STATUS` | `'N'` | **Default 'N' saat insert** |
| 51 | `INVOICE_TYPE` | `'STANDARD'` / `'CREDIT_NOTE'` | Kategori invoice |

---

## 🚀 Cara Menjalankan

### 1. Konfigurasi Database (`.env`)
Sesuaikan kredensial PostgreSQL Anda pada file `.env`:
```env
DATABASE_URL="postgresql://postgres:your_password_here@localhost:5432/sigo_db?schema=public"

PGHOST=localhost
PGPORT=5432
PGDATABASE=sigo_db
PGUSER=postgres
PGPASSWORD=your_password_here

ORACLE_USER=cgk3
ORACLE_PASSWORD=cgk3
ORACLE_CONNECT_STRING=192.168.4.71:1521/cosdbcgk
ORACLE_CLIENT_LIB_DIR=/opt/oracle/instantclient_23_3

SYNC_CRON_SCHEDULE=*/5 * * * *
ENABLE_CRON=true
```

### 2. Push Skema Prisma ke PostgreSQL
Untuk membuat tabel `cargo_invoices` dan `cargo_sync_logs` di database PostgreSQL:
```bash
npm run db:push
```
*Atau gunakan Prisma Studio untuk melihat data secara visual:*
```bash
npm run db:studio
```

### 3. Jalankan Web Dashboard
```bash
npm run dev
```
Buka browser di: [http://localhost:3000](http://localhost:3000)

### 4. Jalankan Standalone Cron Worker (Opsional)
```bash
npm run cron
```

### 5. Pemicu Sinkronisasi Manual via Webhook / Crontab OS
```bash
curl -X POST http://localhost:3000/api/cron/sync
```
# sigo
