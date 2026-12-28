'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Plus, Trash2, Search, ChevronDown, Package, Check } from 'lucide-react';
import { formatMultiUnitStock } from '@/lib/formatStock';
import { fuzzyFilterAndSort } from '@/lib/fuzzySearch';

export interface TransactionItemRow {
  id?: string; // id item jika dalam mode edit pesanan lama
  product_id: string;
  product_unit_id?: string;
  sku?: string;
  product_name: string;
  unit_name: string;
  quantity: number;
  conversion_qty: number;
  unit_price: number;
  discount_percent?: number; // Persentase diskon per baris (0 - 100%)
  total_price: number;
}

interface TransactionItemsTableProps {
  items: TransactionItemRow[];
  inventoryProducts: any[];
  type: 'PURCHASE' | 'SALE';
  onChange: (items: TransactionItemRow[]) => void;
  disabled?: boolean;
  allowZeroQty?: boolean;
}

/** Input angka/desimal yang mengizinkan pengosongan sementara & ketik desimal dengan mulus */
function QtyInput({
  value,
  min,
  step,
  disabled,
  onChange,
  inputRef,
  className,
}: {
  value: number;
  min: number;
  step?: string;
  disabled?: boolean;
  onChange: (val: number) => void;
  inputRef?: (el: HTMLInputElement | null) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  return (
    <input
      ref={inputRef}
      type="number"
      step={step}
      min={min}
      value={draft}
      disabled={disabled}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '' || raw.endsWith('.')) return;
        const num = Number(raw);
        if (!Number.isNaN(num) && num >= min) {
          onChange(num);
        }
      }}
      onBlur={() => {
        setFocused(false);
        const num = Number(draft);
        if (draft.trim() === '' || Number.isNaN(num) || num < min) {
          setDraft(String(min));
          onChange(min);
        } else {
          setDraft(String(num));
          onChange(num);
        }
      }}
      className={
        className ||
        'w-16 px-2 py-1 text-xs font-extrabold text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500'
      }
    />
  );
}

