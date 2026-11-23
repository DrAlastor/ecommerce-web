import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  Download,
  DollarSign,
  ShieldAlert,
  CheckCircle,
  FileText,
  AlertTriangle,
  Lock,
  ChevronDown
} from 'lucide-react';
import { administrativeTerminalBackup, closeOfflineCash, closeRecoveredOfflineCash, ensureOfflinePOS, offlineIncidents, offlinePending, prepareOfflinePOS, recoverOfflineOperation, resolveOfflineIncident, syncOfflinePOS } from './offlinePOS';
import type { AutomaticPOSState } from './offlinePOS';
import type { OfflineSale } from './offlineStorage';
import { saveOfflineCashCount } from './offlineStorage';
import { offlineContext } from './offlinePOS';
import { printReceipt } from '../../shared/utils/printReceipt';
import type { PaymentConfirmationResult } from '../../modules/sales-billing/types/payment-billing.types';

import './OfflinePOSPanel.css';

export function OfflinePOSPanel({
  branch,
  canResolve = false,
}: {
  branch: number | null;
  canResolve?: boolean;
}) {
  const [online, setOnline] = useState(navigator.onLine);
  const [sales, setSales] = useState<OfflineSale[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [initial, setInitial] = useState('0');
  const [counted, setCounted] = useState('0');
  const [incidents, setIncidents] = useState<
    { id: string; branch_id: number; response: { result?: { message?: string } } }[]
  >([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [recoveryNote, setRecoveryNote] = useState('');
  const [recoverySession, setRecoverySession] = useState('');
  const [verifiedRecovery, setVerifiedRecovery] = useState(false);
  const [automatic, setAutomatic] = useState<AutomaticPOSState>();
  const [preparing, setPreparing] = useState(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const cashIsOpen = Boolean(automatic?.preparation?.sessionId && !automatic.preparation.closed && Date.parse(automatic.preparation.expiresAt) !== 0);
  const errorText = (error: unknown) => (error as { response?: { data?: { message?: string } } })?.response?.data?.message || (error instanceof Error ? error.message : 'No se pudo completar la operación');

  // Estados de acordeón colapsables

  const printSale = (sale: OfflineSale) => {
    const receipt = (sale.status === 'CONFIRMED'
      ? sale.result
      : sale.receipt ?? sale.result) as PaymentConfirmationResult | undefined;
    if (!receipt?.items || !receipt.cliente) {
      setMessage('Esta operación no tiene un comprobante local disponible. Conserva su identificador para la conciliación.');
      return;
    }
    printReceipt({
      estado: receipt.estado_venta,
      codigo_factura: receipt.codigo_factura,
      fecha_venta: receipt.fecha,
      cliente: {
        nombre_completo: receipt.cliente.nombre_completo,
        ci: receipt.cliente.nit_ci,
      },
      items: receipt.items,
      subtotal: receipt.liquidacion.subtotal,
      descuento: receipt.liquidacion.descuento,
      total: receipt.liquidacion.total,
      pago: { metodo_pago: receipt.pago.metodo_pago },
    });
  };

  const refresh = useCallback(async () => {
    if (!branch) return;
    try {
      setSales(await offlinePending(branch));
    } catch {
      setSales([]);
    }
  }, [branch]);

  const sync = useCallback(async () => {
    if (!branch) return;
    setBusy(true);
    try {
      const result = await syncOfflinePOS(branch);
      setMessage(`Confirmadas: ${result.confirmed}. Revisión: ${result.review}. Pendientes de este envío: ${result.pending}.`);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo sincronizar');
    } finally {
      setBusy(false);
    }
  }, [branch, refresh]);

  useEffect(() => {
    void refresh();
    const changed = () => { void refresh(); };
    const connected = () => setOnline(true);
    const disconnected = () => setOnline(false);
    window.addEventListener('online', connected);
    window.addEventListener('offline', disconnected);
    window.addEventListener('offline-sales-changed', changed);
    return () => {
      window.removeEventListener('online', connected);
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('offline-sales-changed', changed);
    };
  }, [refresh, sync]);
  useEffect(() => {
    if (!branch) return;
    let active = true;
    let running = false;
    setAutomatic(undefined);
    const prepare = async () => {
      if (!active || running || busyRef.current) return;
      running = true;
      setPreparing(true);
      try {
        if (navigator.onLine && (await offlinePending(branch)).some(sale => sale.status !== 'CONFIRMED')) await syncOfflinePOS(branch);
        const result = await ensureOfflinePOS(branch);
        if (active) {
          setAutomatic(result);
          if (result.preparation?.sessionId && !result.preparation.closed) setInitial(String((result.preparation.initialMinor ?? 0) / 100));
          await refresh();
        }
      } catch (error) { if (active) setMessage(errorText(error)); }
      finally { running = false; if (active) setPreparing(false); }
    };
    const resume = () => { void prepare(); };
    const visible = () => { if (document.visibilityState === 'visible') resume(); };
    void prepare();
    const timer = setInterval(() => { if (navigator.onLine && document.visibilityState === 'visible') resume(); }, 30000);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', visible);
    navigator.serviceWorker?.addEventListener('controllerchange', resume);
    return () => {
      active = false; clearInterval(timer);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', visible);
      navigator.serviceWorker?.removeEventListener('controllerchange', resume);
    };
  }, [branch, refresh]);
  const pendingCount = sales.filter((s) => s.status === 'PENDING').length;
  const reviewCount = sales.filter((s) => s.status === 'REVIEW').length;
  const confirmedSales = sales.filter((s) => s.status === 'CONFIRMED');
  const activeIssues = sales.filter((s) => s.status !== 'CONFIRMED');

  return (
    <section aria-label="Operación offline" className={`offline-pos-card ${online ? 'online' : 'offline'}`}>
      {/* Header con Estado y Acciones Rápidas */}
      <div className="offline-pos-header">
        <div className="offline-pos-status-info">
          <div className={`offline-status-pill ${online ? 'online' : 'offline'}`}>
            <span className={`offline-status-dot ${online ? 'online' : 'offline'}`} />
            {online ? (
              <>
                <Wifi size={14} /> Con conexión
              </>
            ) : (
              <>
                <WifiOff size={14} /> Sin conexión (Solo efectivo)
              </>
            )}
          </div>

          <span className="offline-badge">
            Pendientes: <strong>{pendingCount}</strong>
          </span>

          {reviewCount > 0 && (
            <span className="offline-badge alert">
              <AlertTriangle size={12} /> Revisión: <strong>{reviewCount}</strong>
            </span>
          )}
        </div>

        <div className="offline-pos-actions">
          {!cashIsOpen && (
            <button
              type="button"
              className="btn-offline-action primary"
              disabled={!online || busy || preparing || automatic?.status === 'waiting' || !branch}
              onClick={async () => {
                if (!branch) return;
                setBusy(true);
                try {
                  await prepareOfflinePOS(branch, Math.round(Number(initial) * 100));
                  setAutomatic(await ensureOfflinePOS(branch));
                  setMessage('Turno de caja abierto. El modo offline está disponible automáticamente.');
                } catch (error) {
                  setMessage(errorText(error));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Lock size={14} /> Abrir turno de caja
            </button>
          )}

          <button
            type="button"
            className="btn-offline-action"
            disabled={!online || busy || preparing || !branch}
            onClick={() => void sync()}
            title="Sincronizar ventas guardadas localmente hacia la nube"
          >
            <RefreshCw size={14} className={busy ? 'spin' : ''} /> Sincronizar pendientes
          </button>

          <button
            type="button"
            className="btn-offline-action"
            disabled={busy || !branch}
            onClick={async () => {
              if (!branch) return;
              try {
                const pending = canResolve && online ? await administrativeTerminalBackup(branch) : await offlinePending(branch);
                const url = URL.createObjectURL(
                  new Blob(
                    [JSON.stringify({ version: 1, sales: pending.filter((sale) => sale.status !== 'CONFIRMED') }, null, 2)],
                    { type: 'application/json' }
                  )
                );
                const link = document.createElement('a');
                link.href = url;
                link.download = 'ventas-offline-pendientes.json';
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              } catch (error) {
                setMessage(errorText(error));
              }
            }}
            title="Descargar copia de seguridad en archivo JSON"
          >
            <Download size={14} /> Respaldo JSON
          </button>
        </div>
      </div>

      {/* Barra de Notificación y Estado de Preparación */}
      <div className="offline-notification-bar">
        <p role="status" style={{ margin: 0 }}>
          {preparing
            ? 'Actualizando datos para trabajar sin conexión…'
            : automatic?.status === 'ready'
            ? '✓ Modo offline disponible automáticamente. Caja abierta.'
            : automatic?.status === 'catalog'
            ? '✓ Catálogo guardado automáticamente. Abre la caja para cobrar.'
            : automatic?.status === 'blocked'
            ? '⚠ Sincroniza o concilia las ventas pendientes para renovar los datos.'
            : automatic?.status === 'waiting'
            ? 'Preparando la aplicación para trabajar sin conexión…'
            : 'La preparación sin conexión se realiza automáticamente cuando el servidor está disponible.'}
          {message && ` — ${message}`}
        </p>
      </div>

      {/* Fondo Inicial si la caja no está abierta */}
      {!cashIsOpen && (
        <div style={{ padding: '0.85rem 1.25rem', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
          <div className="offline-form-group" style={{ maxWidth: '280px' }}>
            <label className="offline-label">Fondo inicial de caja (Bs)</label>
            <div className="offline-input-wrapper">
              <span className="offline-input-addon">Bs</span>
              <input
                type="number"
                min="0"
                step="0.01"
                className="offline-input"
                value={initial}
                onChange={(event) => setInitial(event.target.value)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Sección 1: Arqueo Provisional y Cierre de Turno */}
      <details className="offline-section">
        <summary className="offline-summary-header">
          <span className="offline-summary-title">
            <DollarSign size={16} /> Arqueo provisional de ventas offline
          </span>
          <ChevronDown size={16} color="#64748B" />
        </summary>
        <div className="offline-section-content">
          <p className="offline-helper-text">
            Este arqueo incluye las ventas offline guardadas en esta terminal. Para el cierre definitivo deben conciliarse también las ventas online y los movimientos del turno.
          </p>

          <div className="offline-form-grid">
            <div className="offline-form-group">
              <label className="offline-label">Fondo inicial registrado</label>
              <div style={{ padding: '0.5rem 0.75rem', background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>
                {Number(initial).toFixed(2)} Bs
              </div>
            </div>

            <div className="offline-form-group">
              <label className="offline-label">Efectivo contado físico (Bs)</label>
              <div className="offline-input-wrapper">
                <span className="offline-input-addon">Bs</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="offline-input"
                  value={counted}
                  onChange={(e) => setCounted(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
            <button
              type="button"
              className="btn-offline-action"
              disabled={!branch || busy || !cashIsOpen}
              onClick={async () => {
                if (!branch) return;
                setBusy(true);
                try {
                  await saveOfflineCashCount(
                    offlineContext(branch),
                    Math.round(Number(initial) * 100),
                    Math.round(Number(counted) * 100)
                  );
                  setMessage('Arqueo provisional guardado en esta terminal; falta conciliación para cerrar el turno.');
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : 'No se pudo guardar el arqueo');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <CheckCircle size={14} /> Guardar arqueo provisional
            </button>

            <button
              type="button"
              className="btn-offline-action primary"
              disabled={!online || !branch || busy || !cashIsOpen}
              onClick={async () => {
                if (!branch) return;
                setBusy(true);
                try {
                  await syncOfflinePOS(branch);
                  const result = await closeOfflineCash(branch, Math.round(Number(counted) * 100));
                  setAutomatic({ status: 'catalog' });
                  setMessage(
                    `Turno conciliado. Esperado: ${(result.expectedMinor / 100).toFixed(2)} Bs. Diferencia: ${(result.differenceMinor / 100).toFixed(2)} Bs.`
                  );
                  await refresh();
                } catch (error) {
                  setMessage(errorText(error));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Lock size={14} /> Cerrar turno de efectivo conciliado
            </button>
          </div>
        </div>
      </details>

      {/* Sección 2: Conciliación Administrativa (para Administradores y Supervisores) */}
      {canResolve && (
        <details className="offline-section">
          <summary className="offline-summary-header">
            <span className="offline-summary-title">
              <ShieldAlert size={16} /> Conciliación administrativa
            </span>
            <ChevronDown size={16} color="#64748B" />
          </summary>
          <div className="offline-section-content">
            <p className="offline-helper-text">
              Verifica el cobro y regulariza existencias mediante los movimientos de inventario existentes antes de aprobar. La aprobación respeta el precio preparado y queda auditada.
            </p>

            <div className="offline-form-grid">
              <div className="offline-form-group">
                <label className="offline-label">Justificación de recuperación *</label>
                <input
                  className="offline-input text-only"
                  placeholder="Motivo del rescate (mínimo 10 caracteres)"
                  value={recoveryNote}
                  onChange={(event) => setRecoveryNote(event.target.value)}
                />
              </div>

              <div className="offline-form-group">
                <label className="offline-label">Cargar archivo de respaldo JSON</label>
                <input
                  type="file"
                  accept="application/json"
                  className="offline-input text-only"
                  disabled={!online || busy || recoveryNote.trim().length < 10}
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    setBusy(true);
                    try {
                      if (file.size > 1_000_000) throw new Error('El respaldo supera el tamaño admitido');
                      const backup = JSON.parse(await file.text());
                      if (backup.version !== 1 || !Array.isArray(backup.sales) || backup.sales.length > 100) {
                        throw new Error('Formato de respaldo inválido o más de 100 operaciones');
                      }
                      for (const sale of backup.sales) await recoverOfflineOperation(sale, recoveryNote);
                      setRecoverySession(backup.sales.find((sale: OfflineSale) => sale.sessionId)?.sessionId || '');
                      setIncidents(await offlineIncidents());
                      setMessage('Evidencia recuperada para revisión administrativa. Aún debe conciliarse cada venta.');
                    } catch (error) {
                      setMessage(errorText(error));
                    } finally {
                      setBusy(false);
                      event.target.value = '';
                    }
                  }}
                />
              </div>

              <div className="offline-form-group">
                <label className="offline-label">Turno recuperado (UUID)</label>
                <input
                  className="offline-input text-only"
                  placeholder="UUID del turno recuperado"
                  value={recoverySession}
                  onChange={(event) => {
                    setRecoverySession(event.target.value);
                    setVerifiedRecovery(false);
                  }}
                />
              </div>

              <div className="offline-form-group">
                <label className="offline-label">Efectivo contado recuperado (Bs)</label>
                <div className="offline-input-wrapper">
                  <span className="offline-input-addon">Bs</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="offline-input"
                    value={counted}
                    onChange={(event) => setCounted(event.target.value)}
                  />
                </div>
              </div>
            </div>

            <label className="offline-checkbox-label">
              <input
                type="checkbox"
                checked={verifiedRecovery}
                onChange={(event) => setVerifiedRecovery(event.target.checked)}
              />
              <span>Verifiqué con el respaldo y los tickets que se recuperaron todas las operaciones del turno y conté el efectivo.</span>
            </label>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
              <button
                type="button"
                className="btn-offline-action primary"
                disabled={!online || busy || !verifiedRecovery || recoveryNote.trim().length < 10 || !recoverySession}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const result = await closeRecoveredOfflineCash(
                      recoverySession,
                      Math.round(Number(counted) * 100),
                      recoveryNote
                    );
                    setMessage(
                      `Turno recuperado cerrado. Esperado: ${(result.expectedMinor / 100).toFixed(2)} Bs. Diferencia: ${(result.differenceMinor / 100).toFixed(2)} Bs.`
                    );
                    setVerifiedRecovery(false);
                  } catch (error) {
                    setMessage(errorText(error));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Lock size={14} /> Cerrar turno recuperado con el efectivo contado
              </button>

              <button
                type="button"
                className="btn-offline-action"
                disabled={!online || busy}
                onClick={async () => {
                  try {
                    setIncidents(await offlineIncidents());
                  } catch (error) {
                    setMessage(errorText(error));
                  }
                }}
              >
                <RefreshCw size={14} /> Consultar incidencias
              </button>
            </div>

            {incidents.length > 0 && (
              <div style={{ marginTop: '1rem' }}>
                <strong style={{ fontSize: '0.8rem', color: '#0F172A' }}>Incidencias Detectadas ({incidents.length})</strong>
                {incidents.map((incident) => (
                  <div key={incident.id} className="offline-incident-card">
                    <div className="offline-incident-header">
                      {incident.id} · Sucursal {incident.branch_id} · {incident.response.result?.message || 'Requiere revisión'}
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        className="offline-input text-only"
                        placeholder="Justificación de aprobación (mínimo 10 caracteres)"
                        style={{ flex: 1, minWidth: '220px' }}
                        value={notes[incident.id] || ''}
                        onChange={(event) => setNotes((prev) => ({ ...prev, [incident.id]: event.target.value }))}
                      />
                      <button
                        type="button"
                        className="btn-offline-action primary"
                        disabled={!online || busy || (notes[incident.id] || '').trim().length < 10}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await resolveOfflineIncident(incident.id, notes[incident.id]);
                            setIncidents(await offlineIncidents());
                            if (branch) await syncOfflinePOS(branch);
                            await refresh();
                            setMessage('Incidencia conciliada y resolución auditada.');
                          } catch (error) {
                            setMessage(errorText(error));
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        <CheckCircle size={14} /> Aprobar venta al precio preparado
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>
      )}

      {/* Sección 3: Ventas Pendientes de Sincronización */}
      {activeIssues.length > 0 && (
        <details className="offline-section">
          <summary className="offline-summary-header">
            <span className="offline-summary-title">
              <AlertTriangle size={16} color="#D97706" /> Ventas pendientes y con incidencias ({activeIssues.length})
            </span>
            <ChevronDown size={16} color="#64748B" />
          </summary>
          <div className="offline-section-content">
            <ul className="offline-sales-list">
              {activeIssues.map((s) => (
                <li key={s.id} className="offline-sale-row">
                  <div>
                    <strong style={{ color: '#0F172A' }}>{s.id}</strong> ·{' '}
                    <span style={{ color: s.status === 'REVIEW' ? '#DC2626' : '#D97706', fontWeight: 600 }}>
                      {s.status === 'REVIEW' ? 'Requiere conciliación administrativa' : 'Pendiente de sincronización'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontWeight: 700, color: '#0F172A' }}>
                      {(s.items.reduce((sum, i) => sum + i.quantity * i.priceMinor, 0) / 100).toFixed(2)} Bs
                    </span>
                    <button type="button" className="btn-offline-action" onClick={() => printSale(s)}>
                      <FileText size={13} /> Reimprimir provisional
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}

      {/* Sección 4: Comprobantes Conciliados */}
      {confirmedSales.length > 0 && (
        <details className="offline-section">
          <summary className="offline-summary-header">
            <span className="offline-summary-title">
              <CheckCircle size={16} color="#16A34A" /> Comprobantes conciliados de esta terminal ({confirmedSales.length})
            </span>
            <ChevronDown size={16} color="#64748B" />
          </summary>
          <div className="offline-section-content">
            <ul className="offline-sales-list">
              {confirmedSales.map((sale) => (
                <li key={sale.id} className="offline-sale-row">
                  <span style={{ color: '#0F172A', fontWeight: 600 }}>Comprobante #{sale.id}</span>
                  <button type="button" className="btn-offline-action" onClick={() => printSale(sale)}>
                    <FileText size={13} /> Imprimir comprobante conciliado
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </section>
  );
}
