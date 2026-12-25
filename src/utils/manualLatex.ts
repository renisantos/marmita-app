export type ManualRole = 'admin' | 'kitchen' | 'courier' | 'controller' | 'client';

export interface ManualMockup {
  id: string;
  title: string;
  caption: string;
  screen: 'admin_dashboard' | 'login_key' | 'stock_grid' | 'customer_key' | 'kitchen_queue' | 'courier_route' | 'credit_ledger';
}

export interface ManualSection {
  title: string;
  paragraphs: string[];
  steps?: string[];
  bullets?: string[];
  table?: { headers: string[]; rows: string[][] };
  mockups?: ManualMockup[];
}

export interface ManualSpec {
  role: ManualRole;
  badge: string;
  docTitle: string;
  subtitle: string;
  scope: string;
  version: string;
  sections: ManualSection[];
}

export const MANUAL_SPECS: Record<ManualRole, ManualSpec> = {
  admin: {
    role: 'admin',
    badge: 'Administrador (admin) — Gestão Operacional do Cliente',
    docTitle: 'Manual do Utilizador',
    subtitle: 'Marmita App — Perfil Admin',
    scope: 'Guia Completo de Ementa, Stock, Clientes, Chaves de Acesso, Pedidos, Caixa/Fiado e Equipa',
    version: '1.3 — Edição Completa com Vetores e Capa Canónica',
    sections: [
      {
        title: 'Visão Geral, Arquitetura e Permissões',
        paragraphs: [
          'A Marmita App centraliza ementa, inventário, encomendas, entregas, chaves de acesso e conta corrente. O acesso é segmentado para evitar alterações acidentais ou exposição de dados sensíveis.',
        ],
        table: {
          headers: ['Perfil', 'Titular', 'Permissões e Limites Operacionais'],
          rows: [
            ['super_admin', 'DBAR Solutions', 'Regras Firestore, infraestrutura, licenças, versões, backups e recuperação.'],
            ['admin', 'Gestor do Cliente', 'Ementa, preços, stock, zonas/taxas, promoções, clientes, chaves, pedidos e caixa.'],
            ['controller', 'Controlo / Caixa', 'Conferência de pagamentos, talões, liquidações de fiado e fecho diário.'],
            ['kitchen', 'Cozinha', 'Fila por data, prioridades, alergénios e estados de confeção.'],
            ['courier', 'Estafeta', 'Rotas, moradas, cobranças na entrega e confirmação de recebimento.'],
            ['user', 'Cliente Final', 'Consulta de ementa, encomendas e histórico ligado à sua chave.'],
          ],
        },
      },
      {
        title: 'Acesso, Segurança e Gestão da Equipa',
        paragraphs: [
          'Cada colaborador deve usar chave própria. Em caso de saída, revogue ou substitua a chave de imediato.',
        ],
        steps: [
          'Abra a aplicação (Web, PWA ou Mobile) e insira a chave do perfil.',
          'Em Definições, crie ou edite contas (controller, kitchen, courier) com chave única.',
          'Após deploy no Firebase Hosting, valide em janela anónima ou Cmd+Shift+R para evitar cache antiga.',
        ],
        mockups: [
          {
            id: 'admin-login',
            title: 'Ecrã de Acesso por Chave',
            caption: 'Validação de formato e encaminhamento automático para o painel do perfil.',
            screen: 'login_key',
          },
        ],
      },
      {
        title: 'Ementa e Controlo de Stock (Inventário)',
        paragraphs: [
          'O controlo de stock evita aceitar encomendas de pratos esgotados e mantém o histórico de vendas íntegro.',
        ],
        bullets: [
          'Pausar um prato esconde-o da montra sem apagar relatórios anteriores.',
          'Ajustes de stockQuantity refletem-se na disponibilidade; confirmações descontam unidades.',
          'Em cancelamentos antes da confeção, confirme se houve reposição manual.',
        ],
        mockups: [
          {
            id: 'admin-stock',
            title: 'Painel de Stock Diário',
            caption: 'Limites por prato, botões -/+ e confirmação de alterações pendentes.',
            screen: 'stock_grid',
          },
        ],
      },
      {
        title: 'Clientes Frequentes, Histórico e Chaves de Acesso',
        paragraphs: [
          'Pedidos manuais (telefone, WhatsApp ou POS) geram fichas que podem receber chave sem duplicar o histórico.',
        ],
        steps: [
          'Pesquise por nome, telefone ou chave e abra Editar na ficha do cliente.',
          'Use Gerar chave ou introduza uma chave válida; o sistema bloqueia duplicados.',
          'No Histórico, confirme o cruzamento por telefone normalizado (ex.: sem 351/espaços) e saldos em aberto.',
        ],
        mockups: [
          {
            id: 'admin-customer-key',
            title: 'Ficha do Cliente e Chave',
            caption: 'Emissão de chave, validação anti-duplicado e acesso direto ao histórico.',
            screen: 'customer_key',
          },
        ],
      },
      {
        title: 'Pedidos, POS, Entregas e Conta Corrente (Fiado)',
        paragraphs: [
          'Atualize o ciclo de estados em tempo real e registe liquidações parciais ou totais para manter o caixa exato.',
        ],
        bullets: [
          'Estados: Recebido -> Em Preparação -> Pronto -> Em Entrega / Levantamento -> Entregue.',
          'Meios: MB WAY, Multibanco, Cartão, Numerário e Crédito ("Fiado").',
          'Emita o talão no detalhe do pedido e reveja créditos vencidos no fecho.',
        ],
        mockups: [
          {
            id: 'admin-credit',
            title: 'Resumo de Fiado e Liquidação',
            caption: 'Destaque de saldo em aberto, contagem de pendentes e ação de liquidar.',
            screen: 'credit_ledger',
          },
        ],
      },
      {
        title: 'Suporte Técnico e Escalamento (DBAR Solutions)',
        paragraphs: [
          'Para perda de acesso admin, regras de segurança ou alterações contratuais, envie código do pedido, perfil, captura de ecrã e hora aproximada.',
        ],
      },
    ],
  },
  kitchen: {
    role: 'kitchen',
    badge: 'Cozinha (kitchen) — Preparação e Cadência',
    docTitle: 'Manual do Utilizador',
    subtitle: 'Marmita App — Perfil Cozinha',
    scope: 'Leitura da fila por data, prioridades, alergénios e atualização de estados',
    version: '1.3 — Edição Completa com Vetores e Capa Canónica',
    sections: [
      {
        title: 'Organização da Fila por Data',
        paragraphs: ['Os pedidos agrupam-se por dia para separar encomendas do turno atual de reservas futuras.'],
        bullets: [
          'Conferir quantidades, acompanhamentos e notas antes de iniciar.',
          'Sinalizar ruturas de stock ao admin/controlador de imediato.',
        ],
        mockups: [
          {
            id: 'kitchen-queue',
            title: 'Fila de Cozinha por Estado',
            caption: 'Transição clara entre Recebido, Em Preparação e Pronto.',
            screen: 'kitchen_queue',
          },
        ],
      },
      {
        title: 'Critério de Marcação como Pronto',
        paragraphs: ['Só marque Pronto após embalagem fechada, etiqueta/código conferido e validação de extras.'],
      },
        {
          title: 'SLA, Prioridades e Exceções (Alergénios e Cancelamentos)',
          paragraphs: [
            'A fila KDS deve seguir a janela de entrega e a prioridade de confeção, mantendo rastreabilidade térmica e separação rigorosa de alergénios.',
          ],
          table: {
            headers: ['Estado KDS', 'SLA Alvo', 'Ação Obrigatória'],
            rows: [
              ['recebido', '≤ 3 min', 'Confirmar itens, alergénios e tipo de embalagem'],
              ['em_preparo', 'Conforme prato', 'Atualizar lote e validar porções/extras'],
              ['pronto', '≤ 2 min antes da saída', 'Selar, etiquetar com código e avisar expedição'],
            ],
          },
          bullets: [
            'Alergénios críticos: separar utensílios e destacar aviso visível na tampa.',
            'Rutura de ingrediente: escalar para Admin antes de substituir pratos.',
            'Cancelamento após início: registar motivo e aguardar validação do Controller.',
          ],
          mockups: [
            {
              id: 'kitchen-stock-grid',
              title: 'Controlo de Stock e Embalagens',
              caption: 'Monitorização de insumos críticos durante o turno.',
              screen: 'stock_grid',
            },
          ],
        },
        {
          title: 'Checklist de Abertura, Troca de Turno e Fecho',
          paragraphs: [
            'Garante o alinhamento entre consumo real de insumos e encomendas concluídas.',
          ],
          steps: [
            'Conferir marmitas, selos térmicos e ingredientes críticos na abertura.',
            'Rever pedidos em aberto, alterações e devoluções na troca de turno.',
            'Registar quebras/sobras e comunicar divergências ao Controller no fecho.',
          ],
        },
      ],
  },
  courier: {
    role: 'courier',
    badge: 'Estafeta (courier) — Expedição e Entrega',
    docTitle: 'Manual do Utilizador',
    subtitle: 'Marmita App — Perfil Estafeta',
    scope: 'Conferência de volumes, rotas, cobranças e confirmação de entrega',
    version: '1.3 — Edição Completa com Vetores e Capa Canónica',
    sections: [
      {
        title: 'Conferência Antes da Saída',
        paragraphs: ['Valide morada, código postal, contacto telefónico e condição de pagamento antes de sair.'],
        mockups: [
          {
            id: 'courier-route',
            title: 'Cartão de Entrega do Estafeta',
            caption: 'Morada, referência de pagamento e confirmação de entrega.',
            screen: 'courier_route',
          },
        ],
      },
      {
        title: 'Incidências e Devoluções',
        paragraphs: ['Se o cliente não atender ou recusar, não marque Entregue sem aviso prévio à gestão.'],
      },
        {
          title: 'Zonas, Cobrança na Entrega e Escalonamento',
          paragraphs: [
            'Antes da partida, confirme zona, código postal, trocos necessários e pedidos com pagamento pendente ou conta corrente.',
          ],
          table: {
            headers: ['Cenário em Rota', 'Critério', 'Procedimento'],
            rows: [
              ['Cliente ausente', '2 tentativas / 10 min', 'Registar ocorrência e contactar Admin'],
              ['Divergência de valor', 'Total ≠ recibo', 'Não encerrar sem validação do Controller'],
              ['Avaria no transporte', 'Embalagem violada', 'Fotografar, isolar e acionar substituição'],
            ],
          },
          steps: [
            'Agrupar entregas por proximidade e janela horária para cumprir o SLA.',
            'Confirmar meio de pagamento (numerário, MB Way ou referência) antes de concluir.',
            'Entregar comprovativos e valores cobrados no fecho de rota.',
          ],
          mockups: [
            {
              id: 'courier-credit-ledger',
              title: 'Conferência de Saldos e Liquidações',
              caption: 'Cruzamento entre entregas concluídas e valores em aberto.',
              screen: 'credit_ledger',
            },
          ],
        },
      ],
  },
  controller: {
    role: 'controller',
    badge: 'Controlador (controller) — Conferência e Caixa',
    docTitle: 'Manual do Utilizador',
    subtitle: 'Marmita App — Perfil Controlador',
    scope: 'Auditoria de pagamentos, talões, conciliação de fiado e fecho de turno',
    version: '1.3 — Edição Completa com Vetores e Capa Canónica',
    sections: [
      {
        title: 'Conciliação Diária',
        paragraphs: ['Cruze pedidos entregues, comprovativos digitais, numerário e liquidações de crédito.'],
        table: {
          headers: ['Item', 'O Que Conferir', 'Se Houver Divergência'],
          rows: [
            ['MB WAY / Multibanco', 'Referência e valor líquido', 'Marcar pendente de validação e avisar admin.'],
            ['Numerário', 'Contagem física vs total', 'Registrar diferença na nota de fecho.'],
            ['Fiado', 'Cliente, limite e liquidação', 'Confirmar recibo antes de baixar saldo.'],
          ],
        },
        mockups: [
          {
            id: 'controller-ledger',
            title: 'Conferência de Saldos',
            caption: 'Controlo visual de valores liquidados vs pendentes.',
            screen: 'credit_ledger',
          },
        ],
      },
    ],
  },
  client: {
    role: 'client',
    badge: 'Cliente Final (user) — Encomendas e Histórico',
    docTitle: 'Manual do Utilizador',
    subtitle: 'Marmita App — Perfil Cliente',
    scope: 'Acesso por chave, consulta de ementa, submissão e acompanhamento',
    version: '1.3 — Edição Completa com Vetores e Capa Canónica',
    sections: [
      {
        title: 'Entrar com a Chave e Encomendar',
        paragraphs: ['Use a chave enviada pela equipa para manter o histórico e os dados de entrega associados.'],
        steps: [
          'Introduza a chave no ecrã inicial.',
          'Escolha pratos, quantidades, morada e método de pagamento.',
          'Acompanhe o estado até à entrega.',
        ],
        mockups: [
          {
            id: 'client-login',
            title: 'Acesso do Cliente',
            caption: 'Entrada rápida com chave pessoal sem criar contas duplicadas.',
            screen: 'login_key',
          },
        ],
      },
        {
          title: 'Regras de Entrega, Takeaway, Mínimos e Recibos',
          paragraphs: [
            'O total final depende da zona de entrega, do pedido mínimo exigido, de eventuais janelas/acréscimos noturnos e do limiar de entrega grátis.',
          ],
          table: {
            headers: ['Parâmetro', 'Efeito no Checkout', 'Nota'],
            rows: [
              ['Pedido mínimo', 'Bloqueia submissão', 'Varia consoante a zona'],
              ['Acréscimo noturno', 'Ajusta taxa', 'Aplica-se apenas no horário ativo'],
              ['Entrega grátis', 'Anula portes', 'Ativa quando subtotal ≥ limiar'],
            ],
          },
          bullets: [
            'Acompanhe o estado até à confirmação de saída ou recolha em takeaway.',
            'Guarde o código da encomenda e o comprovativo para consultas de histórico.',
            'Em caso de erro de morada ou alergénio, contacte o suporte antes da saída.',
          ],
          mockups: [
            {
              id: 'client-courier-route',
              title: 'Acompanhamento de Rota',
              caption: 'Referência visual do fluxo de expedição até à entrega.',
              screen: 'courier_route',
            },
          ],
        },
      ],
  },
};

