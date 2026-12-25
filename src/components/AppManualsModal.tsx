import { buildManualLatex, MANUAL_SPECS, type ManualMockup } from '../utils/manualLatex';
import { ManualScreenVector } from './ManualScreenVector';
import React, { useMemo, useState } from 'react';
import { BookOpen, ShieldCheck, ChefHat, MapPin, UserCheck, Search, X } from 'lucide-react';

export type ManualRole = 'all' | 'admin' | 'kitchen' | 'courier' | 'controller' | 'client';

interface ManualSection {
  id: string;
  role: Exclude<ManualRole, 'all'>;
  title: string;
  subtitle: string;
  steps: string[];
  tips: string[];
}

const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'admin-overview',
    role: 'admin',
    title: 'Admin / Super Admin — Operação Completa',
    subtitle: 'Ementa, Stock, Pedidos, Clientes Frequentes, Chaves de Acesso e Finanças.',
    steps: [
      'Ementa: cria e edita pratos (nome, categoria, preço, imagem, disponibilidade). Novos pratos entram automaticamente na sincronização de stock.',
      'Stock: usa /stock para definir limites diários, alternar Ativo/Pausado, ajustar com -/+ e guardar alterações pendentes.',
      'Pedidos: filtra por estado, pesquisa por código/cliente, agrupa por data e confirma pagamentos ou liquida fiado.',
      'Clientes Frequentes: edita dados, associa ou gera accessKey com Gerar chave e valida duplicados antes de guardar.',
    ],
    tips: [
      'Após um deploy no Firebase Hosting, faz Cmd + Shift + R (ou testa em janela anónima) para evitar cache antiga.',
      'Revê saldos em aberto ("Fiado") antes do fecho diário.',
    ],
  },
  {
    id: 'kitchen-kds',
    role: 'kitchen',
    title: 'Cozinha (KDS) — Preparação e Baixa',
    subtitle: 'Fluxo de produção diária sem ruído financeiro.',
    steps: [
      'Abre /kds para ver os pedidos ativos ordenados por prioridade/hora.',
      'Confirma ingredientes e quantidades antes de iniciar o lote.',
      'Atualiza o estado do prato/pedido assim que sair para embalagem.',
    ],
    tips: [
      'Se um prato esgotar a meio do turno, avisa a administração para pausar ou zerar no Stock.',
    ],
  },
  {
    id: 'courier-route',
    role: 'courier',
    title: 'Estafeta — Rotas e Entregas',
    subtitle: 'Sequência de entrega, moradas e confirmação.',
    steps: [
      'Abre /route para consultar as entregas atribuídas e respetivas zonas.',
      'Confere notas de entrega, telefone e eventual troco/pagamento pendente antes de sair.',
      'Regista a entrega concluída assim que o cliente receber.',
    ],
    tips: [
      'Em caso de ausência ou recusa, regista a ocorrência e contacta a operação antes de marcar como cancelado.',
    ],
  },
  {
    id: 'controller-ops',
    role: 'controller',
    title: 'Controlador — Conferência e Fiado',
    subtitle: 'Auditoria de pagamentos, recibos e divergências.',
    steps: [
      'Cruza pedidos entregues com pagamentos confirmados na vista de Pedidos.',
      'Acompanha clientes com saldo em aberto e prazos de liquidação.',
      'Exporta ou confere recibos em caso de contestação.',
    ],
    tips: [
      'Evita alterar valores históricos sem registo de motivo na nota do pedido.',
    ],
  },
  {
    id: 'client-guide',
    role: 'client',
    title: 'Cliente — Acesso, Ementa e Pedidos',
    subtitle: 'Como entrar com chave de acesso, montar o carrinho e acompanhar.',
    steps: [
      'Entra na LoginPage com a tua chave de acesso (ex.: MRM-...) fornecida pela equipa.',
      'Explora a Ementa, respeitando quantidades disponíveis em stock, e adiciona ao Carrinho.',
      'Revê morada, totais e acompanha o estado do pedido.',
    ],
    tips: [
      'Se a chave não funcionar ou quiseres atualizar dados de entrega, pede uma nova associação à administração.',
    ],
  },
];

interface AppManualsModalProps {
  open: boolean;
  onClose: () => void;
  defaultRole?: ManualRole;
}

