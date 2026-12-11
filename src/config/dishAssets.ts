/**
 * GUIA DE ESTILO VISUAL DAS IMAGENS DOS PRATOS (MARMITA APP)
 * ---------------------------------------------------------------------------
 * Estilo Canónico:
 *   "Minimalist clean outline vector icon of <PRATO>, crisp dark slate #1E293B
 *    outline strokes matching modern diet nutrition line icon style, subtle warm
 *    terracotta/amber/sage flat pastel color accents inside the linework, centered
 *    with generous padding on a pure solid white #FFFFFF background, flat 2D UI
 *    app icon, no text, no shadows, no borders."
 *
 * Como adicionar novos pratos no futuro:
 *   1. Coloque o ficheiro em `public/assets/dishes/<nome-do-prato>.jpg` (ou .png).
 *   2. Registe uma entrada em `DISH_ICON_PRESETS` abaixo para ficar selecionável
 *      diretamente no modal de criação/edição de ementa do Super Admin.
 *   3. Ou cole qualquer URL HTTPS diretamente no campo "URL / Ícone do Prato".
 */
export const DISH_VISUAL_STYLE_GUIDE = {
  strokeColor: '#1E293B',
  cardBackground: '#FFFFFF',
  accentPalette: ['#EA580C', '#F59E0B', '#65A30D', '#E11D48'],
  containerClass:
    'bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.05)]',
  recommendedPromptTemplate:
    'Minimalist clean outline vector icon of [DISH DESCRIPTION], crisp dark slate #1E293B outline strokes matching modern diet nutrition line icon style, subtle warm pastel color accents inside the linework, centered on pure white #FFFFFF background, flat 2D UI app icon, no text',
} as const;

export interface DishIconPreset {
  id: string;
  label: string;
  url: string;
}

export const DISH_ICON_PRESETS: DishIconPreset[] = [
  {
    id: 'frango-grelhado',
    label: 'Frango & Brócolos',
    url: '/assets/dishes/frango-grelhado.jpg',
  },
  {
    id: 'salmao-batata',
    label: 'Salmão & Espargos',
    url: '/assets/dishes/salmao-batata.jpg',
  },
  {
    id: 'carne-estufada',
    label: 'Estufado Caseiro',
    url: '/assets/dishes/carne-estufada.jpg',
  },
  {
    id: 'bowl-vegetariana',
    label: 'Bowl Vegetariana',
    url: '/assets/dishes/bowl-vegetariana.jpg',
  },
  {
    id: 'bacalhau-saudavel',
    label: 'Bacalhau Saudável',
    url: '/assets/dishes/bacalhau-saudavel.jpg',
  },
  {
    id: 'peru-massa',
    label: 'Peru & Massa',
    url: '/assets/dishes/peru-massa.jpg',
  },
];

export function resolveDishAssetUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  if (trimmed.startsWith('/')) {
    if (base && trimmed.startsWith(`${base}/`)) {
      return trimmed;
    }
    return `${base}${trimmed}`;
  }
  return `${base}/${trimmed}`;
}
