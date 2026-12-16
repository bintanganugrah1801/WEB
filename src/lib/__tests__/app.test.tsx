import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '@/App';

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

const memStorage = new Map<string, string>();
const localStorageShim = {
  getItem: (k: string) => memStorage.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memStorage.set(k, String(v));
  },
  removeItem: (k: string) => {
    memStorage.delete(k);
  },
  clear: () => {
    memStorage.clear();
  },
};

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageShim,
  configurable: true,
});

describe('Alur Autentikasi, Isolasi Role, dan Dashboard (PRD 15.1 & 15.2)', () => {
  beforeEach(() => {
    memStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('menampilkan halaman Login & Registrasi saat belum masuk', () => {
    render(<App />);
    expect(screen.getByText(/Masuk ke Akun Anda/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Masuk ke Aplikasi/i })).toBeTruthy();
  });

  it('mengizinkan login pengguna demo dan menampilkan dashboard rumah aktif', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Isi Akun Pengguna/i }));
    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Aplikasi/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Rumah Utama Makassar/i).length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/Konsumsi Aktual \(Meter\)/i)).toBeTruthy();
  });

  it('mengizinkan login admin demo dan menampilkan statistik agregat tanpa data privat', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Isi Akun Admin/i }));
    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Aplikasi/i }));

    await waitFor(() => {
      expect(screen.getByText(/Dashboard Operasional Admin/i)).toBeTruthy();
    });
    expect(screen.getAllByText(/Statistik Agregat/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Rumah Utama Makassar/i)).toBeNull();
  });
});
