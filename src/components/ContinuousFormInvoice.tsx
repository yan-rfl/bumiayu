'use client';

import React, { useState, useEffect } from 'react';
import { formatDateDDMMYYYY } from '@/lib/formatDate';

export function angkaTerbilang(num: number): string {
  const bilangan = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  const n = Math.floor(Math.abs(num));
  if (n === 0) return 'nol rupiah';

  function sebut(val: number): string {
    if (val < 12) return bilangan[val];
    if (val < 20) return sebut(val - 10) + ' belas';
    if (val < 100) return sebut(Math.floor(val / 10)) + ' puluh' + (val % 10 > 0 ? ' ' + sebut(val % 10) : '');
    if (val < 200) return 'seratus' + (val - 100 > 0 ? ' ' + sebut(val - 100) : '');
    if (val < 1000) return sebut(Math.floor(val / 100)) + ' ratus' + (val % 100 > 0 ? ' ' + sebut(val % 100) : '');
    if (val < 2000) return 'seribu' + (val - 1000 > 0 ? ' ' + sebut(val - 1000) : '');
    if (val < 1000000) return sebut(Math.floor(val / 1000)) + ' ribu' + (val % 1000 > 0 ? ' ' + sebut(val % 1000) : '');
    if (val < 1000000000) return sebut(Math.floor(val / 1000000)) + ' juta' + (val % 1000000 > 0 ? ' ' + sebut(val % 1000000) : '');
    if (val < 1000000000000) return sebut(Math.floor(val / 1000000000)) + ' miliar' + (val % 1000000000 > 0 ? ' ' + sebut(val % 1000000000) : '');
    return String(val);
  }

  return (sebut(n) + ' rupiah').trim();
}

export interface InvoiceItem {
  name: string;
  unit_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  sku?: string;
  discount_percent?: number;
}

export interface InvoiceTemplateOptions {
  documentTitle?: string;
  subHeaderCode?: string;
  departmentCode?: string;
  paperSize?: string;
  showItemSku?: boolean;
  showDiscountCol?: boolean;
  showItemNo?: boolean;
  termsNotes?: string;
  signerLeft?: string;
  signerRight?: string;
  itemsPerPage?: number;
  fontSize?: '9px' | '10px' | '11px' | '12px' | '13px';
  dotMatrixFont?: 'draft' | 'nlq_roman' | 'nlq_sans_serif';
  dotMatrixPitch?: '10cpi' | '12cpi';
}

export interface ContinuousFormInvoiceProps {
  invoiceNo?: string;
  orderNo?: string;
  isPurchase?: boolean;
  storeName?: string;
  storeAddress?: string;
  storeZone?: string;
  storePhone?: string;
  salesName?: string;
  orderDate?: string;
  dueDate?: string;
  items: InvoiceItem[];
  grandTotal: number;
  notes?: string;
  plyType?: 'PUTIH' | 'PINK' | 'KUNING';
  customTemplate?: InvoiceTemplateOptions;
}

