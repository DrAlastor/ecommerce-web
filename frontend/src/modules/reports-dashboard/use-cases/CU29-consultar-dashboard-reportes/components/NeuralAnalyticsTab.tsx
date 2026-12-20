/**
 * @file NeuralAnalyticsTab.tsx
 * @caso-de-uso CU29 — Consultar Dashboard (Redes Neuronales Reales con PyTorch & scikit-learn)
 * @subsistema Inteligencia de Negocios y Reportes
 * @capa Presentación (React)
 * @descripcion Contenedor del módulo de Decisiones y ML con los 3 modelos neuronales reales:
 * 1. Supervisado: Demanda semanal y reabastecimiento (MLP PyTorch + backtesting vs líneas base).
 * 2. No Supervisado: Segmentación de clientes (Autoencoder PyTorch 8->6->2->6->8 + K-Means++).
 * 3. No Supervisado: Detección de anomalías operativas (Autoencoder PyTorch + umbral MSE p95).
 */

import React, { useState } from 'react';
import {
  TrendingUp,
  Network,
  ShieldAlert,
  Cpu,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { DemandForecastingView } from './DemandForecastingView';
import { RfmSegmentationView } from './RfmSegmentationView';
import { AnomalyDetectionView } from './AnomalyDetectionView';
import { reportsService } from '../services/reports.service';

interface NeuralAnalyticsTabProps {
  branches?: { id_sucursal: number; nombre: string }[];
}

type MlSubTab = 'supervisado' | 'nosupervisado' | 'anomalias';

export const NeuralAnalyticsTab: React.FC<NeuralAnalyticsTabProps> = ({ branches = [] }) => {
  const [activeSubTab, setActiveSubTab] = useState<MlSubTab>('supervisado');
  const [training, setTraining] = useState<boolean>(false);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; message: string } | null>(null);

  const handleTrainAll = async (branchId?: number) => {
    try {
      setTraining(true);
      setFeedback(null);
      const res = await reportsService.trainMlModels(branchId ? { branchId } : undefined);
      const readyCount = Object.values(res.runs || {}).filter((r) => r.status === 'READY').length;
      const totalCount = Object.keys(res.runs || {}).length;
      setFeedback({
        type: 'ok',
        message: `Entrenamiento completado (${readyCount}/${totalCount} modelos con datos suficientes). Resultados guardados en PostgreSQL.`,
      });
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'No se pudo entrenar en ml-service (PyTorch). Verifica que el microservicio esté activo.';
      setFeedback({ type: 'error', message: Array.isArray(msg) ? msg.join(', ') : String(msg) });
    } finally {
      setTraining(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* Barra superior con selector de redes neuronales y acción de entrenamiento real */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          backgroundColor: '#FFFFFF',
          padding: '0.7rem 0.9rem',
          borderRadius: '10px',
          border: '1px solid #EAE6DF',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveSubTab('supervisado')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '7px',
              border: activeSubTab === 'supervisado' ? '1px solid #1D4ED8' : '1px solid transparent',
              backgroundColor: activeSubTab === 'supervisado' ? '#EFF6FF' : 'transparent',
              color: activeSubTab === 'supervisado' ? '#1D4ED8' : '#736B63',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <TrendingUp size={15} />
            <span>Supervisado: Demanda (MLP)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('nosupervisado')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '7px',
              border: activeSubTab === 'nosupervisado' ? '1px solid #059669' : '1px solid transparent',
              backgroundColor: activeSubTab === 'nosupervisado' ? '#ECFDF5' : 'transparent',
              color: activeSubTab === 'nosupervisado' ? '#047857' : '#736B63',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Network size={15} />
            <span>No Supervisado: Segmentación (AE + K-Means)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('anomalias')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '7px',
              border: activeSubTab === 'anomalias' ? '1px solid #B45309' : '1px solid transparent',
              backgroundColor: activeSubTab === 'anomalias' ? '#FFFBEB' : 'transparent',
              color: activeSubTab === 'anomalias' ? '#B45309' : '#736B63',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <ShieldAlert size={15} />
            <span>No Supervisado: Anomalías (Autoencoder)</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', color: '#5A524A', fontWeight: 600 }}>
            <Cpu size={14} />
            <span>PyTorch CPU + scikit-learn</span>
          </div>
          <button
            type="button"
            onClick={() => handleTrainAll()}
            disabled={training}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.9rem',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: training ? '#A89F94' : '#1C1510',
              color: '#FFFFFF',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: training ? 'not-allowed' : 'pointer',
            }}
          >
            <RefreshCw size={14} style={training ? { animation: 'spin 1s linear infinite' } : undefined} />
            <span>{training ? 'Entrenando...' : 'Entrenar Modelos'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 0.9rem',
            borderRadius: '8px',
            border: feedback.type === 'ok' ? '1px solid #A7F3D0' : '1px solid #FCA5A5',
            backgroundColor: feedback.type === 'ok' ? '#ECFDF5' : '#FEF2F2',
            color: feedback.type === 'ok' ? '#065F46' : '#991B1B',
            fontSize: '0.82rem',
            fontWeight: 500,
          }}
        >
          {feedback.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.message}</span>
        </div>
      )}

      {activeSubTab === 'supervisado' && (
        <DemandForecastingView
          branches={branches}
          refreshKey={refreshKey}
          onTrain={handleTrainAll}
          training={training}
        />
      )}
      {activeSubTab === 'nosupervisado' && (
        <RfmSegmentationView
          refreshKey={refreshKey}
          onTrain={() => handleTrainAll()}
          training={training}
        />
      )}
      {activeSubTab === 'anomalias' && (
        <AnomalyDetectionView
          refreshKey={refreshKey}
          onTrain={() => handleTrainAll()}
          training={training}
        />
      )}
    </div>
  );
};
