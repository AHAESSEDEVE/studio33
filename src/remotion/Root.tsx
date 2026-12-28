import React from 'react';
import { Composition } from 'remotion';
import { LojaScene } from './LojaScene.tsx';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="LojaSceneTeste"
      component={LojaScene}
      durationInFrames={90}
      fps={30}
      width={1280}
      height={720}
      defaultProps={{
        titulo: 'Como uma loja fatura R$ 7.990 e perde R$ 110?',
        receita: 'R$ 7.990',
        resultado: '−R$ 110',
      }}
    />
  );
};