const escTex = (v: string) =>
  v
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([%$#&_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');

export function buildManualLatex(role: ManualRole): string {
  const spec = MANUAL_SPECS[role];
  const body = spec.sections
    .map((sec, idx) => {
      const paras = sec.paragraphs.map((p) => `${escTex(p)}\n`).join('\n');
      const steps = sec.steps?.length
        ? `\\begin{enumerate}\n${sec.steps.map((st) => `    \\item ${escTex(st)}`).join('\n')}\n\\end{enumerate}\n`
        : '';
      const list = sec.bullets?.length
        ? `\\begin{itemize}\n${sec.bullets.map((b) => `    \\item ${escTex(b)}`).join('\n')}\n\\end{itemize}\n`
        : '';
      const tbl = sec.table
        ? [
            '\\begin{table}[h!]',
            '\\centering',
            '\\small',
            `\\begin{tabularx}{\\textwidth}{${sec.table.headers.map(() => 'l').slice(0, -1).join(' ')} X}`,
            '\\toprule',
            `${sec.table.headers.map((h) => `\\textbf{${escTex(h)}}`).join(' & ')} \\\\`,
            '\\midrule',
            ...sec.table.rows.map(
              (r) =>
                `${r.map((c, i) => (i === 0 ? `\\textbf{\\texttt{${escTex(c)}}}` : escTex(c))).join(' & ')} \\\\\n\\addlinespace`
            ),
            '\\bottomrule',
            '\\end{tabularx}',
            '\\end{table}\n',
          ].join('\n')
        : '';
      const mockNote = sec.mockups?.length
        ? `\\noindent\\fbox{\\parbox{\\dimexpr\\textwidth-2\\fboxsep-2\\fboxrule\\relax}{\\small \\textbf{Ilustração vetorial (ver PDF/App):} ${sec.mockups
            .map((m) => `${escTex(m.title)} (${escTex(m.caption)})`)
            .join('; ')}}}\n`
        : '';
      return `% --- SECÇÃO ${idx + 1} ---\n\\section{${escTex(sec.title)}}\n\n${paras}${steps}${list}${tbl}${mockNote}`;
    })
    .join('\n');

  return `\\documentclass[11pt, a4paper]{article}

\\usepackage[a4paper, margin=2.2cm]{geometry}
\\usepackage{fontspec}
\\usepackage[portuguese, bidi=basic, provide=*]{babel}
\\babelprovide[import, onchar=ids fonts]{portuguese}
\\babelfont{rm}{Noto Sans}
\\usepackage{enumitem}
\\setlist[itemize]{label=-}
\\usepackage{booktabs}
\\usepackage{tabularx}
\\usepackage{xcolor}
\\usepackage{hyperref}

\\definecolor{primary}{HTML}{1E3A5F}
\\definecolor{accent}{HTML}{D97706}
\\definecolor{muted}{HTML}{64748B}

\\hypersetup{
    colorlinks=true,
    linkcolor=primary,
    urlcolor=primary,
    pdftitle={${escTex(spec.docTitle)} - ${escTex(spec.subtitle)}},
    pdfauthor={DBAR Solutions}
}

\\setlength{\\parindent}{0pt}
\\setlength{\\parskip}{6pt}

\\begin{document}

\\begin{titlepage}
    \\thispagestyle{empty}
    \\vspace*{1.5cm}

    {\\Large \\textbf{\\color{primary}DBAR SOLUTIONS}}\\\\[4pt]
    {\\small \\color{muted}Arquitetura de Software, Licenciamento SaaS e Suporte Técnico}

    \\vspace{1.2cm}
    {\\color{accent}\\rule{\\textwidth}{3pt}}
    \\vspace{1.2cm}

    {\\Huge \\textbf{\\color{primary}${escTex(spec.docTitle)}}}\\\\[10pt]
    {\\LARGE \\textbf{${escTex(spec.subtitle)}}}\\\\[14pt]
    {\\large \\color{muted}${escTex(spec.scope)}}

    \\vspace{1.5cm}

    \\begin{tabularx}{\\textwidth}{l X}
        \\toprule
        \\textbf{Plataforma} & Marmita App (Web / PWA / Mobile) \\\\
        \\addlinespace
        \\textbf{Perfil Abrangido} & ${escTex(spec.badge)} \\\\
        \\addlinespace
        \\textbf{Controlo Técnico} & DBAR Solutions (\\texttt{super\\_admin} exclusivo) \\\\
        \\addlinespace
        \\textbf{Versão do Documento} & ${escTex(spec.version)} \\\\
        \\bottomrule
    \\end{tabularx}

    \\vfill

    \\rule{\\textwidth}{0.6pt}\\\\[6pt]
    \\begin{center}
        \\small \\color{muted}
        \\textbf{DBAR Solutions} — Todos os direitos de propriedade intelectual reservados.
    \\end{center}
\\end{titlepage}

\\tableofcontents
\\newpage

${body}
\\end{document}`;
}
