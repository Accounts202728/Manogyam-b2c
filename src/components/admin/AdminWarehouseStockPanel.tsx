import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardList,
  Database,
  Play,
  RefreshCw,
  Save,
  Search,
  Warehouse,
} from 'lucide-react';
import {
  AuditLogEntry,
  ErpDryRunPreview,
  ErpMappingConfig,
  LocationScope,
  ScopedInventoryItem,
  ScopedInventoryResponse,
  WarehouseId,
} from '../../types/store';

interface AdminWarehouseStockPanelProps {
  isOwner: boolean;
  assignedLocations?: WarehouseId[];
  erpMapping: ErpMappingConfig | null;
  loadScopedInventory: (
    location?: LocationScope,
    search?: string,
    filter?: 'all' | 'low-stock'
  ) => Promise<ScopedInventoryResponse>;
  loadInventoryAuditLogs: (
    location?: LocationScope,
    limit?: number
  ) => Promise<AuditLogEntry[]>;
  onAdjustStock: (
    productId: string,
    variantId: string,
    warehouse: WarehouseId,
    newQuantity: number,
    expectedStockVersion?: number,
    reason?: string
  ) => Promise<void>;
  onTransferStock: (
    productId: string,
    variantId: string,
    fromWarehouse: WarehouseId,
    toWarehouse: WarehouseId,
    quantity: number
  ) => Promise<void>;
  onSaveErpMapping: (patch: {
    providerName: string;
    connectionMode: 'DISCONNECTED' | 'MOCK_ONLY';
    mappings: {
      hub: WarehouseId;
      erpLocationCode: string;
      erpLocationLabel: string;
      notes: string;
    }[];
  }) => Promise<ErpMappingConfig>;
  onRunErpDryRun: () => Promise<ErpDryRunPreview>;
}

const HUB_LABELS: Record<WarehouseId, string> = {
  noida: 'Noida / Dadri (UP — 203207)',
  bangalore: 'Bangalore / Malur (KA — 563130)',
};

const HUB_SHORT: Record<WarehouseId, string> = {
  noida: 'Noida / Dadri',
  bangalore: 'Bangalore / Malur',
};

