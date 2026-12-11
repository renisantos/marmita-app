/**
 * Motor de Cálculo Dinâmico de Zonas de Entrega
 * Ponto de Partida Oficial: Estação de Santo Amaro de Oeiras (lat: 38.6881, lng: -9.3129)
 */

import type { EcommerceSettings, DeliveryZoneConfig, MarmitaOrder } from '../types';

export const ORIGIN_SANTO_AMARO = {
  name: 'Estação de Santo Amaro de Oeiras',
  lat: 38.6881,
  lng: -9.3129,
  address: 'Largo da Estação, 2780-000 Santo Amaro de Oeiras',
};

export const ROAD_FACTOR = 1.25;

export interface LocalityOption {
  id: string;
  name: string;
  postalCodePrefix: string;
  lat: number;
  lng: number;
  preferredZone: 'zone1' | 'zone2' | 'zone3';
  freguesia: string;
  concelho: string;
}

export const KNOWN_LOCALITIES: LocalityOption[] = [
  // --- ZONA 1 (Até 6 km — Local Oeiras / Carcavelos) ---
  {
    id: 'santo_amaro',
    name: 'Santo Amaro de Oeiras',
    postalCodePrefix: '2780',
    lat: 38.6881,
    lng: -9.3129,
    preferredZone: 'zone1',
    freguesia: 'Oeiras e São Julião da Barra',
    concelho: 'Oeiras',
  },
  {
    id: 'oeiras_centro',
    name: 'Oeiras (Centro / Figueirinha / Nova Oeiras)',
    postalCodePrefix: '2780',
    lat: 38.6920,
    lng: -9.3120,
    preferredZone: 'zone1',
    freguesia: 'Oeiras e São Julião da Barra',
    concelho: 'Oeiras',
  },
  {
    id: 'paco_de_arcos',
    name: 'Paço de Arcos',
    postalCodePrefix: '2770',
    lat: 38.6980,
    lng: -9.2930,
    preferredZone: 'zone1',
    freguesia: 'Paço de Arcos',
    concelho: 'Oeiras',
  },
  {
    id: 'caxias',
    name: 'Caxias',
    postalCodePrefix: '2760',
    lat: 38.7030,
    lng: -9.2740,
    preferredZone: 'zone1',
    freguesia: 'Caxias',
    concelho: 'Oeiras',
  },
  {
    id: 'carcavelos',
    name: 'Carcavelos (Praia / Junqueiro / Quinta dos Lombos)',
    postalCodePrefix: '2775',
    lat: 38.6860,
    lng: -9.3360,
    preferredZone: 'zone1',
    freguesia: 'Carcavelos e Parede',
    concelho: 'Cascais',
  },

  // --- ZONA 2 (6 km a 15 km — Alargada Linha / Lisboa Ocidental) ---
  {
    id: 'parede',
    name: 'Parede',
    postalCodePrefix: '2775',
    lat: 38.6910,
    lng: -9.3560,
    preferredZone: 'zone2',
    freguesia: 'Carcavelos e Parede',
    concelho: 'Cascais',
  },
  {
    id: 'sao_domingos_rana',
    name: 'São Domingos de Rana (Tires / Matarraque)',
    postalCodePrefix: '2785',
    lat: 38.7110,
    lng: -9.3510,
    preferredZone: 'zone2',
    freguesia: 'São Domingos de Rana',
    concelho: 'Cascais',
  },
  {
    id: 'estoril',
    name: 'Estoril (São Pedro / Monte Estoril)',
    postalCodePrefix: '2765',
    lat: 38.7040,
    lng: -9.3970,
    preferredZone: 'zone2',
    freguesia: 'Cascais e Estoril',
    concelho: 'Cascais',
  },
  {
    id: 'cascais_centro',
    name: 'Cascais (Centro / Gandarinha / Birre)',
    postalCodePrefix: '2750',
    lat: 38.6970,
    lng: -9.4210,
    preferredZone: 'zone2',
    freguesia: 'Cascais e Estoril',
    concelho: 'Cascais',
  },
  {
    id: 'porto_salvo',
    name: 'Porto Salvo / Taguspark / Leião',
    postalCodePrefix: '2740',
    lat: 38.7180,
    lng: -9.3030,
    preferredZone: 'zone2',
    freguesia: 'Porto Salvo',
    concelho: 'Oeiras',
  },
  {
    id: 'queijas',
    name: 'Queijas',
    postalCodePrefix: '2790',
    lat: 38.7210,
    lng: -9.2590,
    preferredZone: 'zone2',
    freguesia: 'Carnaxide e Queijas',
    concelho: 'Oeiras',
  },
  {
    id: 'carnaxide',
    name: 'Carnaxide / Outorela',
    postalCodePrefix: '2790',
    lat: 38.7280,
    lng: -9.2430,
    preferredZone: 'zone2',
    freguesia: 'Carnaxide e Queijas',
    concelho: 'Oeiras',
  },
  {
    id: 'linda_a_velha',
    name: 'Linda-a-Velha',
    postalCodePrefix: '2795',
    lat: 38.7140,
    lng: -9.2390,
    preferredZone: 'zone2',
    freguesia: 'Algés, Linda-a-Velha e Cruz Quebrada',
    concelho: 'Oeiras',
  },
  {
    id: 'alges_miraflores',
    name: 'Algés / Miraflores / Cruz Quebrada',
    postalCodePrefix: '1495',
    lat: 38.7010,
    lng: -9.2300,
    preferredZone: 'zone2',
    freguesia: 'Algés, Linda-a-Velha e Cruz Quebrada',
    concelho: 'Oeiras',
  },
  {
    id: 'cacem_sao_marcos',
    name: 'Cacém / São Marcos',
    postalCodePrefix: '2735',
    lat: 38.7650,
    lng: -9.3000,
    preferredZone: 'zone2',
    freguesia: 'Cacém e São Marcos',
    concelho: 'Sintra',
  },

  // --- ZONA 3 (15 km a 25 km — Extra Lisboa / Sintra / Amadora) ---
  {
    id: 'belem_restelo',
    name: 'Lisboa (Belém / Restelo / Ajuda)',
    postalCodePrefix: '1400',
    lat: 38.6970,
    lng: -9.2060,
    preferredZone: 'zone3',
    freguesia: 'Belém',
    concelho: 'Lisboa',
  },
  {
    id: 'alcantara_santos',
    name: 'Lisboa (Alcântara / Santos / Estrela)',
    postalCodePrefix: '1300',
    lat: 38.7050,
    lng: -9.1760,
    preferredZone: 'zone3',
    freguesia: 'Alcântara',
    concelho: 'Lisboa',
  },
  {
    id: 'lisboa_centro',
    name: 'Lisboa Centro (Baixa / Chiado / Saldanha / Amoreiras)',
    postalCodePrefix: '1200',
    lat: 38.7130,
    lng: -9.1450,
    preferredZone: 'zone3',
    freguesia: 'Misericórdia / Santa Maria Maior',
    concelho: 'Lisboa',
  },
  {
    id: 'lisboa_avenidas',
    name: 'Lisboa (Avenidas Novas / Alvalade / Benfica)',
    postalCodePrefix: '1000',
    lat: 38.7350,
    lng: -9.1450,
    preferredZone: 'zone3',
    freguesia: 'Avenidas Novas',
    concelho: 'Lisboa',
  },
  {
    id: 'alcabideche',
    name: 'Alcabideche / Malveira da Serra',
    postalCodePrefix: '2645',
    lat: 38.7320,
    lng: -9.4120,
    preferredZone: 'zone3',
    freguesia: 'Alcabideche',
    concelho: 'Cascais',
  },
  {
    id: 'amadora_alfragide',
    name: 'Amadora / Alfragide / Damaia',
    postalCodePrefix: '2700',
    lat: 38.7530,
    lng: -9.2300,
    preferredZone: 'zone3',
    freguesia: 'Venteira / Alfragide',
    concelho: 'Amadora',
  },
  {
    id: 'sintra_mem_martins',
    name: 'Sintra / Algueirão - Mem Martins / Rio de Mouro',
    postalCodePrefix: '2725',
    lat: 38.7960,
    lng: -9.3450,
    preferredZone: 'zone3',
    freguesia: 'Algueirão-Mem Martins',
    concelho: 'Sintra',
  },
  {
    id: 'odivelas',
    name: 'Odivelas / Ramada',
    postalCodePrefix: '2675',
    lat: 38.7920,
    lng: -9.1830,
    preferredZone: 'zone3',
    freguesia: 'Odivelas',
    concelho: 'Odivelas',
  },
];