export default function TransactionItemsTable({
  items,
  inventoryProducts,
  type,
  onChange,
  disabled = false,
  allowZeroQty = false,
}: TransactionItemsTableProps) {
  // Quick Search state untuk menambah baris produk
  const [searchQuery, setSearchQuery] = useState('');
  const [openSearchPos, setOpenSearchPos] = useState<'top' | 'bottom' | null>(null);
  const topSearchRef = useRef<HTMLDivElement>(null);
  const bottomSearchRef = useRef<HTMLDivElement>(null);
  const qtyInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const pendingFocusIdx = useRef<number | null>(null);

  useEffect(() => {
    if (pendingFocusIdx.current !== null) {
      const targetIdx = pendingFocusIdx.current;
      pendingFocusIdx.current = null;
      requestAnimationFrame(() => {
        const el = qtyInputRefs.current[targetIdx];
        if (el) {
          el.focus();
          el.select();
        }
      });
    }
  }, [items.length]);

  // Filter & urutkan produk A-Z berdasarkan Nama, tampilkan seluruh item saat dropdown dibuka
  const searchResults = useMemo(() => {
    const sorted = [...inventoryProducts].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', undefined, { numeric: true })
    );
    if (!searchQuery.trim()) return sorted;
    return fuzzyFilterAndSort(sorted, searchQuery, (p) => [p.sku, p.name, p.category]);
  }, [inventoryProducts, searchQuery]);

  // Click outside listener untuk search dropdown atas & bawah
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTop = topSearchRef.current?.contains(target);
      const inBottom = bottomSearchRef.current?.contains(target);
      if (!inTop && !inBottom) {
        setOpenSearchPos(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Tambah produk ke tabel (jika tidak klik tombol + [Satuan], otomatis masuk dengan satuan terkecil)
  const handleAddProduct = (prod: any, selectedUnit?: any) => {
    const units = prod.units || [];
    const sortedAsc = [...units].sort(
      (a: any, b: any) => (Number(a.conversion_qty) || 1) - (Number(b.conversion_qty) || 1)
    );
    const defaultUnit = selectedUnit || sortedAsc[0] || {
      unit_name: 'PCS',
      conversion_qty: 1,
      purchase_price: 0,
      price_grosir: 0,
    };

    const convQty = Number(defaultUnit.conversion_qty) || 1;
    const defaultPrice = type === 'PURCHASE'
      ? Number(defaultUnit.purchase_price || 60000)
      : Number(defaultUnit.price_grosir || defaultUnit.price_ecer || 72000);

    const newRow: TransactionItemRow = {
      product_id: prod.id,
      product_unit_id: defaultUnit.id || '',
      sku: prod.sku || '',
      product_name: prod.name,
      unit_name: defaultUnit.unit_name,
      quantity: 1,
      conversion_qty: convQty,
      unit_price: defaultPrice,
      discount_percent: 0,
      total_price: defaultPrice * 1,
    };

    pendingFocusIdx.current = items.length;
    onChange([...items, newRow]);
    setSearchQuery('');
    setOpenSearchPos(null);
  };

  // Hapus baris dari tabel
  const handleRemoveRow = (index: number) => {
    const updated = items.filter((_, i) => i !== index);
    onChange(updated);
  };

  // Helper hitung subtotal baris setelah diskon (dukung 2 desimal)
  const calcRowSubtotal = (qty: number, price: number, discountPct: number = 0) => {
    const gross = qty * price;
    const factor = Math.max(0, 1 - (discountPct || 0) / 100);
    return Math.round(gross * factor * 100) / 100;
  };

  // Ubah produk pada baris tertentu
  const handleChangeProduct = (index: number, newProdId: string) => {
    const prod = inventoryProducts.find((p) => p.id === newProdId);
    if (!prod) return;

    const units = prod.units || [];
    const defaultUnit = units.find((u: any) => u.unit_name === 'KTN') || units[0] || {
      unit_name: 'KTN',
      conversion_qty: 24,
      purchase_price: 60000,
      price_grosir: 72000,
    };

    const convQty = Number(defaultUnit.conversion_qty) || 1;
    const defaultPrice = type === 'PURCHASE'
      ? Number(defaultUnit.purchase_price || 60000)
      : Number(defaultUnit.price_grosir || defaultUnit.price_ecer || 72000);

    const updated = [...items];
    const currentQty = updated[index].quantity || 1;
    const currentDisc = updated[index].discount_percent || 0;
    updated[index] = {
      ...updated[index],
      product_id: prod.id,
      product_unit_id: defaultUnit.id || '',
      sku: prod.sku || '',
      product_name: prod.name,
      unit_name: defaultUnit.unit_name,
      conversion_qty: convQty,
      unit_price: defaultPrice,
      total_price: calcRowSubtotal(currentQty, defaultPrice, currentDisc),
    };
    onChange(updated);
  };

  // Ubah Satuan pada baris tertentu
  const handleChangeUnit = (index: number, newUnitName: string) => {
    const row = items[index];
    const prod = inventoryProducts.find((p) => p.id === row.product_id);
    const units = prod?.units || [];
    const unitObj = units.find((u: any) => u.unit_name === newUnitName);

    const convQty = unitObj ? Number(unitObj.conversion_qty) || 1 : (newUnitName === 'KTN' ? 24 : newUnitName === 'BD' ? 3 : 1);
    const autoPrice = unitObj
      ? (type === 'PURCHASE' ? Number(unitObj.purchase_price || 0) : Number(unitObj.price_grosir || unitObj.price_ecer || 0))
      : row.unit_price;

    const updated = [...items];
    const currentDisc = updated[index].discount_percent || 0;
    const finalPrice = autoPrice > 0 ? autoPrice : updated[index].unit_price;
    updated[index] = {
      ...updated[index],
      unit_name: newUnitName,
      product_unit_id: unitObj?.id || updated[index].product_unit_id,
      conversion_qty: convQty,
      unit_price: finalPrice,
      total_price: calcRowSubtotal(updated[index].quantity, finalPrice, currentDisc),
    };
    onChange(updated);
  };

  // Ubah Quantity (izinkan 0 saat mode edit/retur)
  const handleChangeQty = (index: number, newQty: number) => {
    const minQty = allowZeroQty ? 0 : 1;
    const parsed = Number.isNaN(newQty) ? minQty : newQty;
    const q = Math.max(minQty, parsed);
    const updated = [...items];
    const currentDisc = updated[index].discount_percent || 0;
    updated[index] = {
      ...updated[index],
      quantity: q,
      total_price: calcRowSubtotal(q, updated[index].unit_price, currentDisc),
    };
    onChange(updated);
  };

  // Ubah Harga Satuan (otomatis perbarui Subtotal)
  const handleChangePrice = (index: number, newPrice: number) => {
    const p = Math.max(0, newPrice || 0);
    const updated = [...items];
    const currentDisc = updated[index].discount_percent || 0;
    updated[index] = {
      ...updated[index],
      unit_price: p,
      total_price: calcRowSubtotal(updated[index].quantity, p, currentDisc),
    };
    onChange(updated);
  };

  // Ubah Total Beli / Subtotal (khusus Pembelian: otomatis hitung ulang Harga Pokok per satuan)
  const handleChangeSubtotal = (index: number, newSubtotal: number) => {
    const sub = Math.max(0, newSubtotal || 0);
    const updated = [...items];
    const row = updated[index];
    const qty = Number(row.quantity || 0);
    const currentDisc = row.discount_percent || 0;
    const factor = Math.max(0.0001, 1 - currentDisc / 100);
    const newUnitPrice = qty > 0 ? Math.round((sub / (qty * factor)) * 100) / 100 : row.unit_price;
    updated[index] = {
      ...row,
      unit_price: newUnitPrice,
      total_price: sub,
    };
    onChange(updated);
  };

  // Ubah Diskon (%)
  const handleChangeDiscount = (index: number, newDiscount: number) => {
    const d = Math.min(100, Math.max(0, newDiscount || 0));
    const updated = [...items];
    updated[index] = {
      ...updated[index],
      discount_percent: d,
      total_price: calcRowSubtotal(updated[index].quantity, updated[index].unit_price, d),
    };
    onChange(updated);
  };

  // Hitung Grand Total
  const grandTotal = useMemo(() => {
    return items.reduce((sum, it) => sum + Number(it.total_price || 0), 0);
  }, [items]);

  const totalPcs = useMemo(() => {
    return items.reduce((sum, it) => sum + (Number(it.quantity || 0) * (Number(it.conversion_qty) || 1)), 0);
  }, [items]);

  const renderSearchBar = (position: 'top' | 'bottom') => {
    const isOpen = openSearchPos === position;
    return (
      <div ref={position === 'top' ? topSearchRef : bottomSearchRef} className="relative">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setOpenSearchPos(position)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setOpenSearchPos(position);
              }}
              placeholder={
                position === 'bottom'
                  ? 'Tambah produk lagi dari sini (cari ID SKU atau Nama Produk)...'
                  : 'Cari ID Produk (SKU) atau Nama Produk untuk ditambahkan ke tabel...'
              }
              className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Autocomplete Dropdown */}
        {isOpen && (
          <div
            className={`absolute left-0 right-0 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 animate-in fade-in zoom-in-95 duration-100 p-1 ${
              position === 'bottom' ? 'bottom-full mb-1.5' : 'top-full mt-1'
            }`}
          >
            {searchResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 italic">
                Produk dengan SKU/Nama "{searchQuery}" tidak ditemukan.
              </div>
            ) : (
              searchResults.map((prod) => (
                <div
                  key={prod.id}
                  onClick={() => handleAddProduct(prod)}
                  className="p-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer transition-colors flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Package className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="font-extrabold text-slate-900 dark:text-slate-100 truncate">
                        {prod.name}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">{prod.sku}</span>
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 text-xs font-extrabold rounded-full border shadow-2xs shrink-0 font-mono tracking-tight ${
                        (prod.stock_base_unit || 0) > 0
                          ? 'bg-amber-200 text-amber-950 border-amber-400 dark:bg-amber-500/25 dark:text-amber-200 dark:border-amber-500/50'
                          : 'bg-rose-600 text-white border-rose-700 dark:bg-rose-600 dark:text-white dark:border-rose-500'
                      }`}
                    >
                      Stok: {formatMultiUnitStock(prod.stock_base_unit || 0, prod.units, prod.base_unit)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 flex-wrap justify-end">
                    {(prod.units && prod.units.length > 0) ? (
                      [...prod.units]
                        .sort((a: any, b: any) => (Number(a.conversion_qty) || 1) - (Number(b.conversion_qty) || 1))
                        .map((u: any) => (
                          <button
                            key={u.id || u.unit_name}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddProduct(prod, u);
                            }}
                            className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 shadow-2xs cursor-pointer"
                          >
                            + {u.unit_name}
                          </button>
                        ))
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddProduct(prod);
                        }}
                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 shadow-2xs cursor-pointer"
                      >
                        + Tambah
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Tabel Rincian Produk (Sesuai Poin 1.b) */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-3 text-center w-10">No.</th>
                <th className="py-2.5 px-3 text-center w-12">Aksi</th>
                <th className="py-2.5 px-3 min-w-[120px]">ID Produk (SKU)</th>
                <th className="py-2.5 px-3 min-w-[200px]">Nama Produk</th>
                <th className="py-2.5 px-3 min-w-[170px] text-center">Quantity & Satuan</th>
                <th className="py-2.5 px-3 min-w-[130px] text-right">
                  {type === 'PURCHASE' ? 'Harga Pokok (Rp)' : 'Harga Jual (Rp)'}
                </th>
                <th className="py-2.5 px-3 min-w-[100px] text-center">Diskon (%)</th>
                <th className="py-2.5 px-3 min-w-[130px] text-right">Subtotal (Rp)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-400 italic">
                    Belum ada baris produk. Gunakan pencarian di bawah untuk menambahkan produk ke tabel.
                  </td>
                </tr>
              ) : (
                items.map((row, idx) => {
                  const currentProd = inventoryProducts.find((p) => p.id === row.product_id);
                  const availableUnits = currentProd?.units || [
                    { unit_name: row.unit_name || 'KTN', conversion_qty: row.conversion_qty || 24 },
                  ];

                  return (
                    <tr
                      key={row.id || `${row.product_id}-${idx}`}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors"
                    >
                      {/* Nomor Baris */}
                      <td className="py-2 px-3 text-center align-middle font-mono font-bold text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>

                      {/* Tombol Hapus Baris */}
                      <td className="py-2 px-3 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          disabled={disabled}
                          title="Hapus baris ini"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>

                      {/* ID Produk (SKU) - Searchable / Selectable */}
                      <td className="py-2 px-3 align-middle">
                        <select
                          value={row.product_id}
                          onChange={(e) => handleChangeProduct(idx, e.target.value)}
                          disabled={disabled}
                          className="w-full text-xs font-mono font-extrabold text-emerald-700 dark:text-emerald-400 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                        >
                          {inventoryProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.sku}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Nama Produk - Editable dropdown */}
                      <td className="py-2 px-3 align-middle">
                        <select
                          value={row.product_id}
                          onChange={(e) => handleChangeProduct(idx, e.target.value)}
                          disabled={disabled}
                          className="w-full text-xs font-bold text-slate-900 dark:text-slate-100 bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-emerald-500 rounded-lg p-1 cursor-pointer truncate"
                        >
                          {inventoryProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Quantity & Pilihan Satuan (Poin 1.b) */}
                      <td className="py-2 px-3 align-middle">
                        <div className="flex items-center justify-center gap-1.5">
                          <QtyInput
                            value={row.quantity}
                            min={allowZeroQty ? 0 : 1}
                            disabled={disabled}
                            inputRef={(el) => {
                              qtyInputRefs.current[idx] = el;
                            }}
                            onChange={(val) => handleChangeQty(idx, val)}
                          />

                          <div className="relative">
                            <select
                              value={row.unit_name}
                              onChange={(e) => handleChangeUnit(idx, e.target.value)}
                              disabled={disabled}
                              className="appearance-none pl-2.5 pr-6 py-1 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                            >
                              {availableUnits.map((u: any, uIdx: number) => (
                                <option key={u.id || uIdx} value={u.unit_name}>
                                  {u.unit_name} ({u.conversion_qty} pcs)
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          </div>
                        </div>
                      </td>

                      {/* Harga Satuan (Editable & mendukung desimal) */}
                      <td className="py-2 px-3 text-right align-middle">
                        <QtyInput
                          value={row.unit_price}
                          min={0}
                          step="any"
                          disabled={disabled}
                          onChange={(val) => handleChangePrice(idx, val)}
                          className="w-28 px-2.5 py-1 text-xs font-bold text-right rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      </td>

                      {/* Diskon (%) - (Poin 5: Persenan diskon per baris) */}
                      <td className="py-2 px-3 text-center align-middle">
                        <div className="flex items-center justify-center gap-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={row.discount_percent ?? 0}
                            onChange={(e) => handleChangeDiscount(idx, Number(e.target.value))}
                            disabled={disabled}
                            placeholder="0"
                            className="w-16 px-1.5 py-1 text-xs font-extrabold text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                          <span className="text-[11px] font-bold text-slate-400">%</span>
                        </div>
                      </td>

                      {/* Subtotal (Editable dua arah untuk PURCHASE, tampil teks untuk SALE) */}
                      <td className="py-2 px-3 text-right align-middle font-extrabold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {type === 'PURCHASE' ? (
                          <QtyInput
                            value={row.total_price}
                            min={0}
                            step="any"
                            disabled={disabled}
                            onChange={(val) => handleChangeSubtotal(idx, val)}
                            className="w-32 px-2.5 py-1 text-xs font-extrabold text-right rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        ) : (
                          <div>Rp {Number(row.total_price || 0).toLocaleString('id-ID')}</div>
                        )}
                        {Number(row.discount_percent || 0) > 0 && (
                          <div className="text-[10px] text-rose-500 font-bold mt-0.5">
                            Hemat Rp {(row.quantity * row.unit_price - row.total_price).toLocaleString('id-ID')} ({row.discount_percent}%)
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Footer Table (Poin 1.c: Total dari pesanan) */}
            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-950 border-t-2 border-slate-200 dark:border-slate-800 font-bold text-xs">
                <td colSpan={4} className="py-3 px-4 text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-2">
                    <span>Total Barang: <strong className="text-slate-900 dark:text-slate-100">{items.length} Macam</strong></span>
                    <span>•</span>
                    <span>Akumulasi: <strong className="text-slate-900 dark:text-slate-100">{totalPcs.toLocaleString('id-ID')} PCS</strong></span>
                  </div>
                </td>
                <td colSpan={3} className="py-3 px-3 text-right text-slate-700 dark:text-slate-300 uppercase tracking-wider font-extrabold text-[11px]">
                  Total {type === 'PURCHASE' ? 'Pembelian' : 'Penjualan'}:
                </td>
                <td className="py-3 px-4 text-right text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  Rp {grandTotal.toLocaleString('id-ID')}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Search Input Bar Bawah (selalu tersedia di bawah tabel, baik saat kosong maupun banyak item) */}
      {!disabled && renderSearchBar('bottom')}
    </div>
  );
}
