export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatKwh(kwh: number, decimals = 2): string {
  return `${new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(kwh)} kWh`;
}

export function formatDateTime(isoUtc: string, timezone = 'Asia/Makassar'): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: timezone,
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoUtc));
  } catch {
    return new Date(isoUtc).toLocaleString('id-ID');
  }
}

export function formatDateShort(isoUtc: string, timezone = 'Asia/Makassar'): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: timezone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(isoUtc));
  } catch {
    return new Date(isoUtc).toLocaleDateString('id-ID');
  }
}

export function cn(...inputs: Array<string | undefined | null | false>): string {
  return inputs.filter(Boolean).join(' ');
}
