import React from 'react';
import { Database, RefreshCw, BrainCircuit } from 'lucide-react';

interface MlEmptyStateProps {
  status: 'NOT_TRAINED' | 'INSUFFICIENT_DATA';
  title: string;
  reason?: string | null;
  onTrain?: () => void;
  training?: boolean;
  extra?: React.ReactNode;
}

export const MlEmptyState: React.FC<MlEmptyStateProps> = ({
  status,
  title,
  reason,
  onTrain,
  training,
  extra,
}) => {
  const isInsufficient = status === 'INSUFFICIENT_DATA';
  return (
    <div
      style={{
        padding: '2.75rem 2rem',
        textAlign: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: '12px',
        border: isInsufficient ? '1px solid #FDE68A' : '1px solid #EAE6DF',
      }}
    >
      <div
        style={{
          width: '48px',
          height: '48px',
          borderRadius: '12px',
          backgroundColor: isInsufficient ? '#FFFBEB' : '#F7F3EE',
          color: isInsufficient ? '#B45309' : '#8B5E34',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '0.85rem',
        }}
      >
        {isInsufficient ? <Database size={22} /> : <BrainCircuit size={22} />}
      </div>
      <h4 style={{ margin: '0 0 0.45rem', color: '#1C1510', fontSize: '1.02rem', fontWeight: 700 }}>
        {title}
      </h4>
      <p style={{ margin: '0 auto 1.1rem', maxWidth: '560px', color: '#5A524A', fontSize: '0.85rem', lineHeight: 1.5 }}>
        {reason ||
          (isInsufficient
            ? 'La empresa aún no acumula suficiente historial real para entrenar este modelo sin inventar datos.'
            : 'Este modelo aún no tiene una corrida registrada en PostgreSQL para la empresa actual.')}
      </p>
      {extra}
      {onTrain && (
        <button
          type="button"
          onClick={onTrain}
          disabled={training}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.5rem 1.1rem',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: training ? '#A89F94' : '#1C1510',
            color: '#FFFFFF',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: training ? 'not-allowed' : 'pointer',
          }}
        >
          <RefreshCw size={14} style={training ? { animation: 'spin 1s linear infinite' } : undefined} />
          <span>{training ? 'Entrenando en PyTorch...' : 'Entrenar ahora'}</span>
        </button>
      )}
    </div>
  );
};
