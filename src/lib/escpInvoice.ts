import { formatDateDDMMYYYY } from '@/lib/formatDate';
import { angkaTerbilang, ContinuousFormInvoiceProps, InvoiceItem } from '@/components/ContinuousFormInvoice';

// Paperline CF K3 W PRS (9.5 x 11" dibagi 2 = 9.5 x 5.5", area cetak bersih 20.32 x 13.97 cm):
// - Panjang fisik kertas = 33 baris @ 6 LPI (ESC C 33 = 5.5")
// - Area cetak aman sebelum perforasi bawah = 30 baris (sisakan 3 baris = 0.5" margin sobekan, muat 13 item + footer pas tanpa jarak kosong berlebih)
export const ESCP_PHYSICAL_LINES = 33;
export const ESCP_LINES_PER_PAGE = 30;

const ESC = '\x1B';
const DC2 = '\x12';
const FF = '\x0C';
const CRLF = '\r\n';

export interface EscpLine {
  text: string;
  bold?: boolean;
}

function padRight(str: string, len: number): string {
  const s = (str || '').slice(0, len);
  return s + ' '.repeat(Math.max(0, len - s.length));
}

function padLeft(str: string, len: number): string {
  const s = (str || '').slice(0, len);
  return ' '.repeat(Math.max(0, len - s.length)) + s;
}