export function AdminWarehouseStockPanel({
  isOwner,
  assignedLocations = [],
  erpMapping,
  loadScopedInventory,
  loadInventoryAuditLogs,
  onAdjustStock,
  onTransferStock,
  onSaveErpMapping,
  onRunErpDryRun,
}: AdminWarehouseStockPanelProps) {
  const initialLocation: LocationScope = isOwner
    ? 'all'
    : assignedLocations[0] ?? 'noida';

  const [selectedLocation, setSelectedLocation] =
    useState<LocationScope>(initialLocation);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low-stock'>('all');
  const [visibleCount, setVisibleCount] = useState(25);

  const [data, setData] = useState<ScopedInventoryResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Per-(variantId:hub) draft numeric inputs & reason
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // Transfer modal (owner only)
  const [transferTarget, setTransferTarget] = useState<{
    item: ScopedInventoryItem;
    from: WarehouseId;
    to: WarehouseId;
    qty: number;
  } | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);

  // Owner ERP mapping editor state
  const [editingErp, setEditingErp] = useState(false);
  const [erpProvider, setErpProvider] = useState('');
  const [erpMode, setErpMode] = useState<'DISCONNECTED' | 'MOCK_ONLY'>(
    'DISCONNECTED'
  );
  const [erpDraftRows, setErpDraftRows] = useState<
    {
      hub: WarehouseId;
      erpLocationCode: string;
      erpLocationLabel: string;
      notes: string;
    }[]
  >([]);
  const [erpSaving, setErpSaving] = useState(false);
  const [erpError, setErpError] = useState<string | null>(null);
  const [dryRunResult, setDryRunResult] = useState<ErpDryRunPreview | null>(
    null
  );
  const [dryRunBusy, setDryRunBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setVisibleCount(25);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!erpMapping) return;
    setErpProvider(erpMapping.providerName);
    setErpMode(erpMapping.connectionMode);
    setErpDraftRows(
      erpMapping.mappings.map((m) => ({
        hub: m.hub,
        erpLocationCode: m.erpLocationCode,
        erpLocationLabel: m.erpLocationLabel,
        notes: m.notes,
      }))
    );
  }, [erpMapping]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes, logsRes] = await Promise.all([
        loadScopedInventory(selectedLocation, searchQuery, filterMode),
        loadInventoryAuditLogs(selectedLocation, 40),
      ]);
      setData(invRes);
      setAuditLogs(logsRes);
      setQtyDrafts((prev) => {
        const next: Record<string, string> = {};
        for (const item of invRes.items) {
          for (const hub of Object.keys(item.hubs) as WarehouseId[]) {
            const key = `${item.variantId}:${hub}`;
            next[key] =
              prev[key] !== undefined
                ? prev[key]
                : String(item.hubs[hub]?.onHand ?? 0);
          }
        }
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load warehouse inventory.'
      );
    } finally {
      setLoading(false);
    }
  }, [loadScopedInventory, loadInventoryAuditLogs, selectedLocation, searchQuery, filterMode]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleSaveStock = async (
    item: ScopedInventoryItem,
    hub: WarehouseId,
    nextQty: number
  ) => {
    const key = `${item.variantId}:${hub}`;
    const safeQty = Math.max(0, Math.floor(nextQty));
    const reason = (reasonDrafts[key] ?? '').trim();
    setSavingKey(key);
    setError(null);
    setNotice(null);
    try {
      await onAdjustStock(
        item.productId,
        item.variantId,
        hub,
        safeQty,
        item.stockVersion,
        reason || undefined
      );
      setReasonDrafts((prev) => ({ ...prev, [key]: '' }));
      setQtyDrafts((prev) => ({ ...prev, [key]: String(safeQty) }));
      setNotice(
        `Updated ${item.sku} at ${HUB_SHORT[hub]} to ${safeQty} unit(s). Logged to audit trail.`
      );
      await fetchData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Stock adjustment rejected.'
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    setTransferBusy(true);
    setError(null);
    try {
      await onTransferStock(
        transferTarget.item.productId,
        transferTarget.item.variantId,
        transferTarget.from,
        transferTarget.to,
        Math.max(1, Math.floor(transferTarget.qty))
      );
      setNotice(
        `Transferred ${transferTarget.qty} unit(s) of ${transferTarget.item.sku} from ${HUB_SHORT[transferTarget.from]} to ${HUB_SHORT[transferTarget.to]}.`
      );
      setTransferTarget(null);
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setTransferBusy(false);
    }
  };

  const handleSaveErp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErpSaving(true);
    setErpError(null);
    try {
      await onSaveErpMapping({
        providerName: erpProvider.trim(),
        connectionMode: erpMode,
        mappings: erpDraftRows.map((r) => ({
          hub: r.hub,
          erpLocationCode: r.erpLocationCode.trim().toUpperCase(),
          erpLocationLabel: r.erpLocationLabel.trim(),
          notes: r.notes.trim(),
        })),
      });
      setEditingErp(false);
      await fetchData();
    } catch (err) {
      setErpError(
        err instanceof Error ? err.message : 'Failed to save ERP mapping.'
      );
    } finally {
      setErpSaving(false);
    }
  };

  const handleDryRun = async () => {
    setDryRunBusy(true);
    setErpError(null);
    try {
      const preview = await onRunErpDryRun();
      setDryRunResult(preview);
      await fetchData();
    } catch (err) {
      setErpError(
        err instanceof Error ? err.message : 'Mock ERP dry-run failed.'
      );
    } finally {
      setDryRunBusy(false);
    }
  };

  const visibleHubs: WarehouseId[] =
    data?.selectedLocation === 'all'
      ? data.allowedLocations
      : data?.selectedLocation
      ? [data.selectedLocation]
      : isOwner
      ? ['noida', 'bangalore']
      : assignedLocations;

  const allowedDropdownLocations = data?.allowedLocations ?? (isOwner ? ['noida', 'bangalore'] : assignedLocations);
  const canViewAll = data ? data.canViewAll : isOwner;
  const canTransfer = Boolean(data?.canTransfer && isOwner);
  const pagedItems = (data?.items ?? []).slice(0, visibleCount);

  return (
    <div className="space-y-5">
      {/* Header + Top Location Dropdown */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Warehouse className="w-5 h-5 text-[#0F5132]" />
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111315]">
              Warehouse Stock
            </h1>
            <span className="px-2 py-0.5 rounded bg-[#F3F4F6] text-[11px] font-semibold text-[#374151]">
              {isOwner ? 'Owner View' : 'Staff Scoped Access'}
            </span>
          </div>
          <p className="text-xs text-[#525860]">
            {isOwner
              ? 'Manage Noida / Dadri and Bangalore / Malur inventory with strict 1:1 ERP hub mapping and full audit logging.'
              : `Signed in with access restricted to: ${allowedDropdownLocations
                  .map((h) => HUB_SHORT[h])
                  .join(', ')}. Other locations are blocked on the server.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label
            htmlFor="warehouse-location-select"
            className="text-xs font-semibold text-[#374151]"
          >
            Location
          </label>
          <select
            id="warehouse-location-select"
            value={selectedLocation}
            onChange={(e) => {
              setSelectedLocation(e.target.value as LocationScope);
              setVisibleCount(25);
            }}
            className="px-3 py-2 text-xs font-semibold text-[#111315] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg min-w-[240px]"
          >
            {canViewAll && (
              <option value="all">All Locations (Owner only)</option>
            )}
            {allowedDropdownLocations.map((hub) => (
              <option key={hub} value={hub}>
                {HUB_LABELS[hub]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void fetchData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111315] bg-white border border-[#D1D5DB] hover:bg-[#F9FAFB] rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Strict 1:1 ERP Mapping & Sync Status */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#ECFDF5] text-[#0F5132] flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-[#111315]">
                ERP 1:1 Location Mapping &amp; Sync Status
              </h2>
              <p className="text-[11px] text-[#525860]">
                <strong>ERP Authoritative:</strong> Once connected, ERP stock will override storefront demo counts. Currently{' '}
                <strong>
                  {erpMapping?.connectionMode === 'MOCK_ONLY'
                    ? 'Mock Preview Only'
                    : 'Disconnected'}
                </strong>{' '}
                — no live ERP calls are active.
              </p>
            </div>
          </div>

          {isOwner && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingErp((v) => !v)}
                className="px-3 py-1.5 text-xs font-semibold text-[#111315] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-lg cursor-pointer"
              >
                {editingErp ? 'Cancel Edit' : 'Edit Mapping'}
              </button>
              <button
                type="button"
                onClick={() => void handleDryRun()}
                disabled={dryRunBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Play className="w-3 h-3" />
                <span>{dryRunBusy ? 'Running...' : 'Run Mock Dry-Run'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(data?.erpMappings ?? []).map((m) => (
            <div
              key={m.hub}
              className="p-3.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#111315]">
                  {HUB_SHORT[m.hub]} ↔ {m.erpLocationCode}
                </p>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                  {m.lastSyncStatus === 'MOCK_DRY_RUN_OK'
                    ? 'Mock Dry-Run OK'
                    : 'Disconnected'}
                </span>
              </div>
              <p className="text-[11px] font-mono text-[#374151]">
                Store: {m.storeHubCode} (PIN {m.pinCode}) → ERP: {m.erpLocationLabel}
              </p>
              <p className="text-[11px] text-[#6B7280]">
                1:1 Strict Pair · ERP Authoritative ·{' '}
                {m.lastMockCheckAt
                  ? `Last mock check: ${new Date(m.lastMockCheckAt).toLocaleString('en-IN')}`
                  : 'No check run yet'}
              </p>
            </div>
          ))}
        </div>

        {erpError && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
            {erpError}
          </div>
        )}

        {isOwner && editingErp && (
          <form
            onSubmit={handleSaveErp}
            className="pt-3 border-t border-[#E5E7EB] space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#374151] mb-1">
                  ERP Provider Label
                </label>
                <input
                  type="text"
                  required
                  value={erpProvider}
                  onChange={(e) => setErpProvider(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#374151] mb-1">
                  Connection Mode (Live locked off)
                </label>
                <select
                  value={erpMode}
                  onChange={(e) =>
                    setErpMode(e.target.value as 'DISCONNECTED' | 'MOCK_ONLY')
                  }
                  className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg bg-white"
                >
                  <option value="DISCONNECTED">Disconnected</option>
                  <option value="MOCK_ONLY">Mock Preview Only</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {erpDraftRows.map((row, idx) => (
                <div
                  key={row.hub}
                  className="p-3 border border-[#E5E7EB] rounded-lg space-y-2 bg-[#FAFAFA]"
                >
                  <p className="font-bold text-[#111315]">
                    {HUB_SHORT[row.hub]} → {row.hub === 'noida' ? 'Noida ERP only' : 'Bangalore ERP only'}
                  </p>
                  <input
                    type="text"
                    required
                    value={row.erpLocationCode}
                    onChange={(e) =>
                      setErpDraftRows((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, erpLocationCode: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder={
                      row.hub === 'noida'
                        ? 'ERP-NOI-DADRI-01'
                        : 'ERP-BLR-MALUR-02'
                    }
                    className="w-full px-2.5 py-1.5 font-mono text-xs bg-white border border-[#D1D5DB] rounded"
                  />
                  <input
                    type="text"
                    required
                    value={row.erpLocationLabel}
                    onChange={(e) =>
                      setErpDraftRows((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, erpLocationLabel: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="ERP warehouse display label"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D1D5DB] rounded"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={erpSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111315] hover:bg-[#272B30] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{erpSaving ? 'Saving...' : 'Save 1:1 Mapping'}</span>
              </button>
            </div>
          </form>
        )}

        {dryRunResult && (
          <div className="p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] space-y-1.5">
            <p className="font-semibold">
              Mock Dry-Run Complete ({new Date(dryRunResult.ranAt).toLocaleString('en-IN')}) — No Live Calls Made
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {dryRunResult.hubs.map((h) => (
                <div key={h.hub} className="bg-white/80 rounded px-2.5 py-1.5 border border-[#A7F3D0]">
                  <span className="font-semibold">{HUB_SHORT[h.hub]}</span> ({h.erpLocationCode}):{' '}
                  {h.totalSkus} SKUs · {h.storeUnitsOnHand} units on hand ·{' '}
                  {h.unverifiedSkuCount} awaiting ERP verification
                </div>
              ))}
            </div>
            <p className="text-[11px]">{dryRunResult.note}</p>
          </div>
        )}
      </div>

      {/* Feedback banners */}
      {error && (
        <div className="px-4 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="px-4 py-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Summary for Visible Hubs Only */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {visibleHubs.map((hub) => {
          const stats = data?.summary[hub];
          return (
            <div
              key={hub}
              className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#111315]">
                  {HUB_LABELS[hub]}
                </p>
                <span className="text-[11px] text-[#6B7280]">
                  {stats?.lowOrZeroSkuCount ?? 0} low / zero SKUs
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB]">
                  <p className="text-[10px] text-[#6B7280]">On Hand</p>
                  <p className="font-display text-lg font-bold text-[#111315]">
                    {stats?.totalOnHand ?? 0}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB]">
                  <p className="text-[10px] text-[#6B7280]">Reserved</p>
                  <p className="font-display text-lg font-bold text-[#92400E]">
                    {stats?.totalReserved ?? 0}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0]">
                  <p className="text-[10px] text-[#0F5132]">Available</p>
                  <p className="font-display text-lg font-bold text-[#0F5132]">
                    {stats?.totalAvailable ?? 0}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Toolbar & Stock Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E5E7EB] bg-[#FAFAFA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search SKU, product name, or category..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#D1D5DB] rounded-lg"
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setFilterMode('all');
                setVisibleCount(25);
              }}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-[#111315] text-white'
                  : 'bg-white border border-[#D1D5DB] text-[#374151]'
              }`}
            >
              All SKUs ({data?.totalMatchingSkus ?? 0})
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterMode('low-stock');
                setVisibleCount(25);
              }}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                filterMode === 'low-stock'
                  ? 'bg-[#92400E] text-white'
                  : 'bg-white border border-[#D1D5DB] text-[#374151]'
              }`}
            >
              Low / Zero Stock
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[11px] font-semibold text-[#4B5563]">
                <th className="py-3 px-4 min-w-[230px]">Product / SKU</th>
                {visibleHubs.map((hub) => (
                  <th key={hub} className="py-3 px-4 min-w-[300px]">
                    {HUB_SHORT[hub]} Inventory
                  </th>
                ))}
                {canTransfer && (
                  <th className="py-3 px-4 text-right min-w-[110px]">Transfer</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F1F3]">
              {loading && !data ? (
                <tr>
                  <td
                    colSpan={visibleHubs.length + (canTransfer ? 2 : 1)}
                    className="py-10 text-center text-[#6B7280]"
                  >
                    Loading warehouse stock...
                  </td>
                </tr>
              ) : pagedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleHubs.length + (canTransfer ? 2 : 1)}
                    className="py-10 text-center text-[#6B7280]"
                  >
                    No SKUs matched your filter.
                  </td>
                </tr>
              ) : (
                pagedItems.map((item) => (
                  <tr key={item.variantId} className="align-top hover:bg-[#FAFAFA]">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#111315] leading-snug">
                        {item.productName}
                      </p>
                      <p className="text-[11px] font-mono text-[#525860] mt-0.5">
                        {item.sku} · {item.label}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#374151]">
                          {item.category}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-medium ${
                            item.stockVerified
                              ? 'bg-[#ECFDF5] text-[#0F5132]'
                              : 'bg-[#FEF3C7] text-[#92400E]'
                          }`}
                        >
                          {item.stockVerified
                            ? 'Warehouse-entered'
                            : 'Awaiting ERP / count'}
                        </span>
                      </div>
                    </td>

                    {visibleHubs.map((hub) => {
                      const hubStock = item.hubs[hub];
                      const key = `${item.variantId}:${hub}`;
                      const draftVal =
                        qtyDrafts[key] ?? String(hubStock?.onHand ?? 0);
                      const parsedDraft = Number(draftVal);
                      const isBusy = savingKey === key;
                      const isLow =
                        (hubStock?.available ?? 0) <= item.reorderThreshold;

                      return (
                        <td key={hub} className="py-3.5 px-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-3 tabular-nums text-[11px]">
                              <span>
                                On Hand:{' '}
                                <strong className="text-[#111315]">
                                  {hubStock?.onHand ?? 0}
                                </strong>
                              </span>
                              <span className="text-[#92400E]">
                                Res: {hubStock?.reserved ?? 0}
                              </span>
                              <span
                                className={`font-semibold ${
                                  isLow ? 'text-[#B91C1C]' : 'text-[#0F5132]'
                                }`}
                              >
                                Avail: {hubStock?.available ?? 0}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy || (hubStock?.onHand ?? 0) === 0}
                                onClick={() =>
                                  void handleSaveStock(
                                    item,
                                    hub,
                                    Math.max(0, (hubStock?.onHand ?? 0) - 5)
                                  )
                                }
                                className="px-2 py-1 rounded border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] disabled:opacity-40 text-[11px] font-mono cursor-pointer"
                              >
                                -5
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={100000}
                                aria-label={`Quantity for ${item.sku} at ${HUB_SHORT[hub]}`}
                                value={draftVal}
                                onChange={(e) =>
                                  setQtyDrafts((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                className="w-20 px-2 py-1 text-xs font-mono border border-[#CBD5E1] rounded bg-white tabular-nums"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleSaveStock(
                                    item,
                                    hub,
                                    (hubStock?.onHand ?? 0) + 5
                                  )
                                }
                                className="px-2 py-1 rounded border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] disabled:opacity-40 text-[11px] font-mono cursor-pointer"
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                disabled={
                                  isBusy ||
                                  !Number.isFinite(parsedDraft) ||
                                  parsedDraft < 0
                                }
                                onClick={() =>
                                  void handleSaveStock(item, hub, parsedDraft)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                <Save className="w-3 h-3" />
                                <span>{isBusy ? '...' : 'Save'}</span>
                              </button>
                            </div>

                            <input
                              type="text"
                              value={reasonDrafts[key] ?? ''}
                              onChange={(e) =>
                                setReasonDrafts((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              placeholder="Optional reason (e.g., physical cycle count)"
                              className="w-full max-w-[260px] px-2 py-1 text-[11px] border border-[#E5E7EB] rounded bg-white"
                            />
                          </div>
                        </td>
                      );
                    })}

                    {canTransfer && (
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setTransferTarget({
                              item,
                              from: 'noida',
                              to: 'bangalore',
                              qty: 5,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[11px] font-semibold text-[#111315] cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>Transfer</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data && data.items.length > visibleCount && (
          <div className="p-4 border-t border-[#E5E7EB] bg-[#FAFAFA] flex items-center justify-between text-xs">
            <span className="text-[#525860]">
              Showing {pagedItems.length} of {data.items.length} SKUs
            </span>
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 30)}
              className="px-4 py-1.5 font-semibold text-[#111315] bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] rounded-lg cursor-pointer"
            >
              Show More SKUs
            </button>
          </div>
        )}
      </div>

      {/* Audited Stock Adjustments Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] bg-[#FAFAFA] flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-[#111315] flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#0F5132]" />
            <span>Audited Stock Adjustments ({auditLogs.length})</span>
          </h2>
          <span className="text-[11px] text-[#6B7280]">
            Scoped to selected location(s)
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#6B7280]">
            No stock adjustments recorded for this location yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[11px] font-semibold text-[#4B5563]">
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Hub</th>
                  <th className="py-2.5 px-4">SKU / Event</th>
                  <th className="py-2.5 px-4">Summary &amp; Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1F3]">
                {auditLogs.map((log) => {
                  const meta = log.metadata ?? {};
                  const hub = String(meta.hub ?? '');
                  return (
                    <tr key={log.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-2.5 px-4 text-[11px] text-[#6B7280] whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="text-[11px] font-semibold text-[#111315]">
                          {log.actorEmail}
                        </p>
                        <p className="text-[10px] text-[#6B7280]">
                          {log.actorRole === 'warehouse_staff'
                            ? 'Warehouse Staff'
                            : 'Owner / Admin'}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-[11px] font-medium text-[#374151] whitespace-nowrap">
                        {hub === 'noida'
                          ? 'Noida / Dadri'
                          : hub === 'bangalore'
                          ? 'Bangalore / Malur'
                          : '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#111315]">
                        {String(meta.sku ?? log.entityId)}
                        {log.action === 'STOCK_ADJUST_DENIED' && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#991B1B] font-sans text-[10px] font-semibold">
                            Blocked
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[11px] text-[#374151]">
                        {log.summary}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Owner Transfer Modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmTransfer}
            className="bg-white rounded-xl border border-[#E5E7EB] shadow-xl max-w-md w-full p-5 space-y-4 text-xs"
          >
            <h3 className="font-display text-base font-bold text-[#111315]">
              Inter-Hub Stock Transfer (Owner Only)
            </h3>
            <p className="text-[#525860]">
              {transferTarget.item.productName} ({transferTarget.item.sku})
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#374151] mb-1">
                  From Hub
                </label>
                <select
                  value={transferTarget.from}
                  onChange={(e) => {
                    const nextFrom = e.target.value as WarehouseId;
                    setTransferTarget({
                      ...transferTarget,
                      from: nextFrom,
                      to: nextFrom === 'noida' ? 'bangalore' : 'noida',
                    });
                  }}
                  className="w-full px-2.5 py-2 border border-[#D1D5DB] rounded-lg bg-white"
                >
                  <option value="noida">Noida / Dadri</option>
                  <option value="bangalore">Bangalore / Malur</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#374151] mb-1">
                  To Hub
                </label>
                <input
                  type="text"
                  readOnly
                  value={HUB_SHORT[transferTarget.to]}
                  className="w-full px-2.5 py-2 border border-[#E5E7EB] rounded-lg bg-[#F8FAFC] text-[#525860]"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-[#374151] mb-1">
                Quantity to Move
              </label>
              <input
                type="number"
                min={1}
                required
                value={transferTarget.qty}
                onChange={(e) =>
                  setTransferTarget({
                    ...transferTarget,
                    qty: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-[#D1D5DB] bg-white font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={transferBusy}
                className="px-4 py-2 rounded-lg bg-[#0F5132] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {transferBusy ? 'Transferring...' : 'Confirm Transfer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