const ROLE_META: Array<{ id: ManualRole; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'all', label: 'Todos', icon: BookOpen },
  { id: 'admin', label: 'Admin', icon: ShieldCheck },
  { id: 'kitchen', label: 'Cozinha', icon: ChefHat },
  { id: 'courier', label: 'Estafeta', icon: MapPin },
  { id: 'controller', label: 'Controlador', icon: UserCheck },
  { id: 'client', label: 'Cliente', icon: BookOpen },
];

export const AppManualsModal: React.FC<AppManualsModalProps> = ({
  open,
  onClose,
  defaultRole = 'all',
}) => {
  const [role, setRole] = useState<ManualRole>(defaultRole);
  const [viewMode, setViewMode] = useState<'preview' | 'latex'>('preview');
  const [copiedTex, setCopiedTex] = useState(false);

  const activeManualRole = role === 'all' ? 'admin' : role;
  const texSource = useMemo(() => buildManualLatex(activeManualRole), [activeManualRole]);

  const handleCopyTex = async () => {
    try {
      await navigator.clipboard.writeText(texSource);
    } catch {
      const el = document.createElement('textarea');
      el.value = texSource;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedTex(true);
    setTimeout(() => setCopiedTex(false), 2000);
  };

  const handleDownloadTex = () => {
    const blob = new Blob([texSource], { type: 'application/x-tex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manual-marmita-${activeManualRole}.tex`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const escapeHtml = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  
  const renderMockupSvgHtml = (m: ManualMockup) => {
    const bodies: Record<ManualMockup['screen'], string> = {
      login_key:
        '<rect x="24" y="18" width="472" height="34" rx="8" fill="#1E3A5F"/><text x="40" y="40" fill="#FFFFFF" font-size="13" font-weight="700">Marmita App — Acesso por Chave</text><rect x="96" y="72" width="328" height="92" rx="12" fill="#FFFFFF" stroke="#CBD5E1"/><text x="116" y="96" fill="#64748B" font-size="11" font-weight="700">CHAVE DE ACESSO</text><rect x="116" y="106" width="204" height="34" rx="8" fill="#F8FAFC" stroke="#94A3B8"/><text x="128" y="128" fill="#0F172A" font-size="12" font-family="monospace">MRM-8F3K2A</text><rect x="330" y="106" width="74" height="34" rx="8" fill="#D97706"/><text x="348" y="128" fill="#FFFFFF" font-size="12" font-weight="700">Entrar</text>',
      stock_grid:
        '<rect x="24" y="18" width="472" height="34" rx="8" fill="#0F172A"/><text x="40" y="40" fill="#FFFFFF" font-size="13" font-weight="700">Stock Diário • Alterações Pendentes: 1</text><rect x="24" y="66" width="472" height="44" rx="10" fill="#FFFFFF" stroke="#CBD5E1"/><text x="38" y="93" fill="#0F172A" font-size="12" font-weight="700">Frango Assado c/ Arroz</text><text x="354" y="93" fill="#1E3A5F" font-size="12" font-weight="700">18</text><rect x="420" y="75" width="62" height="26" rx="6" fill="#DCFCE7"/><text x="435" y="92" fill="#166534" font-size="11" font-weight="700">Ativo</text><rect x="356" y="124" width="140" height="34" rx="8" fill="#D97706"/><text x="378" y="146" fill="#FFFFFF" font-size="12" font-weight="700">Guardar Stock</text>',
      customer_key:
        '<rect x="24" y="18" width="472" height="34" rx="8" fill="#1E3A5F"/><text x="40" y="40" fill="#FFFFFF" font-size="13" font-weight="700">Ficha do Cliente • Chave e Histórico</text><rect x="24" y="66" width="472" height="96" rx="12" fill="#FFFFFF" stroke="#CBD5E1"/><rect x="40" y="102" width="230" height="36" rx="8" fill="#F1F5F9" stroke="#CBD5E1"/><text x="54" y="125" fill="#0F172A" font-size="12" font-family="monospace">MRM-4D9P1Q</text><rect x="282" y="102" width="104" height="36" rx="8" fill="#D97706"/><text x="298" y="125" fill="#FFFFFF" font-size="12" font-weight="700">Gerar chave</text><rect x="396" y="102" width="84" height="36" rx="8" fill="#1E3A5F"/><text x="414" y="125" fill="#FFFFFF" font-size="12" font-weight="700">Guardar</text>',
      kitchen_queue:
        '<rect x="24" y="20" width="146" height="136" rx="10" fill="#FFFFFF" stroke="#CBD5E1"/><text x="38" y="44" fill="#1E3A5F" font-size="12" font-weight="700">Recebido</text><rect x="187" y="20" width="146" height="136" rx="10" fill="#FFFFFF" stroke="#D97706"/><text x="201" y="44" fill="#B45309" font-size="12" font-weight="700">Em Preparação</text><rect x="350" y="20" width="146" height="136" rx="10" fill="#FFFFFF" stroke="#16A34A"/><text x="364" y="44" fill="#15803D" font-size="12" font-weight="700">Pronto</text>',
      courier_route:
        '<rect x="24" y="20" width="472" height="136" rx="12" fill="#FFFFFF" stroke="#CBD5E1"/><text x="42" y="48" fill="#1E3A5F" font-size="13" font-weight="700">Entrega • Morada e Pagamento</text><rect x="42" y="90" width="160" height="28" rx="6" fill="#FEF3C7"/><text x="54" y="109" fill="#92400E" font-size="11" font-weight="700">Cobrar na entrega</text><rect x="330" y="90" width="148" height="38" rx="8" fill="#15803D"/><text x="352" y="114" fill="#FFFFFF" font-size="12" font-weight="700">Confirmar Entrega</text>',
      credit_ledger:
        '<rect x="24" y="22" width="472" height="62" rx="12" fill="#FFFBEB" stroke="#F59E0B"/><text x="42" y="50" fill="#92400E" font-size="13" font-weight="700">Saldo a Crédito ("Fiado") em Aberto</text><rect x="24" y="102" width="472" height="52" rx="10" fill="#FFFFFF" stroke="#CBD5E1"/><rect x="372" y="112" width="108" height="32" rx="8" fill="#1E3A5F"/><text x="398" y="133" fill="#FFFFFF" font-size="12" font-weight="700">Liquidar</text>',
    };
    return `<figure style="margin:12px 0;padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;page-break-inside:avoid;"><div style="font-size:11px;font-weight:700;color:#1E3A5F;margin-bottom:6px;">${escapeHtml(m.title)}</div><svg viewBox="0 0 520 180" style="width:100%;height:auto;background:#f1f5f9;border-radius:8px;">${bodies[m.screen]}</svg><figcaption style="font-size:11px;color:#64748B;margin-top:4px;">${escapeHtml(m.caption)}</figcaption></figure>`;
  };

  const handleExportPdf = () => {
    const spec = MANUAL_SPECS[activeManualRole];
    const sectionsHtml = spec.sections
      .map((sec, i) => {
        const paras = sec.paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`).join('');
        const steps = sec.steps?.length
          ? `<ol>${sec.steps.map((st) => `<li>${escapeHtml(st)}</li>`).join('')}</ol>`
          : '';
        const bullets = sec.bullets?.length
          ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
        const table = sec.table
          ? `<table><thead><tr>${sec.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${sec.table.rows
              .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
              .join('')}</tbody></table>`
          : '';
        const mockupsHtml = sec.mockups?.length ? sec.mockups.map(renderMockupSvgHtml).join('') : '';
        return `<section><h2>${i + 1}. ${escapeHtml(sec.title)}</h2>${paras}${steps}${bullets}${table}${mockupsHtml}</section>`;
      })
      .join('');

    const html = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>${escapeHtml(spec.subtitle)}</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; line-height: 1.5; }
  .cover { page-break-after: always; padding-top: 20px; }
  .brand { color: #1E3A5F; font-size: 20px; font-weight: 800; letter-spacing: 0.04em; }
  .muted { color: #64748B; font-size: 13px; }
  .bar { height: 4px; background: #D97706; margin: 22px 0; }
  h1 { color: #1E3A5F; font-size: 30px; margin: 0 0 8px; }
  h2 { color: #1E3A5F; font-size: 16px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 20px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 7px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; color: #1E3A5F; }
  .meta { margin-top: 24px; }
</style></head><body>
  <div class="cover">
    <div class="brand">DBAR SOLUTIONS</div>
    <div class="muted">Arquitetura de Software, Licenciamento SaaS e Suporte Técnico</div>
    <div class="bar"></div>
    <h1>${escapeHtml(spec.docTitle)}</h1>
    <div style="font-size:20px;font-weight:700;margin-bottom:8px;">${escapeHtml(spec.subtitle)}</div>
    <div class="muted">${escapeHtml(spec.scope)}</div>
    <table class="meta">
      <tr><th>Plataforma</th><td>Marmita App (Web / PWA / Mobile)</td></tr>
      <tr><th>Perfil Abrangido</th><td>${escapeHtml(spec.badge)}</td></tr>
      <tr><th>Versão</th><td>${escapeHtml(spec.version)}</td></tr>
    </table>
  </div>
  ${sectionsHtml}
</body></html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
      }
    };

    if (iframe.contentWindow.document.readyState === 'complete') {
      setTimeout(triggerPrint, 120);
    } else {
      iframe.onload = () => setTimeout(triggerPrint, 120);
    }
  };

  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MANUAL_SECTIONS.filter((sec) => {
      const roleOk = role === 'all' || sec.role === role;
      if (!roleOk) return false;
      if (!q) return true;

      return (
        sec.title.toLowerCase().includes(q) ||
        sec.subtitle.toLowerCase().includes(q) ||
        sec.steps.some((s) => s.toLowerCase().includes(q)) ||
        sec.tips.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [role, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-orange-600" />
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wide">
                Manuais de Utilização
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Guias rápidos por perfil operacional da aplicação
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar manuais"
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar nos manuais (stock, chave, fiado, KDS...)"
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/30"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {ROLE_META.map((item) => {
              const Icon = item.icon;
              const active = role === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRole(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-orange-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon size={12} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${viewMode === 'preview' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Pré-visualização
              </button>
              <button
                type="button"
                onClick={() => setViewMode('latex')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${viewMode === 'latex' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Código LaTeX
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyTex}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {copiedTex ? 'Copiado!' : 'Copiar .tex'}
              </button>
              <button
                type="button"
                onClick={handleDownloadTex}
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Descarregar .tex
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="px-3 py-1.5 rounded-xl bg-[#1E3A5F] hover:opacity-95 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Exportar PDF
              </button>
            </div>
          </div>
          {viewMode === 'latex' ? (
            <div className="p-4 overflow-y-auto flex-1 bg-slate-950 text-slate-100">
              <pre className="text-[11px] leading-relaxed font-mono whitespace-pre-wrap break-words select-all">{texSource}</pre>
            </div>
          ) : (
          <div className="p-4 overflow-y-auto flex-1 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 border-l-4 border-l-amber-500">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#1E3A5F] dark:text-sky-300">
                DBAR Solutions • {MANUAL_SPECS[activeManualRole].version}
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                {MANUAL_SPECS[activeManualRole].subtitle}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {MANUAL_SPECS[activeManualRole].scope}
              </p>
            </div>
            {MANUAL_SPECS[activeManualRole].sections.map((sec, idx) => (
              <section
                key={sec.title}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
              >
                <h4 className="text-sm font-bold text-[#1E3A5F] dark:text-sky-300">
                  {idx + 1}. {sec.title}
                </h4>
                {sec.paragraphs.map((pText) => (
                  <p key={pText} className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {pText}
                  </p>
                ))}
                {sec.steps && sec.steps.length > 0 && (
                  <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {sec.steps.map((st) => (
                      <li key={st}>{st}</li>
                    ))}
                  </ol>
                )}
                {sec.bullets && sec.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {sec.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
                {sec.table && (
                  <div className="overflow-x-auto pt-1">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                          {sec.table.headers.map((h) => (
                            <th key={h} className="py-1.5 pr-3 font-bold">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sec.table.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="border-b border-slate-100 dark:border-slate-800">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="py-1.5 pr-3 align-top text-slate-700 dark:text-slate-300">{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {sec.mockups && sec.mockups.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    {sec.mockups.map((m) => (
                      <ManualScreenVector key={m.id} mockup={m} />
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
          )}
      </div>
    </div>
  );
};