/**
 * Distância Haversine em km entre dois pontos geográficos
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Raio da Terra em km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calcula distância estimada por estrada aplicando fator rodoviário de 1.25x
 */
export function estimateRoadDistanceKm(targetLat: number, targetLng: number): number {
  const straightLine = haversineDistanceKm(
    ORIGIN_SANTO_AMARO.lat,
    ORIGIN_SANTO_AMARO.lng,
    targetLat,
    targetLng
  );
  return Number((straightLine * ROAD_FACTOR).toFixed(1));
}

/**
 * Encontra a localidade mais próxima ou correspondente a partir do código postal ou ID
 */
export function resolveLocality(
  postalCode?: string,
  localityId?: string,
  rawAddress?: string
): LocalityOption | null {
  if (localityId) {
    const found = KNOWN_LOCALITIES.find((l) => l.id === localityId);
    if (found) return found;
  }

  const cleanCp = String(postalCode || '').trim();
  const cpPrefix = cleanCp.slice(0, 4);

  if (cpPrefix) {
    // Procura exata por prefixo
    const matches = KNOWN_LOCALITIES.filter((l) => l.postalCodePrefix === cpPrefix);
    if (matches.length > 0) {
      // Se houver mais de uma, tenta desambiguar com o texto da morada
      if (rawAddress && matches.length > 1) {
        const textLower = rawAddress.toLowerCase();
        const bestMatch = matches.find((m) =>
          textLower.includes(m.name.toLowerCase().split(' ')[0])
        );
        if (bestMatch) return bestMatch;
      }
      return matches[0];
    }
  }

  // Fallback por texto da morada
  if (rawAddress) {
    const textLower = rawAddress.toLowerCase();
    for (const loc of KNOWN_LOCALITIES) {
      const firstWord = loc.name.toLowerCase().split('(')[0].trim();
      if (textLower.includes(firstWord)) {
        return loc;
      }
    }
  }

  return null;
}

