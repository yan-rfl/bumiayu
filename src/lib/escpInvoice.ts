import { formatDateDDMMYYYY } from '@/lib/formatDate';
import { angkaTerbilang, ContinuousFormInvoiceProps, InvoiceItem } from '@/components/ContinuousFormInvoice';

// Paperline CF K3 W PRS (9.5 x 11" dibagi 2 = 9.5 x 5.5", area cetak bersih 20.32 x 13.97 cm):
// - 12 CPI (ESC M) pada lebar 8.0" = 96 karakter, pakai 92 kolom agar ada margin kiri/kanan dari lubang traktor
// - 6 LPI (ESC 2) pada tinggi 5.5" = tepat 33 baris per lembar (ESC C 33)
export const ESCP_COLS = 92;
export const ESCP_LINES_PER_PAGE = 33;

const ESC = '\x1B';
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

function formatItemRow(idx: number, it: InvoiceItem): string {
  // Total = 92 kolom:
  // No(3) + ' '(1) + Kode(10) + ' '(1) + Nama(30) + ' '(1) + JmlSat(11) + ' '(1) + Harga(12) + ' '(1) + Pot(6) + ' '(1) + Total(14) = 92
  const noCol = padLeft(String(idx), 3);
  const skuCol = padRight((it.sku || '-').toUpperCase(), 10);
  const nameCol = padRight(it.name || '', 30);
  const qtyStr = Number(it.quantity || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const jmlSatCol = padLeft(`${qtyStr} ${it.unit_name || ''}`.trim(), 11);
  const hargaCol = padLeft(fmtNum(it.unit_price), 12);

  const rawSub = Number(it.quantity || 0) * Number(it.unit_price || 0);
  const discPct =
    it.discount_percent !== undefined
      ? it.discount_percent
      : rawSub > it.total_price && rawSub > 0
      ? Math.round(((rawSub - it.total_price) / rawSub) * 100)
      : 0;
  const potCol = padLeft(discPct > 0 ? `${discPct}%` : '0,00', 6);
  const totalCol = padLeft(fmtNum(it.total_price), 14);

  return `${noCol} ${skuCol} ${nameCol} ${jmlSatCol} ${hargaCol} ${potCol} ${totalCol}`;
}

function buildFirstPageHeader(props: ContinuousFormInvoiceProps): EscpLine[] {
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

  const left1 = padRight(title, 26);
  const mid1 = padRight(`No Transaksi : ${props.invoiceNo || '-'}`, 48);
  const right1 = padLeft(`Dept. : ${dept}`, 18);

  const left2 = padRight(subCode, 26);
  const mid2 = padRight(`Tanggal      : ${formatDateDDMMYYYY(props.orderDate || '')}`, 48);
  const right2 = padLeft('User  : ADMIN', 18);

  const left3 = padRight('', 26);
  const mid3 = padRight(`Kode Sales   : ${props.salesName || 'Admin'}`, 48);
  const right3 = padLeft('PPN   : Non', 18);

  const mid4 = padRight(`Pelanggan    : ${(props.storeName || '').toUpperCase()}`, 66);
  const mid5 = padRight(`Alamat       : ${fullAddr}`, 66);

  return [
    { text: `${left1}${mid1}${right1}`, bold: true },
    { text: `${left2}${mid2}${right2}` },
    { text: `${left3}${mid3}${right3}` },
    { text: `${' '.repeat(26)}${mid4}` },
    { text: `${' '.repeat(26)}${mid5}` },
  ];
}

function buildTableHeader(): EscpLine[] {
  const sep = '-'.repeat(ESCP_COLS);
  const hdr =
    padLeft('No.', 3) +
    ' ' +
    padRight('Kode Item', 10) +
    ' ' +
    padRight('Nama Item', 30) +
    ' ' +
    padLeft('Jml Satuan', 11) +
    ' ' +
    padLeft('Harga', 12) +
    ' ' +
    padLeft('Pot', 6) +
    ' ' +
    padLeft('Total', 14);
  return [{ text: sep }, { text: hdr, bold: true }, { text: sep }];
}

function buildFooter(props: ContinuousFormInvoiceProps, sortedItems: InvoiceItem[]): EscpLine[] {
  const tpl = props.customTemplate || {};
  const signerLeft = tpl.signerLeft || 'Hormat Kami';
  const signerRight = tpl.signerRight || 'Penerima';
  const totalQty = sortedItems.reduce((s, it) => s + Number(it.quantity || 0), 0);
  const dueDate = props.dueDate || 'Tunai';
  const isCredit = dueDate !== 'Tunai' && !dueDate.toLowerCase().includes('tunai');
  const grandTotal = Number(props.grandTotal || 0);
  const terbilangLines = wrapText(`Terbilang : ${angkaTerbilang(grandTotal)}`, 34);

  const cleanNotes = (props.notes || '').replace(/\[TOP:\d+\]\s*/g, '').trim();
  const lines: EscpLine[] = [{ text: '-'.repeat(ESCP_COLS) }];

  if (cleanNotes) {
    lines.push({ text: `Keterangan : ${cleanNotes.slice(0, ESCP_COLS - 13)}` });
  }

  // 3 kolom footer (34 + 2 + 27 + 2 + 27 = 92)
  const leftRows = [
    `${padRight(signerLeft, 16)}  ${padRight(signerRight, 16)}`,
    '',
    '',
    '(..............)  (..............)',
    ...terbilangLines,
  ];

  const qtyStr = totalQty.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const midRows = [
    `${padRight('Jml Item :', 12)}${padLeft(qtyStr, 15)}`,
    `${padRight('Potongan :', 12)}${padLeft('0,00 %   0,00', 15)}`,
    `${padRight('Pajak    :', 12)}${padLeft('0,00 %   0,00', 15)}`,
    `${padRight('Biaya Ln :', 12)}${padLeft('0,00', 15)}`,
    `${padRight('Tgl Jt   :', 12)}${padLeft(dueDate, 15)}`,
  ];

  const rightRows = [
    `${padRight('Sub Total   :', 13)}${padLeft(fmtNum(grandTotal), 14)}`,
    `${padRight('Total Akhir :', 13)}${padLeft(fmtNum(grandTotal), 14)}`,
    `${padRight('DP PO       :', 13)}${padLeft('0,00', 14)}`,
    `${padRight('Tunai       :', 13)}${padLeft(isCredit ? '0,00' : fmtNum(grandTotal), 14)}`,
  ];

  const rowCount = Math.max(leftRows.length, midRows.length, rightRows.length);
  for (let i = 0; i < rowCount; i++) {
    const l = padRight(leftRows[i] || '', 34);
    const m = padRight(midRows[i] || '', 27);
    const r = padRight(rightRows[i] || '', 27);
    lines.push({ text: `${l}  ${m}  ${r}`, bold: i === 1 });
  }

  return lines;
}

/**
 * Bangun halaman-halaman ESC/P tepat 33 baris x 92 kolom per lembar (5.5" x 8.0").
 */
export function buildEscpPages(props: ContinuousFormInvoiceProps): EscpLine[][] {
  const sortedItems = [...(props.items || [])].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', undefined, { numeric: true })
  );

  const firstHeader = buildFirstPageHeader(props);
  const tableHeader = buildTableHeader();
  const footer = buildFooter(props, sortedItems);

  const capSingle = ESCP_LINES_PER_PAGE - firstHeader.length - tableHeader.length - footer.length;
  const capFirstNoFooter = ESCP_LINES_PER_PAGE - firstHeader.length - tableHeader.length;
  const capMiddle = ESCP_LINES_PER_PAGE - 2 - tableHeader.length; // 2 baris untuk header simpel + pemisah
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
        text: `${padRight(storeUpper, ESCP_COLS - pageLabel.length)}${pageLabel}`,
      });
    }

    pageLines.push(...tableHeader);
    chunk.items.forEach((it, idx) => {
      pageLines.push({ text: formatItemRow(chunk.startIdx + idx + 1, it) });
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
  // Reset printer, set 6 LPI, panjang halaman 33 baris (5.5"), pitch 12 CPI (ESC M), Draft mode
  const initSeq = `${ESC}@${ESC}2${ESC}C${String.fromCharCode(ESCP_LINES_PER_PAGE)}${ESC}M`;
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
