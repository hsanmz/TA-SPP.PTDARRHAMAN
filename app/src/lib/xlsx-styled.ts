import type { SemesterSppRecap, SemesterSppStudentRow } from "@/lib/api/reports";

// ---------------------------------------------------------------------------
// Minimal zero-dependency PKZIP (STORE method 0) writer for styled .xlsx
// ---------------------------------------------------------------------------

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | date.getDate();
  return { time: dosTime, date: dosDate };
}

function writeU16(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val & 0xffff, true);
}
function writeU32(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

export function buildZip(entries: Array<{ name: string; content: string }>): Uint8Array {
  const enc = new TextEncoder();
  const { time, date } = dosDateTime();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const dataBytes = enc.encode(entry.content);
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    writeU32(lv, 0, 0x04034b50); // Local file header signature
    writeU16(lv, 4, 20); // Version needed
    writeU16(lv, 6, 0x0800); // UTF-8 flag
    writeU16(lv, 8, 0); // Compression: STORE
    writeU16(lv, 10, time);
    writeU16(lv, 12, date);
    writeU32(lv, 14, crc);
    writeU32(lv, 18, dataBytes.length);
    writeU32(lv, 22, dataBytes.length);
    writeU16(lv, 26, nameBytes.length);
    writeU16(lv, 28, 0); // Extra field length
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    writeU32(cv, 0, 0x02014b50); // Central directory signature
    writeU16(cv, 4, 20); // Version made by
    writeU16(cv, 6, 20); // Version needed
    writeU16(cv, 8, 0x0800); // UTF-8 flag
    writeU16(cv, 10, 0); // Compression: STORE
    writeU16(cv, 12, time);
    writeU16(cv, 14, date);
    writeU32(cv, 16, crc);
    writeU32(cv, 20, dataBytes.length);
    writeU32(cv, 24, dataBytes.length);
    writeU16(cv, 28, nameBytes.length);
    writeU16(cv, 30, 0); // Extra
    writeU16(cv, 32, 0); // Comment
    writeU16(cv, 34, 0); // Disk start
    writeU16(cv, 36, 0); // Internal attr
    writeU32(cv, 38, 0); // External attr
    writeU32(cv, 42, offset);
    central.set(nameBytes, 46);

    localParts.push(local, dataBytes);
    centralParts.push(central);
    offset += local.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  writeU32(ev, 0, 0x06054b50); // EOCD signature
  writeU16(ev, 4, 0);
  writeU16(ev, 6, 0);
  writeU16(ev, 8, entries.length);
  writeU16(ev, 10, entries.length);
  writeU32(ev, 12, centralSize);
  writeU32(ev, 16, offset);
  writeU16(ev, 20, 0);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

// ---------------------------------------------------------------------------
// XML helpers & style indices
// ---------------------------------------------------------------------------

function xmlEsc(value: string): string {
  let clean = "";
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    // Keep valid XML 1.0 chars: tab (9), LF (10), CR (13), and >= 32
    if (code === 9 || code === 10 || code === 13 || code >= 32) {
      clean += value[i]!;
    }
  }
  return clean
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colLetter(index1Based: number): string {
  let n = index1Based;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function ref(col1: number, row1: number): string {
  return `${colLetter(col1)}${row1}`;
}

function strCell(col: number, row: number, text: string, style: number): string {
  return `<c r="${ref(col, row)}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(text)}</t></is></c>`;
}

function numCell(col: number, row: number, value: number, style: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `<c r="${ref(col, row)}" s="${style}" t="n"><v>${safe}</v></c>`;
}

function blankCell(col: number, row: number, style: number): string {
  return `<c r="${ref(col, row)}" s="${style}"/>`;
}

// Style indices matching BUILD_STYLES_XML()
const S = {
  DEFAULT: 0,
  TITLE: 1, // 15pt Bold Emerald, center
  SUBTITLE: 2, // 11pt Bold Obsidian, center
  META: 3, // 9pt Italic Slate, center
  KPI_LABEL: 4, // 8pt Bold Slate, ivory fill, thin border, center
  KPI_VALUE: 5, // 11pt Bold Obsidian, ivory fill, thin border, center
  KPI_MONEY: 6, // 11pt Bold Emerald, ivory fill, thin border, center, Rp format
  KPI_DANGER: 7, // 11pt Bold Rose, ivory fill, thin border, center, Rp format
  TH: 8, // 9.5pt Bold White, emerald fill #1A6B47, thin dark border, center wrap
  TD_CENTER: 9, // 9pt center, thin border
  TD_LEFT: 10, // 9pt left wrap, thin border
  TD_MONO: 11, // 9pt center, thin border (NIS)
  TD_MONEY: 12, // 9pt right, thin border, Rp format
  TD_MONEY_DANGER: 13, // 9pt right bold rose, thin border, Rp format
  TD_PAID: 14, // 8.5pt bold emerald dark, fill #E8F5EE, center wrap, thin border
  TD_PARTIAL: 15, // 8.5pt bold gold dark, fill #FEFAEE, center wrap, thin border
  TD_UNPAID: 16, // 8.5pt bold rose dark, fill #FFEEEE, center wrap, thin border
  TD_NONE: 17, // 8.5pt slate, fill #F3F4F6, center, thin border
  TD_ZEBRA_CENTER: 18, // zebra row subtle tint
  TD_ZEBRA_LEFT: 19,
  TD_ZEBRA_MONEY: 20,
  TOTAL_LABEL: 21, // bold emerald dark, fill #E8F5EE, thin/medium top border, right
  TOTAL_CENTER: 22, // bold emerald dark, fill #E8F5EE, thin/medium top border, center
  TOTAL_MONEY: 23, // bold emerald dark, fill #E8F5EE, thin/medium top border, right, Rp
  TOTAL_DANGER: 24, // bold rose dark, fill #FFEEEE, thin/medium top border, right, Rp
  LEGEND_LABEL: 25, // 8.5pt bold slate left
  LEGEND_TEXT: 26, // 8.5pt slate left
  SIGN_ROLE: 27, // 9.5pt center
  SIGN_NAME: 28, // 9.5pt bold center underlined
  FILTER_BAR: 29, // 9pt left slate on warm ivory
  TITLE_BORDER: 30, // bottom emerald medium rule for kop
} as const;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="&quot;Rp &quot;#,##0;-&quot;Rp &quot;#,##0;&quot;-&quot;"/>
  </numFmts>
  <fonts count="13">
    <font><sz val="9.5"/><name val="Arial"/><color rgb="FF1A1A1A"/></font>
    <font><b/><sz val="15"/><name val="Arial"/><color rgb="FF1A6B47"/></font>
    <font><b/><sz val="11"/><name val="Arial"/><color rgb="FF1A1A1A"/></font>
    <font><i/><sz val="8.5"/><name val="Arial"/><color rgb="FF555555"/></font>
    <font><b/><sz val="8"/><name val="Arial"/><color rgb="FF4A4A4A"/></font>
    <font><b/><sz val="11"/><name val="Arial"/><color rgb="FF1A6B47"/></font>
    <font><b/><sz val="11"/><name val="Arial"/><color rgb="FFB91C1C"/></font>
    <font><b/><sz val="9"/><name val="Arial"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="8.5"/><name val="Arial"/><color rgb="FF135235"/></font>
    <font><b/><sz val="8.5"/><name val="Arial"/><color rgb="FF92400E"/></font>
    <font><b/><sz val="8.5"/><name val="Arial"/><color rgb="FFB91C1C"/></font>
    <font><sz val="8.5"/><name val="Arial"/><color rgb="FF6B7280"/></font>
    <font><b/><u/><sz val="9.5"/><name val="Arial"/><color rgb="FF1A1A1A"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF7F5F0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1A6B47"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F5EE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEFAEE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFEEEE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/></patternFill></fill>
  </fills>
  <borders count="5">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF135235"/></left>
      <right style="thin"><color rgb="FF135235"/></right>
      <top style="thin"><color rgb="FF135235"/></top>
      <bottom style="medium"><color rgb="FF135235"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="medium"><color rgb="FF1A6B47"/></top>
      <bottom style="double"><color rgb="FF1A6B47"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/><top/>
      <bottom style="medium"><color rgb="FF1A6B47"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="31">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="5" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="6" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="10" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="9" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="10" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="11" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="4" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="4" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="8" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="10" fillId="6" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="11" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="12" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="4" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function formatIdShortRp(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

export function buildSemesterSppXlsxBytes(
  recap: SemesterSppRecap,
  options?: {
    rows?: SemesterSppStudentRow[];
    classFilterLabel?: string;
    statusFilterLabel?: string;
    printedAt?: Date;
  },
): Uint8Array {
  const rows = options?.rows ?? recap.rows;
  const printedAt = options?.printedAt ?? new Date();
  const printDateStr = printedAt.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const classLabel = options?.classFilterLabel || "Semua Kelas";
  const statusLabel = options?.statusFilterLabel || "Semua Status";

  // 14 columns:
  // 1: No | 2: NIS | 3: Nama Santri | 4: Kelas | 5..10: 6 Months | 11: Lunas (x/6) | 12: Total Terbayar | 13: Sisa Tagihan | 14: Status
  const TOTAL_COLS = 14;
  const lastCol = colLetter(TOTAL_COLS);
  const merges: string[] = [];
  const xmlRows: string[] = [];

  const pushRow = (rowNum: number, cells: string[], height?: number) => {
    const h = height ? ` ht="${height}" customHeight="1"` : "";
    xmlRows.push(`<row r="${rowNum}"${h}>${cells.join("")}</row>`);
  };

  // --- Kop / Banner ---
  pushRow(1, [strCell(1, 1, recap.school.name.toUpperCase(), S.TITLE)], 28);
  merges.push(`A1:${lastCol}1`);

  pushRow(
    2,
    [
      strCell(
        1,
        2,
        `REKAPITULASI PEMBAYARAN SPP SEMESTER ${recap.semester.label.toUpperCase()}`,
        S.SUBTITLE,
      ),
    ],
    20,
  );
  merges.push(`A2:${lastCol}2`);

  const addressParts = [
    recap.school.address,
    recap.school.phone ? `Telp: ${recap.school.phone}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  pushRow(
    3,
    [
      strCell(1, 3, addressParts || "Sistem Keuangan SPP Digital PayPTD", S.TITLE_BORDER),
      ...Array.from({ length: TOTAL_COLS - 1 }, (_, i) => blankCell(i + 2, 3, S.TITLE_BORDER)),
    ],
    18,
  );
  merges.push(`A3:${lastCol}3`);

  // --- Filter / Print Meta ---
  pushRow(
    4,
    [
      strCell(
        1,
        4,
        `Filter Kelas: ${classLabel}   |   Status: ${statusLabel}   |   Tanggal Cetak: ${printDateStr}`,
        S.FILTER_BAR,
      ),
      ...Array.from({ length: TOTAL_COLS - 1 }, (_, i) => blankCell(i + 2, 4, S.FILTER_BAR)),
    ],
    18,
  );
  merges.push(`A4:${lastCol}4`);

  // Blank spacer row
  pushRow(5, [], 8);

  // --- KPI Summary Strip (Rows 6-7) ---
  const totalStudents = rows.length;
  const fullyPaid = rows.filter((r) => r.overallStatus === "paid").length;
  const withUnpaid = rows.filter((r) => r.unpaidCount > 0 || r.partialCount > 0).length;
  const totalPaid = rows.reduce((s, r) => s + r.totalPaid, 0);
  const totalRemaining = rows.reduce((s, r) => s + r.totalRemaining, 0);

  const kpiBlocks: Array<{ c1: number; c2: number; label: string; val: number; style: number }> = [
    { c1: 1, c2: 3, label: "SANTRI TERDATA", val: totalStudents, style: S.KPI_VALUE },
    { c1: 4, c2: 5, label: "LUNAS PENUH (6 BLN)", val: fullyPaid, style: S.KPI_VALUE },
    { c1: 6, c2: 8, label: "MASIH ADA TUNGGAKAN", val: withUnpaid, style: S.KPI_VALUE },
    { c1: 9, c2: 11, label: "TOTAL TERKUMPUL", val: totalPaid, style: S.KPI_MONEY },
    { c1: 12, c2: 14, label: "SISA BELUM LUNAS", val: totalRemaining, style: S.KPI_DANGER },
  ];

  const kpiLabelCells: string[] = [];
  const kpiValueCells: string[] = [];
  for (const b of kpiBlocks) {
    kpiLabelCells.push(strCell(b.c1, 6, b.label, S.KPI_LABEL));
    kpiValueCells.push(numCell(b.c1, 7, b.val, b.style));
    for (let c = b.c1 + 1; c <= b.c2; c++) {
      kpiLabelCells.push(blankCell(c, 6, S.KPI_LABEL));
      kpiValueCells.push(blankCell(c, 7, b.style));
    }
    merges.push(`${ref(b.c1, 6)}:${ref(b.c2, 6)}`);
    merges.push(`${ref(b.c1, 7)}:${ref(b.c2, 7)}`);
  }
  pushRow(6, kpiLabelCells, 16);
  pushRow(7, kpiValueCells, 24);

  // Blank spacer row
  pushRow(8, [], 10);

  // --- Table Header (Row 9) ---
  const HEADER_ROW = 9;
  const headerCells: string[] = [
    strCell(1, HEADER_ROW, "No", S.TH),
    strCell(2, HEADER_ROW, "NIS", S.TH),
    strCell(3, HEADER_ROW, "Nama Santri", S.TH),
    strCell(4, HEADER_ROW, "Kelas", S.TH),
    ...recap.semester.months.map((m, i) =>
      strCell(5 + i, HEADER_ROW, m.label.replace(" ", "\n"), S.TH),
    ),
    strCell(11, HEADER_ROW, "Bulan\nLunas", S.TH),
    strCell(12, HEADER_ROW, "Total\nTerbayar", S.TH),
    strCell(13, HEADER_ROW, "Sisa\nTagihan", S.TH),
    strCell(14, HEADER_ROW, "Status\nSemester", S.TH),
  ];
  pushRow(HEADER_ROW, headerCells, 30);

  // --- Data Rows ---
  const monthPaidCounts = recap.semester.months.map(() => 0);
  let rIdx = HEADER_ROW + 1;

  if (rows.length === 0) {
    pushRow(
      rIdx,
      [
        strCell(1, rIdx, "Tidak ada data santri pada filter yang dipilih.", S.TD_CENTER),
        ...Array.from({ length: TOTAL_COLS - 1 }, (_, i) => blankCell(i + 2, rIdx, S.TD_CENTER)),
      ],
      24,
    );
    merges.push(`A${rIdx}:${lastCol}${rIdx}`);
    rIdx += 1;
  } else {
    rows.forEach((student, idx) => {
      const zebra = idx % 2 === 1;
      const cells: string[] = [
        numCell(1, rIdx, idx + 1, zebra ? S.TD_ZEBRA_CENTER : S.TD_CENTER),
        strCell(2, rIdx, student.nis, zebra ? S.TD_ZEBRA_CENTER : S.TD_MONO),
        strCell(3, rIdx, student.full_name, zebra ? S.TD_ZEBRA_LEFT : S.TD_LEFT),
        strCell(4, rIdx, student.class_name ?? "-", zebra ? S.TD_ZEBRA_CENTER : S.TD_CENTER),
      ];

      student.months.forEach((m, mi) => {
        if (m.status === "paid") {
          monthPaidCounts[mi]! += 1;
          cells.push(strCell(5 + mi, rIdx, "LUNAS", S.TD_PAID));
        } else if (m.status === "partial") {
          cells.push(
            strCell(5 + mi, rIdx, `SEBAGIAN\nSisa ${formatIdShortRp(m.remaining)}`, S.TD_PARTIAL),
          );
        } else if (m.status === "unpaid") {
          cells.push(strCell(5 + mi, rIdx, `BELUM\n${formatIdShortRp(m.remaining)}`, S.TD_UNPAID));
        } else {
          cells.push(strCell(5 + mi, rIdx, "-", S.TD_NONE));
        }
      });

      const statusText =
        student.overallStatus === "paid"
          ? "LUNAS PENUH"
          : student.overallStatus === "none"
            ? "BELUM TERBIT"
            : student.paidCount > 0 || student.partialCount > 0
              ? "SEBAGIAN"
              : "BELUM BAYAR";
      const statusStyle =
        student.overallStatus === "paid"
          ? S.TD_PAID
          : student.overallStatus === "none"
            ? S.TD_NONE
            : student.paidCount > 0 || student.partialCount > 0
              ? S.TD_PARTIAL
              : S.TD_UNPAID;

      cells.push(
        strCell(
          11,
          rIdx,
          `${student.paidCount} / ${student.months.length}`,
          zebra ? S.TD_ZEBRA_CENTER : S.TD_CENTER,
        ),
        numCell(12, rIdx, student.totalPaid, zebra ? S.TD_ZEBRA_MONEY : S.TD_MONEY),
        numCell(
          13,
          rIdx,
          student.totalRemaining,
          student.totalRemaining > 0 ? S.TD_MONEY_DANGER : zebra ? S.TD_ZEBRA_MONEY : S.TD_MONEY,
        ),
        strCell(14, rIdx, statusText, statusStyle),
      );

      pushRow(rIdx, cells, 28);
      rIdx += 1;
    });
  }

  // --- Total Row ---
  const totalRow = rIdx;
  const totalCells: string[] = [
    strCell(1, totalRow, "TOTAL KESELURUHAN", S.TOTAL_LABEL),
    blankCell(2, totalRow, S.TOTAL_LABEL),
    blankCell(3, totalRow, S.TOTAL_LABEL),
    blankCell(4, totalRow, S.TOTAL_LABEL),
    ...monthPaidCounts.map((cnt, i) =>
      strCell(5 + i, totalRow, `${cnt}/${totalStudents} lunas`, S.TOTAL_CENTER),
    ),
    strCell(11, totalRow, `${fullyPaid}/${totalStudents}`, S.TOTAL_CENTER),
    numCell(12, totalRow, totalPaid, S.TOTAL_MONEY),
    numCell(13, totalRow, totalRemaining, totalRemaining > 0 ? S.TOTAL_DANGER : S.TOTAL_MONEY),
    strCell(14, totalRow, `${fullyPaid} lunas`, S.TOTAL_CENTER),
  ];
  merges.push(`A${totalRow}:D${totalRow}`);
  pushRow(totalRow, totalCells, 24);
  rIdx += 1;

  // --- Legend ---
  pushRow(rIdx, [], 10);
  rIdx += 1;
  pushRow(
    rIdx,
    [
      strCell(1, rIdx, "Keterangan:", S.LEGEND_LABEL),
      strCell(
        3,
        rIdx,
        "LUNAS = Tagihan bulan tersebut sudah dibayar penuh  |  SEBAGIAN = Sudah dicicil, masih ada sisa  |  BELUM = Tagihan terbit namun belum dibayar  |  - = Tagihan bulan belum dibuat",
        S.LEGEND_TEXT,
      ),
    ],
    18,
  );
  merges.push(`A${rIdx}:B${rIdx}`);
  merges.push(`C${rIdx}:${lastCol}${rIdx}`);
  rIdx += 1;

  // --- Signature Block ---
  pushRow(rIdx, [], 16);
  rIdx += 1;
  const sigRoleRow = rIdx;
  pushRow(
    sigRoleRow,
    [
      strCell(1, sigRoleRow, "Mengetahui,", S.SIGN_ROLE),
      strCell(10, sigRoleRow, `${recap.school.short_name}, ${printDateStr}`, S.SIGN_ROLE),
    ],
    16,
  );
  merges.push(`A${sigRoleRow}:E${sigRoleRow}`);
  merges.push(`J${sigRoleRow}:N${sigRoleRow}`);

  const sigTitleRow = rIdx + 1;
  pushRow(
    sigTitleRow,
    [
      strCell(1, sigTitleRow, "Kepala / Pimpinan Pesantren", S.SIGN_ROLE),
      strCell(10, sigTitleRow, "Bendahara / Tata Usaha", S.SIGN_ROLE),
    ],
    16,
  );
  merges.push(`A${sigTitleRow}:E${sigTitleRow}`);
  merges.push(`J${sigTitleRow}:N${sigTitleRow}`);

  pushRow(rIdx + 2, [], 38);

  const sigNameRow = rIdx + 3;
  pushRow(
    sigNameRow,
    [
      strCell(1, sigNameRow, "( ___________________________ )", S.SIGN_NAME),
      strCell(10, sigNameRow, "( ___________________________ )", S.SIGN_NAME),
    ],
    18,
  );
  merges.push(`A${sigNameRow}:E${sigNameRow}`);
  merges.push(`J${sigNameRow}:N${sigNameRow}`);

  const lastRow = sigNameRow;

  // Column widths tuned for A4 Landscape fit-to-1-page-wide
  const colWidths = [5, 11, 24, 9, 13, 13, 13, 13, 13, 13, 9, 15, 15, 13];
  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <dimension ref="A1:${lastCol}${lastRow}"/>
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane xSplit="4" ySplit="${HEADER_ROW}" topLeftCell="E${HEADER_ROW + 1}" activePane="bottomRight" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${xmlRows.join("")}</sheetData>
  <mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>
  <printOptions horizontalCentered="1"/>
  <pageMargins left="0.3" right="0.3" top="0.4" bottom="0.5" header="0.15" footer="0.25"/>
  <pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
  <headerFooter>
    <oddFooter>&amp;LDicetak dari PayPTD - ${xmlEsc(recap.school.short_name)}&amp;RHalaman &amp;P dari &amp;N</oddFooter>
  </headerFooter>
</worksheet>`;

  const sheetName = `Rekap SPP ${recap.semester.type === "ganjil" ? "Ganjil" : "Genap"}`;
  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${xmlEsc(sheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
  <definedNames>
    <definedName name="_xlnm.Print_Titles" localSheetId="0">'${xmlEsc(sheetName)}'!$${HEADER_ROW}:$${HEADER_ROW}</definedName>
  </definedNames>
</workbook>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return buildZip([
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: rootRelsXml },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: wbRelsXml },
    { name: "xl/styles.xml", content: STYLES_XML },
    { name: "xl/worksheets/sheet1.xml", content: sheetXml },
  ]);
}

export function exportSemesterSppXlsx(
  recap: SemesterSppRecap,
  options?: {
    rows?: SemesterSppStudentRow[];
    classFilterLabel?: string;
    statusFilterLabel?: string;
  },
): void {
  const bytes = buildSemesterSppXlsxBytes(recap, options);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const classSlug =
    options?.classFilterLabel && options.classFilterLabel !== "Semua Kelas"
      ? `-${options.classFilterLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : "";
  a.download = `rekap-spp-${recap.semester.key}${classSlug}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
