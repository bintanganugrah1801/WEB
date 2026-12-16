import React, { useMemo, useState } from 'react';
import { BookOpen, Cpu, Info, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  Input,
  Label,
  Select,
} from '@/components/ui/primitives';
import { formatKwh } from '@/lib/format';
import type { ApplianceCatalogItem } from '@/types/domain';

export const AppliancesPage: React.FC = () => {
  const {
    houses,
    activeHouseId,
    appliances,
    applianceCatalog,
    addAppliance,
    updateAppliance,
    softDeleteAppliance,
    pushToast,
  } = useApp();

  const [houseFilter, setHouseFilter] = useState<string>(activeHouseId ?? 'all');
  const [search, setSearch] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Umum');
  const [wattage, setWattage] = useState('100');
  const [quantity, setQuantity] = useState('1');
  const [hoursPerDay, setHoursPerDay] = useState('4');
  const [daysPerMonth, setDaysPerMonth] = useState('30');
  const [targetHouseId, setTargetHouseId] = useState(activeHouseId ?? houses[0]?.id ?? '');

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const visibleAppliances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appliances.filter((a) => {
      if (houseFilter !== 'all' && a.houseId !== houseFilter) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [appliances, houseFilter, search]);

  const handleAddFromCatalog = (item: ApplianceCatalogItem) => {
    const hid = houseFilter !== 'all' ? houseFilter : activeHouseId ?? houses[0]?.id;
    if (!hid) {
      pushToast({ title: 'Tambahkan rumah terlebih dahulu', variant: 'error' });
      return;
    }
    addAppliance({
      houseId: hid,
      catalogId: item.id,
      name: item.name,
      category: item.category,
      wattage: item.defaultWattage,
      quantity: 1,
      hoursPerDay: item.defaultHoursPerDay,
      daysPerMonth: 30,
      isActive: true,
      notes: item.notes,
    });
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const hid = targetHouseId || activeHouseId || houses[0]?.id;
    if (!hid) {
      pushToast({ title: 'Pilih rumah tujuan terlebih dahulu', variant: 'error' });
      return;
    }
    if (Number(wattage) <= 0 || Number(quantity) < 1) {
      pushToast({ title: 'Daya Watt harus > 0 dan jumlah >= 1', variant: 'error' });
      return;
    }
    addAppliance({
      houseId: hid,
      name: name.trim(),
      category,
      wattage: Number(wattage),
      quantity: Number(quantity),
      hoursPerDay: Number(hoursPerDay),
      daysPerMonth: Number(daysPerMonth),
      isActive: true,
    });
    setName('');
    setShowCustomForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Manajemen Peralatan Listrik</h1>
          <p className="text-xs text-zinc-500">
            Kelola perangkat per rumah dari katalog bawaan maupun perangkat custom untuk simulasi.
          </p>
        </div>
        <Button onClick={() => setShowCustomForm((s) => !s)}>
          <Plus className="h-4 w-4" /> Tambah Perangkat Custom
        </Button>
      </div>

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/40 p-3.5 text-xs text-zinc-500 flex items-start gap-2.5">
        <Info className="h-4 w-4 text-violet-400 shrink-0 mt-0.5" />
        <span>
          Daya nominal pada label perangkat (seperti kulkas, AC, mesin cuci, atau pompa) tidak
          selalu sama dengan konsumsi aktual karena adanya kompresor, motor, termostat, dan pola
          beban berubah-ubah.
        </span>
      </div>

      {showCustomForm && (
        <Card>
          <CardHeader>
            <CardTitle>Tambah Perangkat Custom</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateCustom} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label>Rumah</Label>
                <Select
                  value={targetHouseId}
                  onChange={(e) => setTargetHouseId(e.target.value)}
                >
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Nama Perangkat *</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Dispenser Ruang Tengah"
                  required
                />
              </div>
              <div>
                <Label>Kategori</Label>
                <Input value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div>
                <Label>Daya (Watt)</Label>
                <Input
                  type="number"
                  min={1}
                  value={wattage}
                  onChange={(e) => setWattage(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>Jumlah Unit</Label>
                <Input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Jam / Hari</Label>
                  <Input
                    type="number"
                    step="0.25"
                    min={0}
                    max={24}
                    value={hoursPerDay}
                    onChange={(e) => setHoursPerDay(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Hari / Bln</Label>
                  <Input
                    type="number"
                    min={1}
                    max={31}
                    value={daysPerMonth}
                    onChange={(e) => setDaysPerMonth(e.target.value)}
                  />
                </div>
              </div>
              <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setShowCustomForm(false)}>
                  Batal
                </Button>
                <Button type="submit">Simpan Perangkat</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* User Appliances */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Daftar Perangkat Saya ({visibleAppliances.length})</CardTitle>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-3" />
                <Input
                  className="pl-9"
                  placeholder="Cari nama atau kategori..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select
                className="sm:w-48"
                value={houseFilter}
                onChange={(e) => setHouseFilter(e.target.value)}
              >
                <option value="all">Semua Rumah</option>
                {houses.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {visibleAppliances.length === 0 ? (
              <EmptyState
                icon={<Cpu className="h-5 w-5" />}
                title="Belum Ada Perangkat"
                description="Tambahkan perangkat dari katalog di samping atau buat perangkat custom."
              />
            ) : (
              <div className="space-y-2.5">
                {visibleAppliances.map((a) => {
                  const monthlyKwh =
                    (a.wattage * a.quantity * a.hoursPerDay * a.daysPerMonth) / 1000;
                  const houseName = houses.find((h) => h.id === a.houseId)?.name ?? '-';
                  return (
                    <div
                      key={a.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold">{a.name}</p>
                          <Badge tone={a.isActive ? 'emerald' : 'zinc'}>
                            {a.isActive ? 'Aktif Simulasi' : 'Nonaktif'}
                          </Badge>
                        </div>
                        <p className="text-xs text-zinc-500 tabular-nums">
                          {houseName} • {a.wattage}W × {a.quantity} unit × {a.hoursPerDay} jam/hari ×{' '}
                          {a.daysPerMonth} hari
                        </p>
                      </div>
                      <div className="flex items-center gap-2 justify-between sm:justify-end">
                        <div className="text-right mr-2">
                          <p className="text-xs font-bold tabular-nums text-violet-400">
                            ~{formatKwh(monthlyKwh, 2)}/bln
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => updateAppliance(a.id, { isActive: !a.isActive })}
                        >
                          {a.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-400"
                          onClick={() => setDeleteTarget({ id: a.id, name: a.name })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Built-in Catalog */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-violet-400" />
              <CardTitle>Katalog Perangkat Bawaan</CardTitle>
            </div>
            <CardDescription>Klik Tambah untuk menyalin ke rumah yang dipilih</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[540px] overflow-y-auto">
            {applianceCatalog.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{item.name}</p>
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {item.category} • ~{item.defaultWattage} W • {item.defaultHoursPerDay} jam/hari
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => handleAddFromCatalog(item)}>
                  <Plus className="h-3.5 w-3.5" /> Tambah
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus ${deleteTarget?.name ?? ''}?`}
        description="Perangkat akan masuk ke Tempat Sampah selama 30 hari sebelum dihapus permanen."
        confirmLabel="Pindahkan ke Sampah"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) softDeleteAppliance(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
