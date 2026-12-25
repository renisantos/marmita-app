import React from 'react';
import type { ManualMockup } from '../utils/manualLatex';

interface Props {
  mockup: ManualMockup;
}

export const ManualScreenVector: React.FC<Props> = ({ mockup }) => {
  const renderBody = () => {
    switch (mockup.screen) {
      case 'admin_dashboard':
        return (
          <>
            <rect x="24" y="18" width="472" height="34" rx="8" fill="#1E3A5F" />
            <text x="40" y="40" fill="#FFFFFF" fontSize="13" fontWeight="700">
              Admin Hub • Ementa | Stock | Pedidos | POS | Clientes | Definições
            </text>
            <rect x="24" y="64" width="148" height="58" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="38" y="86" fill="#64748B" fontSize="10" fontWeight="700">PEDIDOS HOJE</text>
            <text x="38" y="110" fill="#1E3A5F" fontSize="18" fontWeight="800">42</text>
            <rect x="186" y="64" width="148" height="58" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="200" y="86" fill="#64748B" fontSize="10" fontWeight="700">FIADO ABERTO</text>
            <text x="200" y="110" fill="#D97706" fontSize="18" fontWeight="800">200,00 €</text>
            <rect x="348" y="64" width="148" height="58" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="362" y="86" fill="#64748B" fontSize="10" fontWeight="700">STOCK CRÍTICO</text>
            <text x="362" y="110" fill="#15803D" fontSize="18" fontWeight="800">2</text>
            <rect x="24" y="134" width="472" height="28" rx="8" fill="#FFFBEB" stroke="#FDE68A" />
            <text x="40" y="153" fill="#92400E" fontSize="11" fontWeight="700">
              Fluxo: Ementa & Stock -&gt; Pedidos/POS -&gt; Entrega -&gt; Liquidação &amp; Fecho
            </text>
          </>
        );
      case 'login_key':
        return (
          <>
            <rect x="24" y="18" width="472" height="34" rx="8" fill="#1E3A5F" />
            <text x="40" y="40" fill="#FFFFFF" fontSize="13" fontWeight="700">
              Marmita App — Acesso por Chave
            </text>
            <rect x="96" y="72" width="328" height="92" rx="12" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="116" y="96" fill="#64748B" fontSize="11" fontWeight="700">
              CHAVE DE ACESSO
            </text>
            <rect x="116" y="106" width="204" height="34" rx="8" fill="#F8FAFC" stroke="#94A3B8" />
            <text x="128" y="128" fill="#0F172A" fontSize="12" fontFamily="monospace">
              MRM-8F3K2A
            </text>
            <rect x="330" y="106" width="74" height="34" rx="8" fill="#D97706" />
            <text x="348" y="128" fill="#FFFFFF" fontSize="12" fontWeight="700">
              Entrar
            </text>
          </>
        );
      case 'stock_grid':
        return (
          <>
            <rect x="24" y="18" width="472" height="34" rx="8" fill="#0F172A" />
            <text x="40" y="40" fill="#FFFFFF" fontSize="13" fontWeight="700">
              Stock Diário • Alterações Pendentes: 1
            </text>
            <rect x="24" y="66" width="472" height="44" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="38" y="93" fill="#0F172A" fontSize="12" fontWeight="700">
              Frango Assado c/ Arroz
            </text>
            <rect x="312" y="75" width="28" height="26" rx="6" fill="#E2E8F0" />
            <text x="323" y="93" fill="#0F172A" fontSize="13">-</text>
            <text x="354" y="93" fill="#1E3A5F" fontSize="12" fontWeight="700">18</text>
            <rect x="380" y="75" width="28" height="26" rx="6" fill="#E2E8F0" />
            <text x="390" y="93" fill="#0F172A" fontSize="13">+</text>
            <rect x="420" y="75" width="62" height="26" rx="6" fill="#DCFCE7" />
            <text x="435" y="92" fill="#166534" fontSize="11" fontWeight="700">Ativo</text>
            <rect x="356" y="124" width="140" height="34" rx="8" fill="#D97706" />
            <text x="378" y="146" fill="#FFFFFF" fontSize="12" fontWeight="700">
              Guardar Stock
            </text>
          </>
        );
      case 'customer_key':
        return (
          <>
            <rect x="24" y="18" width="472" height="34" rx="8" fill="#1E3A5F" />
            <text x="40" y="40" fill="#FFFFFF" fontSize="13" fontWeight="700">
              Ficha do Cliente • Rubens (930 494 449)
            </text>
            <rect x="24" y="66" width="472" height="96" rx="12" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="40" y="92" fill="#64748B" fontSize="11" fontWeight="700">CHAVE DE ACESSO</text>
            <rect x="40" y="102" width="230" height="36" rx="8" fill="#F1F5F9" stroke="#CBD5E1" />
            <text x="54" y="125" fill="#0F172A" fontSize="12" fontFamily="monospace">MRM-4D9P1Q</text>
            <rect x="282" y="102" width="104" height="36" rx="8" fill="#D97706" />
            <text x="298" y="125" fill="#FFFFFF" fontSize="12" fontWeight="700">Gerar chave</text>
            <rect x="396" y="102" width="84" height="36" rx="8" fill="#1E3A5F" />
            <text x="414" y="125" fill="#FFFFFF" fontSize="12" fontWeight="700">Guardar</text>
          </>
        );
      case 'kitchen_queue':
        return (
          <>
            <rect x="24" y="20" width="146" height="136" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="38" y="44" fill="#1E3A5F" fontSize="12" fontWeight="700">Recebido (2)</text>
            <rect x="38" y="58" width="118" height="34" rx="6" fill="#F8FAFC" stroke="#E2E8F0" />
            <text x="46" y="79" fill="#0F172A" fontSize="11">#104 • 2x Bacalhau</text>
            <rect x="187" y="20" width="146" height="136" rx="10" fill="#FFFFFF" stroke="#D97706" />
            <text x="201" y="44" fill="#B45309" fontSize="12" fontWeight="700">Em Preparação (1)</text>
            <rect x="201" y="58" width="118" height="34" rx="6" fill="#FFFBEB" stroke="#FDE68A" />
            <text x="209" y="79" fill="#0F172A" fontSize="11">#103 • 3x Carne</text>
            <rect x="350" y="20" width="146" height="136" rx="10" fill="#FFFFFF" stroke="#16A34A" />
            <text x="364" y="44" fill="#15803D" fontSize="12" fontWeight="700">Pronto (4)</text>
            <rect x="364" y="58" width="118" height="34" rx="6" fill="#F0FDF4" stroke="#BBF7D0" />
            <text x="372" y="79" fill="#0F172A" fontSize="11">#102 • Expedição</text>
          </>
        );
      case 'courier_route':
        return (
          <>
            <rect x="24" y="20" width="472" height="136" rx="12" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="42" y="48" fill="#1E3A5F" fontSize="13" fontWeight="700">Pedido #102 • Santo Amaro, Oeiras</text>
            <text x="42" y="72" fill="#475569" fontSize="12">Rua Principal 12, 2.º Esq • Tel: 912 345 678</text>
            <rect x="42" y="90" width="160" height="28" rx="6" fill="#FEF3C7" />
            <text x="54" y="109" fill="#92400E" fontSize="11" fontWeight="700">Cobrar: 18,50 € (MB WAY)</text>
            <rect x="330" y="90" width="148" height="38" rx="8" fill="#15803D" />
            <text x="352" y="114" fill="#FFFFFF" fontSize="12" fontWeight="700">Confirmar Entrega</text>
          </>
        );
      case 'credit_ledger':
        return (
          <>
            <rect x="24" y="22" width="472" height="62" rx="12" fill="#FFFBEB" stroke="#F59E0B" />
            <text x="42" y="50" fill="#92400E" fontSize="13" fontWeight="700">
              Saldo a Crédito ("Fiado") em Aberto • 1 pendente
            </text>
            <text x="396" y="54" fill="#92400E" fontSize="18" fontWeight="800">200,00 €</text>
            <rect x="24" y="102" width="472" height="52" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="42" y="133" fill="#0F172A" fontSize="12">Pedido #098 • Liquidar parcial ou total</text>
            <rect x="372" y="112" width="108" height="32" rx="8" fill="#1E3A5F" />
            <text x="398" y="133" fill="#FFFFFF" fontSize="12" fontWeight="700">Liquidar</text>
          </>
        );
    }
  };

  return (
    <figure className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-2">
      <div className="flex items-center justify-between text-[11px] font-bold text-[#1E3A5F] dark:text-sky-300">
        <span>{mockup.title}</span>
        <span className="uppercase tracking-wider text-[10px] text-amber-600">Vetor UI</span>
      </div>
      <svg
        viewBox="0 0 520 180"
        className="w-full h-auto rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        role="img"
        aria-label={mockup.title}
      >
        {renderBody()}
      </svg>
      <figcaption className="text-[11px] text-slate-500 dark:text-slate-400">{mockup.caption}</figcaption>
    </figure>
  );
};
