import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

export const LojaScene: React.FC<{ titulo?: string; receita?: string; resultado?: string }> = ({
  titulo = 'Simulação Loja-001 (Adaptador Remotion)',
  receita = 'R$ 7.990',
  resultado = '−R$ 110',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleOpacity = interpolate(frame, [0, 0.7 * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const barProgress = interpolate(frame, [0.4 * fps, 2.4 * fps], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const cardScale = interpolate(frame, [0, 0.9 * fps], [0.94, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0b1120',
        color: '#f8fafc',
        fontFamily: 'Lato, Noto Sans, DejaVu Sans, sans-serif',
        padding: 72,
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div
          style={{
            border: '2px solid #f59e0b',
            color: '#fde68a',
            padding: '10px 24px',
            borderRadius: 999,
            fontSize: 22,
            fontWeight: 800,
          }}
        >
          EXEMPLO FICTÍCIO • MOTOR ALTERNATIVO REMOTION
        </div>
        <div style={{ fontSize: 22, color: '#94a3b8' }}>Q {frame}</div>
      </div>

      <div style={{ opacity: titleOpacity, scale: cardScale }}>
        <div style={{ fontSize: 56, fontWeight: 900, lineHeight: 1.08 }}>{titulo}</div>
        <div style={{ display: 'flex', gap: 36, marginTop: 42 }}>
          <div style={{ flex: 1, backgroundColor: '#132a23', border: '3px solid #10b981', borderRadius: 24, padding: 36 }}>
            <div style={{ fontSize: 24, color: '#94a3b8' }}>FATURAMENTO</div>
            <div style={{ fontSize: 72, fontWeight: 900, color: '#34d399', marginTop: 10 }}>{receita}</div>
          </div>
          <div style={{ flex: 1, backgroundColor: '#2a1319', border: '3px solid #ef4444', borderRadius: 24, padding: 36 }}>
            <div style={{ fontSize: 24, color: '#94a3b8' }}>RESULTADO</div>
            <div style={{ fontSize: 72, fontWeight: 900, color: '#f87171', marginTop: 10 }}>{resultado}</div>
          </div>
        </div>
        <div style={{ marginTop: 42, height: 32, backgroundColor: '#1e293b', borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${barProgress}%`, backgroundColor: '#f59e0b' }} />
        </div>
      </div>

      <div style={{ fontSize: 24, color: '#94a3b8' }}>
        Adaptador React/Remotion verificado localmente (sem renderização dupla do episódio completo).
      </div>
    </AbsoluteFill>
  );
};
