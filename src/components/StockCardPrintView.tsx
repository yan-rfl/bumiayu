'use client';

import React from 'react';

export interface StockCardUnit {
  id?: string;
  unit_name: string;
  conversion_qty: number;
  purchase_price?: number;
  price_grosir?: number;
}

export interface StockCardProduct {
  id: string;
  sku: string;
  name: string;
  category?: string;
  base_unit?: string;
  stock_base_unit?: number;
  units?: StockCardUnit[];
}

interface StockCardPrintViewProps {
  products: StockCardProduct[];
  printedBy?: string;
}

export default function StockCardPrintView({
  products,
  printedBy = 'Admin',
}: StockCardPrintViewProps) {
  const printTimestamp = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const todayShort = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const formatLargestUnitBreakdown = (stockBase: number, units: StockCardUnit[] = [], baseUnit = 'PCS') => {
    const sorted = [...units]
      .filter((u) => Number(u.conversion_qty) > 1)
      .sort((a, b) => Number(b.conversion_qty) - Number(a.conversion_qty));
    if (sorted.length === 0 || stockBase <= 0) return null;
    const largest = sorted[0];
    const conv = Number(largest.conversion_qty);
    const whole = Math.floor(stockBase / conv);
    const rem = stockBase % conv;
    if (whole === 0) return null;
    return rem > 0
      ? `${whole.toLocaleString('id-ID')} ${largest.unit_name} + ${rem.toLocaleString('id-ID')} ${baseUnit}`
      : `${whole.toLocaleString('id-ID')} ${largest.unit_name}`;
  };

  return (
    <div className="space-y-6 print:space-y-4 font-mono text-[11px] text-slate-900">
      {products.map((prod, idx) => {
        const currentStock = Number(prod.stock_base_unit || 0);
        const baseUnit = prod.base_unit || 'PCS';
        const unitsList = prod.units || [];
        const breakdown = formatLargestUnitBreakdown(currentStock, unitsList, baseUnit);
        const isLow = currentStock < 100;

        return (
          <div
            key={prod.id || idx}
            className="w-full max-w-4xl mx-auto bg-white text-black border border-slate-400 p-4 sm:p-5 shadow-xs print:shadow-none print:border-black break-inside-avoid"
            style={{ fontFamily: 'Courier New, Courier, monospace' }}
          >
            {/* Header Kartu Stok */}
            <div className="flex items-start justify-between border-b-2 border-black pb-2 mb-3">
              <div>
                <h2 className="text-sm font-black tracking-wider uppercase">
                  KARTU STOK BARANG
                </h2>
                <p className="text-[10px] font-bold text-slate-700">
                  BUMIAYU DISTRIBUTOR — KENDALI STOK FISIK GUDANG
                </p>
              </div>
              <div className="text-right text-[10px] space-y-0.5">
                <div>
                  Tgl Cetak: <strong>{printTimestamp}</strong>
                </div>
                <div>
                  Dicetak Oleh: <strong className="uppercase">{printedBy}</strong>
                </div>
                {products.length > 1 && (
                  <div className="text-slate-600">
                    Kartu {idx + 1} / {products.length}
                  </div>
                )}
              </div>
            </div>

            {/* Info Produk */}
            <div className="grid grid-cols-12 gap-3 mb-3 pb-2.5 border-b border-dashed border-slate-400 text-[11px]">
              <div className="col-span-7 space-y-1">
                <div className="flex">
                  <span className="w-28 text-slate-600 shrink-0">Kode SKU</span>
                  <span>
                    : <strong className="font-black text-xs">{prod.sku}</strong>
                  </span>
                </div>
                <div className="flex">
                  <span className="w-28 text-slate-600 shrink-0">Nama Barang</span>
                  <span>
                    : <strong className="font-black">{prod.name}</strong>
                  </span>
                </div>
                <div className="flex">
                  <span className="w-28 text-slate-600 shrink-0">Kategori</span>
                  <span>: {prod.category || 'Umum'}</span>
                </div>
                <div className="flex">
                  <span className="w-28 text-slate-600 shrink-0">Konversi Satuan</span>
                  <span>
                    :{' '}
                    {unitsList.length > 0
                      ? unitsList
                          .map((u) => `${u.unit_name} (${u.conversion_qty} ${baseUnit})`)
                          .join(' • ')
                      : `1 ${baseUnit}`}
                  </span>
                </div>
              </div>

              <div className="col-span-5 border border-black p-2.5 bg-slate-50 print:bg-white flex flex-col justify-between">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold uppercase text-slate-600">Stok Sistem</span>
                  <span
                    className={`px-1.5 py-0.5 border text-[9px] font-black uppercase ${
                      isLow ? 'border-black bg-slate-200' : 'border-black'
                    }`}
                  >
                    {isLow ? 'MENIPIS' : 'AMAN'}
                  </span>
                </div>
                <div className="text-lg font-black tracking-tight mt-1">
                  {currentStock.toLocaleString('id-ID')} {baseUnit}
                </div>
                {breakdown && (
                  <div className="text-[10px] font-semibold text-slate-700">
                    Setara: {breakdown}
                  </div>
                )}
              </div>
            </div>

            {/* Tabel Pencatatan Mutasi / Opname Fisik */}
            <table className="w-full border-collapse border border-black text-[10px]">
              <thead>
                <tr className="bg-slate-100 print:bg-slate-100 font-bold uppercase text-center">
                  <th className="border border-black py-1 px-1.5 w-8">No</th>
                  <th className="border border-black py-1 px-1.5 w-24">Tanggal</th>
                  <th className="border border-black py-1 px-2 text-left">
                    No. Dokumen / Keterangan
                  </th>
                  <th className="border border-black py-1 px-1.5 w-16">Masuk</th>
                  <th className="border border-black py-1 px-1.5 w-16">Keluar</th>
                  <th className="border border-black py-1 px-1.5 w-24">Sisa Stok</th>
                  <th className="border border-black py-1 px-1.5 w-16">Paraf</th>
                </tr>
              </thead>
              <tbody>
                {/* Baris Pertama: Saldo Sistem Saat Cetak */}
                <tr className="font-bold bg-slate-50/70 print:bg-white">
                  <td className="border border-black py-1 px-1.5 text-center">1</td>
                  <td className="border border-black py-1 px-1.5 text-center">{todayShort}</td>
                  <td className="border border-black py-1 px-2">
                    Saldo Sistem Saat Cetak
                  </td>
                  <td className="border border-black py-1 px-1.5 text-right">-</td>
                  <td className="border border-black py-1 px-1.5 text-right">-</td>
                  <td className="border border-black py-1 px-1.5 text-right">
                    {currentStock.toLocaleString('id-ID')} {baseUnit}
                  </td>
                  <td className="border border-black py-1 px-1.5"></td>
                </tr>

                {/* 8 Baris Kosong untuk Pencatatan Fisik Gudang */}
                {Array.from({ length: 8 }).map((_, rowIdx) => (
                  <tr key={rowIdx}>
                    <td className="border border-black h-6 px-1.5 text-center text-slate-400">
                      {rowIdx + 2}
                    </td>
                    <td className="border border-black h-6 px-1.5"></td>
                    <td className="border border-black h-6 px-2"></td>
                    <td className="border border-black h-6 px-1.5"></td>
                    <td className="border border-black h-6 px-1.5"></td>
                    <td className="border border-black h-6 px-1.5"></td>
                    <td className="border border-black h-6 px-1.5"></td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Footer Tanda Tangan Opname */}
            <div className="flex items-end justify-between mt-3 pt-2 text-[10px]">
              <div className="text-slate-600">
                * Catat setiap mutasi barang masuk/keluar atau hasil stok opname fisik.
              </div>
              <div className="text-center w-44">
                <p className="font-bold">Petugas Gudang / Pemeriksa</p>
                <div className="h-8"></div>
                <p className="border-t border-dotted border-black pt-0.5">
                  (..........................)
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
