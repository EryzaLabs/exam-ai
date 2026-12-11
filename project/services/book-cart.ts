import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type BookSku = 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';

export interface BookCartItem {
  sku: BookSku;
  quantity: number;
}

const STORAGE_KEY = 'astra_book_cart_v1';
let memoryCart: BookCartItem[] = [];
const listeners = new Set<(items: BookCartItem[]) => void>();

function notify() {
  const snapshot = memoryCart.map((i) => ({ ...i }));
  listeners.forEach((cb) => cb(snapshot));
}

async function persist(items: BookCartItem[]) {
  memoryCart = items;
  notify();
  try {
    const raw = JSON.stringify(items);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, raw);
    } else {
      await AsyncStorage.setItem(STORAGE_KEY, raw);
    }
  } catch {}
}

async function hydrate(): Promise<BookCartItem[]> {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } else {
      raw = await AsyncStorage.getItem(STORAGE_KEY);
    }
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryCart = parsed.filter(
          (i) =>
            (i?.sku === 'ASTRA-PRINCIPAL-EN' || i?.sku === 'ASTRA-PRINCIPAL-HI') &&
            Number(i?.quantity) > 0
        );
      }
    }
  } catch {}
  return memoryCart.map((i) => ({ ...i }));
}

export async function addBookToCart(sku: BookSku, delta = 1) {
  await hydrate();
  const existing = memoryCart.find((i) => i.sku === sku);
  let next: BookCartItem[];
  if (existing) {
    next = memoryCart
      .map((i) => (i.sku === sku ? { ...i, quantity: Math.min(20, Math.max(1, i.quantity + delta)) } : i));
  } else {
    next = [...memoryCart, { sku, quantity: Math.min(20, Math.max(1, delta)) }];
  }
  await persist(next);
}

export async function setBookCartQuantity(sku: BookSku, quantity: number) {
  await hydrate();
  const clean = Math.trunc(quantity);
  const next =
    clean <= 0
      ? memoryCart.filter((i) => i.sku !== sku)
      : memoryCart.some((i) => i.sku === sku)
      ? memoryCart.map((i) => (i.sku === sku ? { ...i, quantity: Math.min(20, clean) } : i))
      : [...memoryCart, { sku, quantity: Math.min(20, clean) }];
  await persist(next);
}

export async function clearBookCart() {
  await persist([]);
}

export function useBookCart() {
  const [items, setItems] = useState<BookCartItem[]>(memoryCart);

  useEffect(() => {
    let mounted = true;
    hydrate().then((loaded) => {
      if (mounted) setItems(loaded);
    });
    const listener = (next: BookCartItem[]) => {
      if (mounted) setItems(next);
    };
    listeners.add(listener);
    return () => {
      mounted = false;
      listeners.delete(listener);
    };
  }, []);

  const totalCopies = items.reduce((s, i) => s + i.quantity, 0);
  const getQty = (sku: BookSku) => items.find((i) => i.sku === sku)?.quantity || 0;

  return {
    items,
    totalCopies,
    getQty,
    addToCart: addBookToCart,
    setQuantity: setBookCartQuantity,
    clearCart: clearBookCart,
  };
}
