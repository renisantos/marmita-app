# Marmita App — React + Capacitor (iOS/Xcode) + Firebase

Aplicação mobile-first de gestão de vendas e encomendas de marmitas com controlo de acesso baseado em cargo (**RBAC**) via **Firebase Anonymous Auth + Cloud Firestore**, preparada para compilação nativa no **Apple Xcode** com **Capacitor**.

---

## 1. Estrutura do Projeto

- `src/types/index.ts` — Modelos TypeScript (`AppUser`, `MarmitaDish`, `MarmitaOrder`, `DraftState`)
- `src/config/dishAssets.ts` — Guia de estilo visual das imagens e catálogo de ícones em `public/assets/dishes/`
- `src/services/firebase.ts` — Inicialização Firebase App, Auth e Firestore
- `src/services/seedData.ts` — Dados iniciais de demonstração e chaves de acesso
- `src/services/dataService.ts` — Camada unificada Firestore + fallback local de demonstração
- `src/contexts/AuthContext.tsx` — Sessão, bootstrap automático do Super Admin e permissões RBAC
- `src/contexts/CartContext.tsx` — Gestão de carrinho, rascunhos e submissão de encomendas
- `src/contexts/ToastContext.tsx` — Notificações toast + Haptics nativo no iOS
- `src/pages/*` — `LoginPage`, `MenuPage`, `CartPage`, `OrdersPage`, `StatsPage`, `SettingsPage`
- `firestore.rules` — Regras de segurança por cargo (`super_admin`, `admin`, `controller`, `user`)
- `capacitor.config.ts` — Configuração iOS / Capacitor (`appId: pt.dbar.marmitaapp`)

---

## 2. Chaves de Acesso & RBAC

| Cargo | Chave Demo | Permissões |
| :--- | :--- | :--- |
| `super_admin` | `Admin781182` | Acesso total, bootstrap inicial, edição da ementa/preços, gestão de utilizadores, pedidos e estatísticas globais |
| `admin` | `Marmita10203` | Gestão global de utilizadores, ementa, todos os pedidos e estatísticas globais |
| `controller` | `Marmita20405` | Associar encomendas a clientes no carrinho, gerir apenas os seus pedidos e consultar vendas/comissões individuais |
| `user` | `Marmita30607` | Ementa, Carrinho, Estatísticas individuais e Perfil (**sem acesso ao separador Pedidos**) |

---

## 3. Configuração do Firebase

1. Crie um projeto na Consola Firebase e ative **Authentication -> Anonymous**.
2. Ative **Cloud Firestore** e faça deploy das regras de segurança:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
3. Copie `.env.example` para `.env` e preencha com as credenciais do seu projeto web Firebase.
4. No primeiro login com a chave `Admin781182`, a aplicação executa automaticamente o bootstrap do utilizador `super_admin_root`, dos utilizadores de demonstração e da ementa inicial.

---

## 4. Guia Rápido de Estilo Visual dos Novos Pratos

1. Gere ou guarde o ícone do prato em `public/assets/dishes/<nome>.jpg`.
2. Mantenha o estilo visual configurado em `src/config/dishAssets.ts`:
   > *Minimalist clean outline vector icon of [PRATO], crisp dark slate #1E293B outline strokes matching modern diet nutrition line icon style, subtle warm pastel color accents inside the linework, centered on pure white #FFFFFF background, flat 2D UI app icon, no text.*
3. Adicione o caminho em `DISH_ICON_PRESETS` dentro de `src/config/dishAssets.ts` ou cole o URL no modal de criação de prato (`Ementa -> Nova`).

---

## 5. Compilar e Abrir no Apple Xcode (iOS)

```bash
npm install
npm run build
npm run ios:add        # Apenas na primeira vez (usa Swift Package Manager, sem CocoaPods)
npm run ios:build      # Executa build + npx cap sync ios
npm run ios:sync       # Executa build + cap sync ios + abre o projeto no Apple Xcode
```

---

## 6. Subdiretório Web (`/marmita-app`)

- Em desenvolvimento web e build web (`npm run dev` / `npm run build`), a aplicação é servida sob o caminho base **`/marmita-app/`** (ex: `http://localhost:5174/marmita-app/`).
- Nos scripts Capacitor iOS (`npm run build:ios`, `npm run ios:build`, `npm run ios:sync`), o Vite compila com `--mode capacitor` (`base: '/'`) para a WebView nativa do Xcode.