/**
 * Verifica se a entrega está no período noturno (00:00 às 06:00 por padrão)
 */
export function isNightDeliveryTime(
  timeWindow?: string,
  nightStart = '00:00',
  nightEnd = '06:00',
  active = true
): boolean {
  if (!active) return false;

  const parseMinutes = (tStr: string): number => {
    const [h, m] = tStr.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  const startMin = parseMinutes(nightStart);
  const endMin = parseMinutes(nightEnd);

  // 1. Verificar se a janela horária especifica horário noturno
  if (timeWindow) {
    const twLower = timeWindow.toLowerCase();
    if (
      twLower.includes('ceia') ||
      twLower.includes('madrugada') ||
      twLower.includes('noturn') ||
      twLower.includes('00:') ||
      twLower.includes('01:') ||
      twLower.includes('02:') ||
      twLower.includes('03:') ||
      twLower.includes('04:') ||
      twLower.includes('05:')
    ) {
      return true;
    }

    const matchTime = timeWindow.match(/(\d{1,2}):(\d{2})/);
    if (matchTime) {
      const windowMin = Number(matchTime[1]) * 60 + Number(matchTime[2]);
      if (startMin < endMin) {
        if (windowMin >= startMin && windowMin < endMin) return true;
      } else {
        // Ex: 23:00 às 06:00
        if (windowMin >= startMin || windowMin < endMin) return true;
      }
    }
  }

  // 2. Se for entrega imediata / sem horário explícito, verifica hora atual de Lisboa
  try {
    const lisbonNowStr = new Date().toLocaleString('en-US', { timeZone: 'Europe/Lisbon' });
    const lisbonDate = new Date(lisbonNowStr);
    const currentMin = lisbonDate.getHours() * 60 + lisbonDate.getMinutes();

    if (startMin < endMin) {
      return currentMin >= startMin && currentMin < endMin;
    } else {
      return currentMin >= startMin || currentMin < endMin;
    }
  } catch {
    const now = new Date();
    const currentMin = now.getHours() * 60 + now.getMinutes();
    return currentMin >= startMin && currentMin < endMin;
  }
}

export interface DeliveryCalculationInput {
  address?: string;
  postalCode?: string;
  localityId?: string;
  subtotal: number;
  timeWindow?: string;
  settings?: EcommerceSettings;
}

export interface DeliveryCalculationResult {
  isDeliverable: boolean;
  zoneId: 'zone1' | 'zone2' | 'zone3' | 'out_of_range';
  zoneName: string;
  estimatedDistanceKm: number;
  baseDeliveryFee: number;
  finalDeliveryFee: number;
  isNightRate: boolean;
  nightSurchargeAmount: number;
  minOrderRequired: number;
  minOrderReached: boolean;
  minOrderDifference: number;
  isFreeDelivery: boolean;
  breakdownText: string;
  errorMessage?: string;
  detectedLocality?: string;
}

/**
 * Motor principal de cálculo dinâmico da entrega
 */
export function calculateDeliveryZone(
  input: DeliveryCalculationInput
): DeliveryCalculationResult {
  const {
    address = '',
    postalCode = '',
    localityId = '',
    subtotal = 0,
    timeWindow = '',
    settings,
  } = input;

  // Obter configurações ativas de zonas (com fallbacks seguros padrão)
  const zone1Cfg: DeliveryZoneConfig = settings?.zone1 || {
    maxKm: 6,
    fee: 5,
    minOrder: 0,
    name: 'Zona 1 (Até 6 km — Local)',
  };

  const zone2Cfg: DeliveryZoneConfig = settings?.zone2 || {
    maxKm: 15,
    fee: 10,
    minOrder: 20,
    name: 'Zona 2 (6 km a 15 km — Alargada)',
  };

  const zone3Cfg: DeliveryZoneConfig = settings?.zone3 || {
    maxKm: 25,
    fee: 15,
    minOrder: 30,
    name: 'Zona 3 (15 km a 25 km — Extra)',
  };

  const freeDeliveryThreshold = settings?.freeDeliveryThreshold ?? 40;
  const nightPercent = settings?.nightSurchargePercent ?? 50;
  const nightStart = settings?.nightStart ?? '00:00';
  const nightEnd = settings?.nightEnd ?? '06:00';
  const nightActive = settings?.nightSurchargeActive ?? true;

  // Identificar localidade conhecida
  const matchedLocality = resolveLocality(postalCode, localityId, address);

  let distanceKm = 4.0; // fallback padrão (Zona 1) se nada for preenchido
  let assignedZone: 'zone1' | 'zone2' | 'zone3' | 'out_of_range' = 'zone1';

  if (matchedLocality) {
    distanceKm = estimateRoadDistanceKm(matchedLocality.lat, matchedLocality.lng);

    // Usa a zona preferida da localidade tabelada ou a distância calculada
    if (matchedLocality.preferredZone === 'zone1' && distanceKm <= zone1Cfg.maxKm + 1.5) {
      assignedZone = 'zone1';
    } else if (matchedLocality.preferredZone === 'zone2' && distanceKm <= zone2Cfg.maxKm + 2.0) {
      assignedZone = 'zone2';
    } else if (matchedLocality.preferredZone === 'zone3' && distanceKm <= zone3Cfg.maxKm + 3.0) {
      assignedZone = 'zone3';
    } else {
      if (distanceKm <= zone1Cfg.maxKm) assignedZone = 'zone1';
      else if (distanceKm <= zone2Cfg.maxKm) assignedZone = 'zone2';
      else if (distanceKm <= zone3Cfg.maxKm) assignedZone = 'zone3';
      else assignedZone = 'out_of_range';
    }
  } else if (postalCode.trim() || address.trim()) {
    // Estimativa genérica por código postal desconhecido
    const cpPrefix = parseInt(postalCode.slice(0, 4), 10);
    if (!isNaN(cpPrefix)) {
      if ([2780, 2770, 2760, 2775].includes(cpPrefix)) {
        assignedZone = 'zone1';
        distanceKm = 4.2;
      } else if ([2765, 2750, 2790, 2795, 1495, 2740, 2735, 2785].includes(cpPrefix)) {
        assignedZone = 'zone2';
        distanceKm = 10.5;
      } else if (
        [1300, 1400, 1200, 1000, 1100, 1500, 1600, 2645, 2725, 2710, 2700, 2675].includes(cpPrefix)
      ) {
        assignedZone = 'zone3';
        distanceKm = 18.0;
      } else {
        assignedZone = 'out_of_range';
        distanceKm = 30.0;
      }
    }
  }

  // Fora da Área de Entrega (> 25 km)
  if (assignedZone === 'out_of_range' || distanceKm > zone3Cfg.maxKm) {
    return {
      isDeliverable: false,
      zoneId: 'out_of_range',
      zoneName: 'Fora de Área (> 25 km)',
      estimatedDistanceKm: distanceKm,
      baseDeliveryFee: 0,
      finalDeliveryFee: 0,
      isNightRate: false,
      nightSurchargeAmount: 0,
      minOrderRequired: 0,
      minOrderReached: true,
      minOrderDifference: 0,
      isFreeDelivery: false,
      breakdownText: 'Distância superior ao limite de entrega direta.',
      errorMessage:
        'Entrega indisponível para esta distância (> 25 km). Sugerimos levantamento Takeaway em Santo Amaro, Oeiras.',
      detectedLocality: matchedLocality?.name,
    };
  }

  // Configuração da zona atribuída
  const currentZoneConfig =
    assignedZone === 'zone1' ? zone1Cfg : assignedZone === 'zone2' ? zone2Cfg : zone3Cfg;

  const baseFee = currentZoneConfig.fee;
  const minOrderRequired = currentZoneConfig.minOrder;
  const minOrderReached = subtotal >= minOrderRequired;
  const minOrderDifference = Number(Math.max(0, minOrderRequired - subtotal).toFixed(2));

  // Verifica taxa noturna (+50% após meia-noite)
  const isNight = isNightDeliveryTime(timeWindow, nightStart, nightEnd, nightActive);
  const nightMultiplier = isNight ? nightPercent / 100 : 0;
  const nightSurchargeAmount = Number((baseFee * nightMultiplier).toFixed(2));

  // Verifica isenção de entrega grátis
  const isFreeDelivery = freeDeliveryThreshold > 0 && subtotal >= freeDeliveryThreshold;

  // Se entrega for grátis, isenta a taxa base. No horário noturno, o cliente paga apenas o adicional noturno (+50%).
  let finalDeliveryFee = 0;
  if (isFreeDelivery) {
    finalDeliveryFee = isNight ? nightSurchargeAmount : 0;
  } else {
    finalDeliveryFee = Number((baseFee + nightSurchargeAmount).toFixed(2));
  }

  // Texto explicativo do cálculo
  let breakdownText = `${baseFee.toFixed(2)} € (Base ${currentZoneConfig.name})`;
  if (isNight) {
    breakdownText += ` + ${nightSurchargeAmount.toFixed(2)} € (+${nightPercent}% Taxa Noturna após 00h00)`;
  }
  if (isFreeDelivery) {
    breakdownText += isNight
      ? ' [Taxa Base Isenta por Encomenda Superior a €' + freeDeliveryThreshold + ']'
      : ' [Entrega Grátis por Encomenda Superior a €' + freeDeliveryThreshold + ']';
  }

  return {
    isDeliverable: true,
    zoneId: assignedZone,
    zoneName: currentZoneConfig.name,
    estimatedDistanceKm: distanceKm,
    baseDeliveryFee: baseFee,
    finalDeliveryFee,
    isNightRate: isNight,
    nightSurchargeAmount,
    minOrderRequired,
    minOrderReached,
    minOrderDifference,
    isFreeDelivery,
    breakdownText,
    detectedLocality: matchedLocality?.name,
  };
}

export const calculateDeliveryFee = calculateDeliveryZone;

/**
 * Roteirização Inteligente de Entregas
 * Agrupa as encomendas por janela horária e ordena por proximidade/zona.
 */
export function sortOrdersForDeliveryRoute(orders: MarmitaOrder[]): MarmitaOrder[] {
  return [...orders].sort((a, b) => {
    // 1. Agrupar por janela horária (Almoço, Jantar, etc.)
    const windowA = a.timeWindow || '';
    const windowB = b.timeWindow || '';
    if (windowA !== windowB) {
      // Prioridade: Almoço antes de Jantar, etc. Alfabeto serve como aproximação, mas podemos forçar
      return windowA.localeCompare(windowB);
    }
    
    // 2. Ordenar por Zona de Entrega (Zona 1 -> Zona 2 -> Zona 3 -> NOTURNO)
    const zoneA = a.deliveryZone || 'Z9';
    const zoneB = b.deliveryZone || 'Z9';
    if (zoneA !== zoneB) {
      return zoneA.localeCompare(zoneB);
    }
    
    // 3. Ordenar por Distância (coordenadas/distância real calculada a partir do centro)
    const distA = a.estimatedDistanceKm || 0;
    const distB = b.estimatedDistanceKm || 0;
    return distA - distB;
  });
}