export default function ContinuousFormInvoice({
  invoiceNo = 'INV-DRAFT',
  orderNo = 'SO-DRAFT',
  isPurchase = false,
  storeName = 'TOKO BAROKAH',
  storeAddress = 'Bumiayu, Brebes',
  storeZone = '',
  salesName = 'Admin',
  orderDate = '17/11/2026',
  dueDate = 'Tunai',
  items = [],
  grandTotal = 0,
  notes = '',
  plyType = 'PUTIH',
  customTemplate,
}: ContinuousFormInvoiceProps) {
  const [savedTemplate, setSavedTemplate] = useState<InvoiceTemplateOptions>({
    documentTitle: 'FAKTUR PENJUALAN',
    subHeaderCode: '168',
    departmentCode: 'UTM',
    showItemSku: true,
    showDiscountCol: true,
    showItemNo: true,
    termsNotes: '',
    signerLeft: 'Hormat Kami',
    signerRight: 'Penerima',
    itemsPerPage: 11, // Default 11 item agar muat 1 faktur
    fontSize: '11px',
  });

  useEffect(() => {
    const loadTemplate = () => {
      try {
        const saved = localStorage.getItem('bumiayu_invoice_template');
        if (saved) {
          setSavedTemplate((prev) => ({ ...prev, ...JSON.parse(saved) }));
        }
      } catch (e) {
        console.error('Failed to parse invoice template', e);
      }
    };
    loadTemplate();
    window.addEventListener('storage', loadTemplate);
    window.addEventListener('bumiayu_invoice_template_updated', loadTemplate);
    return () => {
      window.removeEventListener('storage', loadTemplate);
      window.removeEventListener('bumiayu_invoice_template_updated', loadTemplate);
    };
  }, []);

  // Gabungkan template tersimpan dengan live customTemplate jika ada
  const template = { ...savedTemplate, ...(customTemplate || {}) };

  // Urutkan item faktur secara A-Z berdasarkan nama item
  const sortedItems = [...items].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', undefined, { numeric: true })
  );

  const totalItemQty = sortedItems.reduce((sum, it) => sum + Number(it.quantity || 0), 0);
  const isCredit = dueDate !== 'Tunai' && !dueDate.toLowerCase().includes('tunai');

  // Format currency helper
  const fmt = (val: number) => Number(val || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const activeFontSize = template.fontSize || '11px';
  const isA4 = template.paperSize === 'continuous_a4';

  const cleanAddress = (storeAddress || '').trim();
  const cleanZone = (storeZone || '').trim();
  const fullStoreAddress = cleanZone && !cleanAddress.toLowerCase().includes(cleanZone.toLowerCase())
    ? `${cleanAddress} ${cleanZone}`.trim()
    : cleanAddress || cleanZone;

  // Auto-fit dinamis berdasarkan ukuran kertas (20,32 x 13,97 cm = 8" x 5.5"), ukuran font, panjang nama item, & tinggi footer
  const fsPx = parseInt(activeFontSize, 10) || 11;
  const lineH = fsPx * 1.25;
  const rowBaseH = lineH + 5; // py-0.5 + border/line-height aktual print
  const usableH = isA4 ? 950 : 395; // Kalibrasi tinggi efektif 13.97cm pada print preview Windows
  const fullHeaderH = 5 * lineH + 20;
  const simpleHeaderH = lineH + 14;
  const theadH = lineH + 10;

  const cleanNotes = notes ? notes.replace(/\[TOP:\d+\]\s*/g, '').trim() : '';
  const cleanTerms = template.termsNotes ? template.termsNotes.trim() : '';
  const extraFooterH =
    (cleanNotes.length > 0 ? lineH + 6 : 0) +
    (cleanTerms.length > 0 ? cleanTerms.split('\n').length * lineH + 10 : 0);
  // Tinggi footer aktual: tanda tangan + Terbilang (estimasi 2-3 baris) + kolom finansial kanan
  const footerH = 8 * lineH + 40 + extraFooterH;

  const capSingle = Math.max(rowBaseH * 3, usableH - fullHeaderH - theadH - footerH);
  const capFirstNoFooter = Math.max(rowBaseH * 4, usableH - fullHeaderH - theadH);
  const capMiddle = Math.max(rowBaseH * 4, usableH - simpleHeaderH - theadH);
  const capLastWithFooter = Math.max(rowBaseH * 3, usableH - simpleHeaderH - theadH - footerH);

  const getItemHeight = (it: InvoiceItem) => {
    const wrapThreshold = fsPx <= 9 ? 46 : fsPx === 10 ? 42 : fsPx === 11 ? 38 : fsPx === 12 ? 34 : 30;
    const extraLines = (it.name || '').length > wrapThreshold ? 1 : 0;
    return rowBaseH + extraLines * lineH;
  };

  const pages: { items: InvoiceItem[]; startIdx: number }[] = [];
  const totalItemsHeight = sortedItems.reduce((sum, it) => sum + getItemHeight(it), 0);

  if (sortedItems.length === 0 || totalItemsHeight <= capSingle) {
    pages.push({ items: [...sortedItems], startIdx: 0 });
  } else {
    let offset = 0;
    while (offset < sortedItems.length) {
      const cap = pages.length === 0 ? capFirstNoFooter : capMiddle;
      let usedH = 0;
      let end = offset;
      while (end < sortedItems.length) {
        const h = getItemHeight(sortedItems[end]);
        if (end > offset && usedH + h > cap) break;
        usedH += h;
        end++;
      }
      pages.push({ items: sortedItems.slice(offset, end), startIdx: offset });
      offset = end;
    }

    // Pastikan halaman terakhir cukup menampung footer; jika melebihi capLastWithFooter, pindahkan 1 item terakhir ke halaman baru agar halaman sebelumnya tetap penuh & halaman akhir muat footer
    const lastPage = pages[pages.length - 1];
    const lastUsedH = lastPage.items.reduce((sum, it) => sum + getItemHeight(it), 0);
    if (lastUsedH > capLastWithFooter && lastPage.items.length > 1) {
      const moveCount = lastPage.items.length >= 4 ? 2 : 1;
      const keepCount = lastPage.items.length - moveCount;
      const overflowItems = lastPage.items.slice(keepCount);
      const overflowStart = lastPage.startIdx + keepCount;
      lastPage.items = lastPage.items.slice(0, keepCount);
      pages.push({ items: overflowItems, startIdx: overflowStart });
    }
  }
  const totalPages = pages.length;

  return (
    <div className="space-y-6 print:space-y-0 font-mono">
      {pages.map((page, pageIdx) => {
        const pageItems = page.items;
        const isFirstPage = pageIdx === 0;
        const isLastPage = pageIdx === totalPages - 1;
        const pageStartIdx = page.startIdx;

        return (
          <div
            key={pageIdx}
            className={`w-full max-w-4xl mx-auto p-4 sm:p-6 bg-[#fafaf7] text-slate-900 border border-slate-300 shadow-xs print:shadow-none print:border-none print:max-w-none print:w-full print:bg-white print:text-black print:px-6 print:pt-8 print:pb-2 print:m-0 leading-tight flex flex-col justify-between invoice-print-force-black ${
              isA4 ? 'min-h-[10.5in] print:min-h-[10.5in]' : 'min-h-[5.0in] print:min-h-[4.75in]'
            }`}
            style={{
              fontFamily: "'Lucida Console', 'Consolas', 'Courier New', Courier, monospace",
              fontSize: activeFontSize,
              pageBreakAfter: isLastPage ? 'auto' : 'always',
              breakAfter: isLastPage ? 'auto' : 'page',
            }}
          >
            {/* ================================================================= */}
            {/* HEADER FAKTUR                                                     */}
            {/* ================================================================= */}
            {isFirstPage ? (
              // Halaman Pertama: Header Faktur Lengkap (Sesuai iPos 5)
              <div className="grid grid-cols-12 gap-2 pb-1.5 mb-1">
                {/* Kolom Kiri: Judul Dokumen & Sub-code */}
                <div className="col-span-4 flex flex-col justify-between">
                  <div>
                    <h1 className="font-bold tracking-wider uppercase text-black" style={{ fontSize: '130%' }}>
                      {template.documentTitle || 'FAKTUR PENJUALAN'}
                    </h1>
                    {template.subHeaderCode?.trim() && (
                      <div className="font-bold text-slate-700 tracking-wide mt-0.5">
                        {template.subHeaderCode}
                      </div>
                    )}
                  </div>
                </div>

                {/* Kolom Tengah: Info Transaksi & Toko (tanpa bold) */}
                <div className="col-span-5 space-y-0.5 font-normal">
                  <div className="flex">
                    <span className="w-24 text-slate-700">No Transaksi</span>
                    <span>: {invoiceNo}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 text-slate-700">Tanggal</span>
                    <span>: {formatDateDDMMYYYY(orderDate)}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 text-slate-700">Kode Sales</span>
                    <span>: {salesName}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 text-slate-700">{isPurchase ? 'Supplier' : 'Pelanggan'}</span>
                    <span className="uppercase">: {storeName}</span>
                  </div>
                </div>
                {/* Kolom Kanan: Dept, User & PPN (tanpa bold) */}
                <div className="col-span-3 text-right space-y-0.5 font-normal">
                  <div>Dept. : {template.departmentCode || 'UTM'}</div>
                  <div>User  : ADMIN</div>
                  <div>PPN   : Non</div>
                  {totalPages > 1 && (
                    <div className="text-slate-600 mt-1" style={{ fontSize: '90%' }}>
                      {pageIdx + 1}/{totalPages}
                    </div>
                  )}
                </div>

                {/* Baris Alamat Full-Width dari Kolom Tengah sampai Ujung Kanan (tanpa wrap & truncate) */}
                <div className="col-start-5 col-span-8 flex font-normal">
                  <span className="w-24 shrink-0 text-slate-700">Alamat</span>
                  <span className="whitespace-nowrap">: {fullStoreAddress}</span>
                </div>
              </div>
            ) : (
              // Halaman 2+: Header Simpel (Nama Pembeli & Halaman/Total Halaman)
              <div className="flex items-center justify-between pb-1 mb-1 border-b border-black font-normal">
                <span className="uppercase">{storeName}</span>
                <span>{pageIdx + 1}/{totalPages}</span>
              </div>
            )}

            {/* ================================================================= */}
            {/* TABEL RINCIAN PRODUK (Padat & Efisien, Muat 11+ Item)              */}
            {/* ================================================================= */}
            <div className="flex-1 mb-2">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-t border-b border-black font-bold">
                  {template.showItemNo && <th className="py-1 pr-2 text-center whitespace-nowrap">No.</th>}
                  {template.showItemSku && <th className="py-1 pr-2.5 whitespace-nowrap">Kode Item</th>}
                  <th className="py-1 pr-2 w-full">Nama Item</th>
                  <th className="py-1 px-2 text-right whitespace-nowrap">Jml Satuan</th>
                  <th className="py-1 px-2 text-right whitespace-nowrap">Harga</th>
                  {template.showDiscountCol && <th className="py-1 px-2 text-right whitespace-nowrap">Pot</th>}
                  <th className="py-1 pl-2 text-right whitespace-nowrap">Total</th>
                </tr>
              </thead>
              <tbody className="font-normal">
                {pageItems.map((it, itemIdx) => {
                  const globalIdx = pageStartIdx + itemIdx + 1;
                  const rawSubtotal = Number(it.quantity || 0) * Number(it.unit_price || 0);
                  const discountPct =
                    it.discount_percent !== undefined
                      ? it.discount_percent
                      : rawSubtotal > it.total_price && rawSubtotal > 0
                      ? Math.round(((rawSubtotal - it.total_price) / rawSubtotal) * 100)
                      : 0;

                  return (
                    <tr key={itemIdx} className="hover:bg-slate-100/50">
                      {template.showItemNo && (
                        <td className="py-0.5 pr-2.5 text-center align-top whitespace-nowrap">{globalIdx}</td>
                      )}
                      {template.showItemSku && (
                        <td className="py-0.5 pr-3 align-top font-mono uppercase whitespace-nowrap">
                          {it.sku || '-'}
                        </td>
                      )}
                      <td className="py-0.5 pr-3 align-top">
                        <span>{it.name}</span>
                      </td>
                      <td className="py-0.5 px-3 text-right align-top whitespace-nowrap">
                        {Number(it.quantity || 0).toLocaleString('id-ID', { minimumFractionDigits: 2 })}{' '}
                        <span>{it.unit_name}</span>
                      </td>
                      <td className="py-0.5 px-3 text-right align-top whitespace-nowrap">
                        {fmt(it.unit_price)}
                      </td>
                      {template.showDiscountCol && (
                        <td className="py-0.5 px-3 text-right align-top whitespace-nowrap">
                          {discountPct > 0 ? `${discountPct}%` : '0,00'}
                        </td>
                      )}
                      <td className="py-0.5 pl-3 text-right align-top whitespace-nowrap">
                        {fmt(it.total_price)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>

            {/* ================================================================= */}
            {/* FOOTER FAKTUR (Hanya Tampil di Halaman Terakhir)                  */}
            {/* ================================================================= */}
            {isLastPage && (
            <div className="mt-auto pt-1.5 border-t border-black space-y-1.5 font-normal" style={{ fontSize: '95%' }}>
                <div className="grid grid-cols-12 gap-3">
                  {/* Kolom 1 (Kiri): Keterangan, Tanda Tangan & Terbilang */}
                  <div className="col-span-4 pr-2 flex flex-col justify-between">
                    <div>
                      {/* Catatan / Keterangan: Hanya render jika tidak kosong */}
                      {notes && notes.replace(/\[TOP:\d+\]\s*/g, '').trim().length > 0 && (
                        <div className="mb-1">
                          <span>Keterangan : {notes.replace(/\[TOP:\d+\]\s*/g, '').trim()}</span>
                        </div>
                      )}

                      {/* Syarat & Ketentuan dari template: Hanya render jika tidak kosong */}
                      {template.termsNotes && template.termsNotes.trim().length > 0 && (
                        <div className="mb-1 text-slate-700 whitespace-pre-line leading-relaxed" style={{ fontSize: '90%' }}>
                          <span>Syarat &amp; Ketentuan:</span>
                          <br />
                          {template.termsNotes.trim()}
                        </div>
                      )}
                    </div>

                    {/* Tanda Tangan: 2 Kolom ringkas agar ada jarak ke kolom tengah */}
                    <div className="grid grid-cols-2 gap-3 max-w-[230px] text-center pt-1">
                      <div>
                        <p>{template.signerLeft || 'Hormat Kami'}</p>
                        <div className="h-8 sm:h-9"></div>
                        <p>(.............)</p>
                      </div>
                      <div>
                        <p>{template.signerRight || 'Penerima'}</p>
                        <div className="h-8 sm:h-9"></div>
                        <p>(.............)</p>
                      </div>
                    </div>

                    {/* Terbilang Huruf Rupiah */}
                    <div className="pt-1 italic text-slate-800" style={{ fontSize: '90%' }}>
                      <span>Terbilang : </span>
                      <span className="capitalize">{angkaTerbilang(grandTotal)}</span>
                    </div>
                  </div>

                  {/* Kolom 2 (Tengah): Detail Potongan & Pajak */}
                  <div className="col-span-4 space-y-0.5 text-right pr-3 border-r border-dashed border-slate-300">
                    <div className="flex justify-between whitespace-nowrap gap-2">
                      <span className="text-slate-600">Jml Item :</span>
                      <span>{Number(totalItemQty).toLocaleString('id-ID', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between whitespace-nowrap gap-2">
                      <span className="text-slate-600">Potongan :</span>
                      <span>0,00 % &nbsp; 0,00</span>
                    </div>
                    <div className="flex justify-between whitespace-nowrap gap-2">
                      <span className="text-slate-600">Pajak :</span>
                      <span>0,00 % &nbsp; 0,00</span>
                    </div>
                    <div className="flex justify-between whitespace-nowrap gap-2">
                      <span className="text-slate-600">Biaya Lain :</span>
                      <span>0,00</span>
                    </div>
                    <div className="flex justify-between whitespace-nowrap gap-2 pt-0.5 border-t border-dashed border-slate-300">
                      <span className="text-slate-600">Tanggal Jt :</span>
                      <span>{dueDate}</span>
                    </div>
                  </div>

                  {/* Kolom 3 (Kanan): Ringkasan Finansial & Total Akhir */}
                  <div className="col-span-4 space-y-0.5 text-right pl-2">
                    <div className="flex justify-between whitespace-nowrap gap-2">
                      <span className="text-slate-600">Sub Total :</span>
                      <span>{fmt(grandTotal)}</span>
                    </div>
                    <div className="flex justify-between whitespace-nowrap gap-2" style={{ fontSize: '105%' }}>
                      <span>Total Akhir :</span>
                      <span>{fmt(grandTotal)}</span>
                    </div>
                    <div className="flex justify-between whitespace-nowrap gap-2 text-slate-500">
                      <span>DP PO :</span>
                      <span>0,00</span>
                    </div>
                    <div className="flex justify-between whitespace-nowrap gap-2">
                      <span className="text-slate-600">Tunai :</span>
                      <span>{isCredit ? '0,00' : fmt(grandTotal)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
