import re

with open("src/utils/deliveryCalculator.ts", "r", encoding="utf-8") as f:
    content = f.read()

new_func = """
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
"""

if "sortOrdersForDeliveryRoute" not in content:
    content += new_func
    
    # Also need to add import if MarmitaOrder is not imported
    if "MarmitaOrder" not in content:
        content = content.replace("import type { EcommerceSettings, DeliveryZoneConfig } from '../types';", "import type { EcommerceSettings, DeliveryZoneConfig, MarmitaOrder } from '../types';")
    else:
        content = content.replace("import type { EcommerceSettings, DeliveryZoneConfig }", "import type { EcommerceSettings, DeliveryZoneConfig, MarmitaOrder }")

    with open("src/utils/deliveryCalculator.ts", "w", encoding="utf-8") as f:
        f.write(content)
