export function buildShortPlatformCaption(params: {
  titulo: string;
  gancho?: string;
  tags?: string[];
  comentarioFixado?: string;
  plataforma: 'tiktok' | 'instagram';
}): string {
  const cleanTags = (params.tags || ['negocios', 'financas', 'consumo', 'dinheiro', 'educacao'])
    .map((t) => '#' + t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ''))
    .filter((t) => t.length >= 3)
    .slice(0, params.plataforma === 'tiktok' ? 5 : 8);

  if (params.plataforma === 'tiktok') {
    const line = `${params.titulo.trim()} ${cleanTags.join(' ')}`.trim();
    return line.slice(0, 150);
  }
  return [
    params.titulo.trim(),
    '',
    params.gancho?.trim() || 'Confira a conta passo a passo sem enrolação.',
    '',
    params.comentarioFixado?.trim() || 'Comente qual variável você quer ver analisada no próximo vídeo.',
    '',
    cleanTags.join(' '),
  ].join('\n').slice(0, 2200);
}