function fmtNum(val: number): string {
  return Number(val || 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function wrapText(text: string, maxWidth: number): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w.slice(0, maxWidth);
    } else if (cur.length + 1 + w.length <= maxWidth) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w.slice(0, maxWidth);
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function formatItemRow(idx: number, it: InvoiceItem, is12Cpi: boolean): string {
  const qtyStr = Number(it.quantity || 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const rawSub = Number(it.quantity || 0) * Number(it.unit_price || 0);
  const discPct =
    it.discount_percent !== undefined
      ? it.discount_percent
      : rawSub > it.total_price && rawSub > 0
      ? Math.round(((rawSub - it.total_price) / rawSub) * 100)
      : 0;

  if (is12Cpi) {
    // 92 cols: No(3) + ' ' + Kode(10) + ' ' + Nama(30) + ' ' + JmlSat(11) + ' ' + Harga(12) + ' ' + Pot(6) + ' ' + Total(14)
    return [
      padLeft(String(idx), 3),
      padRight((it.sku || '-').toUpperCase(), 10),
      padRight(it.name || '', 30),
      padLeft(`${qtyStr} ${it.unit_name || ''}`.trim(), 11),
      padLeft(fmtNum(it.unit_price), 12),
      padLeft(discPct > 0 ? `${discPct}%` : '0,00', 6),
      padLeft(fmtNum(it.total_price), 14),
    ].join(' ');
  }

  // 80 cols (10 CPI): No(2) + ' ' + Kode(8) + ' ' + Nama(29) + ' ' + JmlSat(9) + ' ' + Harga(10) + ' ' + Pot(4) + ' ' + Total(12)
  return [
    padLeft(String(idx), 2),
    padRight((it.sku || '-').toUpperCase(), 8),
    padRight(it.name || '', 29),
    padLeft(`${qtyStr} ${it.unit_name || ''}`.trim(), 9),
    padLeft(fmtNum(it.unit_price), 10),
    padLeft(discPct > 0 ? `${discPct}%` : '0,00', 4),
    padLeft(fmtNum(it.total_price), 12),
  ].join(' ');
}

function buildFirstPageHeader(props: ContinuousFormInvoiceProps, is12Cpi: boolean): EscpLine[] {
  const tpl = props.customTemplate || {};
  const title = (tpl.documentTitle || 'FAKTUR PENJUALAN').toUpperCase();
  const subCode = (tpl.subHeaderCode || '168').trim();
  const dept = tpl.departmentCode || 'UTM';
  const cleanAddr = (props.storeAddress || '').trim();
  const cleanZone = (props.storeZone || '').trim();
  const fullAddr =
    cleanZone && !cleanAddr.toLowerCase().includes(cleanZone.toLowerCase())
      ? `${cleanAddr} ${cleanZone}`.trim()
      : cleanAddr || cleanZone;

  const leftW = is12Cpi ? 26 : 22;
  const midW = is12Cpi ? 48 : 41;
  const rightW = is12Cpi ? 18 : 17;
  const spanW = midW + rightW;

  const partyLabel = props.isPurchase ? 'Supplier ' : 'Pelanggan';

  return [
    {
      text: `${padRight(title, leftW)}${padRight(`No Transaksi : ${props.invoiceNo || '-'}`, midW)}${padLeft(`Dept. : ${dept}`, rightW)}`,
      bold: true,
    },
    {
      text: `${padRight(subCode, leftW)}${padRight(`Tanggal      : ${formatDateDDMMYYYY(props.orderDate || '')}`, midW)}${padLeft('User  : ADMIN', rightW)}`,
    },
    {
      text: `${padRight('', leftW)}${padRight(`Kode Sales   : ${props.salesName || 'Admin'}`, midW)}${padLeft('PPN   : Non', rightW)}`,
    },
    {
      text: `${' '.repeat(leftW)}${padRight(`${partyLabel}    : ${(props.storeName || '').toUpperCase()}`, spanW)}`,
    },
    {
      text: `${' '.repeat(leftW)}${padRight(`Alamat       : ${fullAddr}`, spanW)}`,
    },
  ];
}

function buildTableHeader(is12Cpi: boolean): EscpLine[] {
  const cols = is12Cpi ? 92 : 80;
  const sep = '-'.repeat(cols);
  const hdr = is12Cpi
    ? [
        padLeft('No.', 3),
        padRight('Kode Item', 10),
        padRight('Nama Item', 30),
        padLeft('Jml Satuan', 11),
        padLeft('Harga', 12),
        padLeft('Pot', 6),
        padLeft('Total', 14),
      ].join(' ')
    : [
        padLeft('No', 2),
        padRight('Kode', 8),
        padRight('Nama Item', 29),
        padLeft('Jml Sat', 9),
        padLeft('Harga', 10),
        padLeft('Pot', 4),
        padLeft('Total', 12),
      ].join(' ');
  return [{ text: sep }, { text: hdr, bold: true }, { text: sep }];
}

function buildFooter(props: ContinuousFormInvoiceProps, sortedItems: InvoiceItem[], is12Cpi: boolean): EscpLine[] {
  const cols = is12Cpi ? 92 : 80;
  const tpl = props.customTemplate || {};
  const signerLeft = tpl.signerLeft || 'Hormat Kami';
  const signerRight = tpl.signerRight || 'Penerima';
  const totalQty = sortedItems.reduce((s, it) => s + Number(it.quantity || 0), 0);
  const dueDate = props.dueDate || 'Tunai';
  const isCredit = dueDate !== 'Tunai' && !dueDate.toLowerCase().includes('tunai');
  const grandTotal = Number(props.grandTotal || 0);

  const leftW = is12Cpi ? 34 : 26;
  const midW = is12Cpi ? 27 : 24;
  const rightW = is12Cpi ? 27 : 26;
  const colGap = '  ';

  const terbilangLines = wrapText(`Terbilang : ${angkaTerbilang(grandTotal)}`, leftW);
  const cleanNotes = (props.notes || '').replace(/\[TOP:\d+\]\s*/g, '').trim();
  const lines: EscpLine[] = [{ text: '-'.repeat(cols) }];

  if (cleanNotes) {
    lines.push({ text: `Keterangan : ${cleanNotes.slice(0, cols - 13)}` });
  }

  const leftRows = is12Cpi
    ? [
        `${padRight(signerLeft, 16)}  ${padRight(signerRight, 16)}`,
        '',
        '',
        '(..............)  (..............)',
        ...terbilangLines,
      ]
    : [
        `${padRight(signerLeft, 12)}  ${padRight(signerRight, 12)}`,
        '',
        '',
        '(..........)  (..........)',
        ...terbilangLines,
      ];

  const qtyStr = totalQty.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const midLabelW = is12Cpi ? 12 : 10;
  const midValW = midW - midLabelW;
  const midRows = [
    `${padRight('Jml Item:', midLabelW)}${padLeft(qtyStr, midValW)}`,
    `${padRight('Potongan:', midLabelW)}${padLeft('0,00% 0,00', midValW)}`,
    `${padRight('Pajak   :', midLabelW)}${padLeft('0,00% 0,00', midValW)}`,
    `${padRight('Biaya Ln:', midLabelW)}${padLeft('0,00', midValW)}`,
    `${padRight('Tgl Jt  :', midLabelW)}${padLeft(dueDate, midValW)}`,
  ];

  const rightLabelW = is12Cpi ? 13 : 13;
  const rightValW = rightW - rightLabelW;
  const rightRows = [
    `${padRight('Sub Total   :', rightLabelW)}${padLeft(fmtNum(grandTotal), rightValW)}`,
    `${padRight('Total Akhir :', rightLabelW)}${padLeft(fmtNum(grandTotal), rightValW)}`,
    `${padRight('DP PO       :', rightLabelW)}${padLeft('0,00', rightValW)}`,
    `${padRight('Tunai       :', rightLabelW)}${padLeft(isCredit ? '0,00' : fmtNum(grandTotal), rightValW)}`,
  ];

  const rowCount = Math.max(leftRows.length, midRows.length, rightRows.length);
  for (let i = 0; i < rowCount; i++) {
    const l = padRight(leftRows[i] || '', leftW);
    const m = padRight(midRows[i] || '', midW);
    const r = padRight(rightRows[i] || '', rightW);
    lines.push({ text: `${l}${colGap}${m}${colGap}${r}`, bold: i === 1 });
  }

  return lines;
}

/**
 * Bangun halaman-halaman ESC/P tepat 33 baris per lembar (80 kolom @ 10 CPI atau 92 kolom @ 12 CPI).
 */
export function buildEscpPages(props: ContinuousFormInvoiceProps): EscpLine[][] {
  const is12Cpi = props.customTemplate?.dotMatrixPitch === '12cpi';
  const cols = is12Cpi ? 92 : 80;

  const sortedItems = [...(props.items || [])].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', undefined, { numeric: true })
  );

  const firstHeader = buildFirstPageHeader(props, is12Cpi);
  const tableHeader = buildTableHeader(is12Cpi);
  const footer = buildFooter(props, sortedItems, is12Cpi);

  const capSingle = ESCP_LINES_PER_PAGE - firstHeader.length - tableHeader.length - footer.length;
  const capFirstNoFooter = ESCP_LINES_PER_PAGE - firstHeader.length - tableHeader.length;
  const capMiddle = ESCP_LINES_PER_PAGE - 2 - tableHeader.length;
  const capLastWithFooter = ESCP_LINES_PER_PAGE - 2 - tableHeader.length - footer.length;

  const chunks: { items: InvoiceItem[]; startIdx: number }[] = [];
  if (sortedItems.length <= capSingle) {
    chunks.push({ items: sortedItems, startIdx: 0 });
  } else {
    let offset = 0;
    while (offset < sortedItems.length) {
      const cap = chunks.length === 0 ? capFirstNoFooter : capMiddle;
      chunks.push({
        items: sortedItems.slice(offset, offset + cap),
        startIdx: offset,
      });
      offset += cap;
    }
    const last = chunks[chunks.length - 1];
    if (last.items.length > capLastWithFooter && last.items.length > 1) {
      const moveCount = last.items.length >= 4 ? 2 : 1;
      const keepCount = last.items.length - moveCount;
      const overflow = last.items.slice(keepCount);
      const overflowStart = last.startIdx + keepCount;
      last.items = last.items.slice(0, keepCount);
      chunks.push({ items: overflow, startIdx: overflowStart });
    }
  }

  const totalPages = chunks.length;
  return chunks.map((chunk, pageIdx) => {
    const isFirst = pageIdx === 0;
    const isLast = pageIdx === totalPages - 1;
    const pageLines: EscpLine[] = [];

    if (isFirst) {
      pageLines.push(...firstHeader);
    } else {
      const storeUpper = (props.storeName || '').toUpperCase();
      const pageLabel = `${pageIdx + 1}/${totalPages}`;
      pageLines.push({
        text: `${padRight(storeUpper, cols - pageLabel.length)}${pageLabel}`,
      });
    }

    pageLines.push(...tableHeader);
    chunk.items.forEach((it, idx) => {
      pageLines.push({ text: formatItemRow(chunk.startIdx + idx + 1, it, is12Cpi) });
    });

    if (isLast) {
      const used = pageLines.length + footer.length;
      const spacer = Math.max(0, ESCP_LINES_PER_PAGE - used);
      for (let s = 0; s < spacer; s++) {
        pageLines.push({ text: '' });
      }
      pageLines.push(...footer);
    } else {
      while (pageLines.length < ESCP_LINES_PER_PAGE) {
        pageLines.push({ text: '' });
      }
    }

    return pageLines.slice(0, ESCP_LINES_PER_PAGE);
  });
}

/**
 * Konversi seluruh halaman menjadi byte string Raw ESC/P siap kirim ke Epson LX-310.
 */
export function buildEscpRawDocument(invoices: ContinuousFormInvoiceProps[]): string {
  const firstTpl = invoices[0]?.customTemplate;
  const is12Cpi = firstTpl?.dotMatrixPitch === '12cpi';
  const fontMode = firstTpl?.dotMatrixFont || 'draft';

  const pitchSeq = is12Cpi ? `${ESC}M` : `${ESC}P`;
  const qualityFontSeq =
    fontMode === 'nlq_roman'
      ? `${ESC}x\x01${ESC}k\x00`
      : fontMode === 'nlq_sans_serif'
      ? `${ESC}x\x01${ESC}k\x01`
      : `${ESC}x\x00`;

  // Reset printer, cancel Condensed (DC2), set 6 LPI, panjang fisik 33 baris (5.5"), pitch & font sesuai pengaturan
  const initSeq = `${ESC}@${DC2}${ESC}2${ESC}C${String.fromCharCode(ESCP_PHYSICAL_LINES)}${pitchSeq}${qualityFontSeq}`;
  let out = initSeq;

  for (const inv of invoices) {
    const pages = buildEscpPages(inv);
    for (const page of pages) {
      for (const line of page) {
        if (line.bold) {
          out += `${ESC}E${line.text}${ESC}F${CRLF}`;
        } else {
          out += `${line.text}${CRLF}`;
        }
      }
      out += FF;
    }
  }

  return out;
}

export interface PnlPrintPayload {
  periodLabel: string;
  printedAt: string;
  totalRevenue: number;
  totalCogs: number;
  grossProfit: number;
  grossMarginPct: number;
  totalExpenses: number;
  netProfit: number;
  netMarginPct: number;
  totalInventoryPurchases: number;
  categoryBreakdown: Record<string, number>;
  dotMatrixFont?: 'draft' | 'nlq_roman' | 'nlq_sans_serif';
  dotMatrixPitch?: '10cpi' | '12cpi';
}

/**
 * Bangun halaman Laporan Laba & Rugi ESC/P agar muat tepat 1 lembar 9.5" x 5.5" (30 baris cetak aman).
 */
export function buildEscpPnlPages(data: PnlPrintPayload): EscpLine[][] {
  const is12Cpi = data.dotMatrixPitch === '12cpi';
  const cols = is12Cpi ? 92 : 80;
  const sep = '-'.repeat(cols);
  const labelW = cols - 20;

  const rp = (val: number) => `Rp ${Math.round(Number(val || 0)).toLocaleString('id-ID')}`;
  const lineItem = (label: string, val: string, bold = false): EscpLine => ({
    text: `${padRight(label, labelW)}${padLeft(val, 20)}`,
    bold,
  });

  const catLabels: [string, string][] = [
    ['BBM', '  - BBM & Bahan Bakar'],
    ['PARKIR_RETRIBUSI', '  - Parkir & Retribusi'],
    ['REPARASI_ARMADA', '  - Reparasi Armada'],
    ['GAJI_BONUS', '  - Gaji & Bonus'],
    ['OPERASIONAL_LAINNYA', '  - Operasional Lainnya'],
  ];

  const lines: EscpLine[] = [
    { text: padRight('LAPORAN LABA & RUGI (P&L) - BUMIAYU', cols - 14) + padLeft('168', 14), bold: true },
    { text: `Periode : ${data.periodLabel}` },
    { text: `Dicetak : ${data.printedAt}` },
    { text: sep },
    lineItem('1. Total Omset Penjualan (Revenue)', rp(data.totalRevenue), true),
    lineItem('2. Harga Pokok Penjualan (HPP / COGS)', `(${rp(data.totalCogs)})`),
    { text: sep },
    lineItem(`3. Laba Kotor (Gross Profit ${data.grossMarginPct}%)`, rp(data.grossProfit), true),
    { text: '' },
    { text: '4. Rincian Beban Operasional:', bold: true },
    ...catLabels.map(([key, lbl]) => lineItem(lbl, rp(data.categoryBreakdown?.[key] || 0))),
    lineItem('   Total Beban Operasional', `(${rp(data.totalExpenses)})`, true),
    { text: sep },
    lineItem(`5. LABA BERSIH (Net Profit ${data.netMarginPct}%)`, rp(data.netProfit), true),
    { text: sep },
    lineItem('Info: Modal Pembelian Stok Masuk (PO)', rp(data.totalInventoryPurchases || 0)),
    { text: '(Modal barang tidak mengurangi Laba sebagai beban operasional)' },
  ];

  while (lines.length < ESCP_LINES_PER_PAGE) {
    lines.push({ text: '' });
  }

  return [lines.slice(0, ESCP_LINES_PER_PAGE)];
}

export function buildEscpPnlRawDocument(data: PnlPrintPayload): string {
  const is12Cpi = data.dotMatrixPitch === '12cpi';
  const fontMode = data.dotMatrixFont || 'draft';
  const pitchSeq = is12Cpi ? `${ESC}M` : `${ESC}P`;
  const qualityFontSeq =
    fontMode === 'nlq_roman'
      ? `${ESC}x\x01${ESC}k\x00`
      : fontMode === 'nlq_sans_serif'
      ? `${ESC}x\x01${ESC}k\x01`
      : `${ESC}x\x00`;

  let out = `${ESC}@${DC2}${ESC}2${ESC}C${String.fromCharCode(ESCP_PHYSICAL_LINES)}${pitchSeq}${qualityFontSeq}`;
  const pages = buildEscpPnlPages(data);
  for (const page of pages) {
    for (const line of page) {
      out += line.bold ? `${ESC}E${line.text}${ESC}F${CRLF}` : `${line.text}${CRLF}`;
    }
    out += FF;
  }
  return out;
}
