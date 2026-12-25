import React, { useState } from "react";
import {
  Clock,
  Truck,
  CheckCircle2,
  FileText,
  Edit3,
  RotateCcw,
  Calendar,
  HandCoins,
  ShieldCheck,
  Check,
  Trash2,
  Star,
  UserPlus,
  UserCheck,
  Loader2,
} from "lucide-react";
import type { MarmitaOrder, OrderStatus, AppUser } from "../types";
import {
  formatDateTimePt,
  formatEur,
  normalizeDeliveryZone,
  isOrderSettled,
  isOrderOpenCredit,
  ORDER_STATUS_META,
} from "../utils/format";
import {
  upsertFrequentCustomerFromOrder,
  findMatchingFrequentCustomer,
  type FrequentCustomer,
} from "../utils/frequentCustomers";
import { useToast } from "../contexts/ToastContext";

export interface OrderCardProps {
  order: MarmitaOrder;
  currentUser: AppUser | null;
  allOrders?: MarmitaOrder[];
  frequentCustomers?: FrequentCustomer[];
  isCustomerFrequent?: boolean;
  isUpdating?: boolean;
  onOpenReceipt: (order: MarmitaOrder) => void;
  onEditOrder?: (order: MarmitaOrder) => void;
  onRevertOrder?: (order: MarmitaOrder) => void;
  onAdjustCredit?: (order: MarmitaOrder) => void;
  onPutOnCredit?: (order: MarmitaOrder) => void;
  onReassign?: (order: MarmitaOrder) => void;
  onReview?: (order: MarmitaOrder) => void;
  onRepeat?: (order: MarmitaOrder) => void;
  isOwnOrder?: boolean;
  onChangeStatus?: (order: MarmitaOrder, nextStatus: OrderStatus, paymentConfirmed?: boolean) => Promise<void>;
  onApproveCredit?: (order: MarmitaOrder) => Promise<void>;
  onSettlePayment?: (order: MarmitaOrder) => Promise<void>;
  onDeleteOrder?: (orderId: string) => Promise<void>;
  onCustomerAddedToFrequent?: (customer: FrequentCustomer) => void;
}

export const OrderCard: React.FC<OrderCardProps> = ({
  order,
  currentUser,
  allOrders = [],
  frequentCustomers = [],
  isCustomerFrequent: propIsCustomerFrequent,
  isUpdating = false,
  onOpenReceipt,
  onEditOrder,
  onRevertOrder,
  onAdjustCredit,
  onPutOnCredit,
  onReassign,
  onReview,
  onRepeat,
  isOwnOrder = false,
  onChangeStatus,
  onApproveCredit,
  onSettlePayment,
  onDeleteOrder,
  onCustomerAddedToFrequent,
}) => {
  const { showToast } = useToast();
  const [isAddingCustomer, setIsAddingCustomer] = useState(false);
  const [localSavedFrequent, setLocalSavedFrequent] = useState(false);

  const rawStatus = String(order.status || "recebido").toLowerCase().trim() as OrderStatus;
  const meta = ORDER_STATUS_META[rawStatus] ?? ORDER_STATUS_META["recebido"];

  const isDelivery = order.deliveryMode === "delivery";
  const role = currentUser?.role || "user";
  const isClient = role === "user";
  const isStaff = ["staff", "kitchen", "courier", "seller"].includes(role);
  const isController = role === "controller";
  const isAdmin = role === "admin";
  const isSuperAdmin = role === "super_admin";
  const canManage = isController || isAdmin || isSuperAdmin;

  // Determina se o cliente e frequente via prop, busca local na lista ou marcacao de sessao
  const isFrequent =
    localSavedFrequent ||
    propIsCustomerFrequent ||
    Boolean(findMatchingFrequentCustomer(order, frequentCustomers));

  // Progress Bar Logic (Recebido 25% -> Em Preparacao 50% -> Pronto/Caminho 75% -> Entregue 100%)
  let progress = 0;
  if (order.status === "recebido") progress = 25;
  else if (order.status === "em_preparacao") progress = 50;
  else if (order.status === "pronto") progress = 75;
  else if (order.status === "entregue") progress = 100;

  const handleAddFrequent = async () => {
    if (isAddingCustomer) return;
    setIsAddingCustomer(true);
    try {
      const res = await upsertFrequentCustomerFromOrder(order, {
        strict: true,
        allOrders,
        actor: currentUser,
      });
      setLocalSavedFrequent(true);
      if (res?.customer && onCustomerAddedToFrequent) {
        onCustomerAddedToFrequent(res.customer);
      }
      if (res?.isNew) {
        showToast(`Cliente ${order.clientName} adicionado a Clientes Frequentes!`, "success");
      } else {
        showToast(`Cliente ${order.clientName} atualizado em Clientes Frequentes!`, "success");
      }
    } catch (err) {
      console.error("[OrderCard] Erro ao adicionar cliente frequente:", err);
      const msg = err instanceof Error ? err.message : "Falha ao guardar cliente no Firestore.";
      showToast(`Erro ao guardar cliente frequente: ${msg}`, "error");
    } finally {
      setIsAddingCustomer(false);
    }
  };

  return (
    <article
      className={`rounded-3xl border bg-white dark:bg-slate-900 p-4 shadow-2xs transition-colors not-italic ${
        order.status === "cancelado"
          ? "border-rose-200 dark:border-rose-900 opacity-70"
          : "border-slate-200/80 dark:border-slate-800"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
              {order.orderCode}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
              {meta.label}
            </span>
            {isFrequent && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/70 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300"
                title="Cliente frequente registado"
              >
                <UserCheck size={11} className="shrink-0" />
                <span>Cliente Frequente</span>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
            Cliente: {order.clientName}
            {(order.assignedControllerName || order.controllerName) && (
                <span className="font-normal text-slate-500 dark:text-slate-400">
                  {" "}
                  • {isClient ? "Acompanhamento" : "Vendedor"}: {order.assignedControllerName || order.controllerName}
                </span>
              )}
          </p>
          <p className="tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
            {formatDateTimePt(order.createdAt)}
          </p>
        </div>

        <div className="text-right shrink-0">
          <div className="tabular-nums text-base font-extrabold text-slate-900 dark:text-white">
            {formatEur(order.totalAmount)}
          </div>
          {isOrderSettled(order) ? (
            <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-500">Pago</div>
          ) : (
            <div className="tabular-nums text-[11px] font-bold text-orange-700 dark:text-orange-500">
              Pagar: {order.paymentMethod === "fiado" ? "Fiado" : order.paymentMethod}
            </div>
          )}
        </div>
      </div>

      {/* Logistics info */}
      <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800 px-2 py-1">
          {isDelivery ? <Truck className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
          {isDelivery ? "Entrega" : "Takeaway"}
        </span>
        {order.timeWindow && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800 px-2 py-1">
            <Clock className="h-3 w-3" />
            {order.timeWindow}
          </span>
        )}
      </div>
      {isDelivery && order.address && (
        <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          <strong>Morada:</strong> {order.address}
        </div>
      )}

      {/* Progress Bar */}
      {(order.status as string) !== "cancelado" && (
        <div className="mt-3 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ${
              progress === 100 ? "bg-emerald-500" : "bg-orange-500"
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Itens do pedido */}
      <ul className="mt-3 space-y-1 rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3 text-xs text-slate-700 dark:text-slate-300">
        {order.items.map((item, idx) => (
          <li key={`${order.id}-${idx}`} className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">
                <strong className="tabular-nums">{item.quantity}x</strong> {item.name}
              </span>
              <span className="tabular-nums shrink-0 font-semibold text-slate-900 dark:text-white">
                {formatEur(item.subtotal)}
              </span>
            </div>
            {item.observations && (
              <span className="text-[10px] text-orange-600 dark:text-orange-400 not-italic">
                Notas: {item.observations}
              </span>
            )}
          </li>
        ))}

        {isDelivery && order.deliveryFee > 0 && (
          <li className="flex justify-between items-center text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-700">
            <span className="text-[11px] flex gap-1 items-center">
              Taxa de Entrega
              {order.deliveryZone && (
                <span className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded text-[10px] font-bold">
                  {normalizeDeliveryZone(order.deliveryZone)}
                </span>
              )}
              {order.isNightRate && (
                <span className="bg-orange-100 text-orange-700 px-1 rounded text-[9px] font-bold">
                  Noturno +50%
                </span>
              )}
            </span>
            <span className="font-mono tabular-nums text-[11px] font-bold">
              {formatEur(order.deliveryFee)}
            </span>
          </li>
        )}
        {!isDelivery && (
          <li className="flex justify-between items-center text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-700">
            <span className="text-[11px]">Levantamento (Takeaway)</span>
            <span className="font-mono tabular-nums text-[11px] font-bold">0,00 €</span>
          </li>
        )}

        {order.notes && (
          <li className="border-t border-slate-200 dark:border-slate-700 pt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Instruções Gerais: {order.notes}
          </li>
        )}
      </ul>

      {/* Controller Atribuido */}
      {!isClient && (
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
          <span className="font-semibold">Controller:</span>
          <strong
            className={`px-2 py-0.5 rounded-md text-[10px] uppercase font-bold ${
              order.assignedControllerName || order.controllerName
                ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
                : "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
            }`}
          >
            {order.assignedControllerName || order.controllerName || "Pendente de Alocação"}
          </strong>
          {(isAdmin || isSuperAdmin) && onReassign && (
            <button
              type="button"
              onClick={() => onReassign(order)}
              className="ml-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              (Alterar)
            </button>
          )}
        </div>
      )}

      {/* Commission */}
      {(() => {
        const effectiveUser = currentUser;
        const isAdminOrSuper =
          effectiveUser?.role === "admin" || effectiveUser?.role === "super_admin";
        const isAssignedController =
          Boolean(effectiveUser?.id) &&
          (order.controllerId === effectiveUser?.id ||
            order.assignedControllerId === effectiveUser?.id);
        return !isClient && (isAdminOrSuper || isAssignedController) && order.commissionAmount > 0;
      })() && (
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Comissão ({order.controllerCommissionRate}%)</span>
          <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-500">
            {formatEur(order.commissionAmount)}
          </span>
        </div>
      )}

      {/* Acoes de Gestao (Controller, Admin, Super Admin) */}
      {canManage && (
        <div className="mt-3 flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={() => onOpenReceipt(order)}
            className="flex-1 min-w-[130px] py-1.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileText size={14} /> Recibo & Detalhes
          </button>

          {/* Botao Adicionar a Cliente Frequente */}
          <button
            type="button"
            disabled={isAddingCustomer}
            onClick={handleAddFrequent}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
              isFrequent
                ? "bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80"
                : "bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200"
            }`}
            title={
              isFrequent
                ? "Cliente já consta em Clientes Frequentes. Clique para sincronizar morada e dados mais recentes."
                : "Adicionar este cliente à lista de Clientes Frequentes"
            }
          >
            {isAddingCustomer ? (
              <Loader2 size={13} className="animate-spin" />
            ) : isFrequent ? (
              <UserCheck size={13} className="text-amber-600 dark:text-amber-400" />
            ) : (
              <UserPlus size={13} />
            )}
            <span>{isFrequent ? "Cliente Frequente" : "Adicionar a Cliente Frequente"}</span>
          </button>

          {/* Edicao Completa (Admin & Super Admin) */}
          {(isAdmin || isSuperAdmin) && onEditOrder && (
            <button
              type="button"
              onClick={() => onEditOrder(order)}
              className="py-1.5 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
              title="Editar estado, itens, valores e alocação"
            >
              <Edit3 size={12} /> Editar Pedido
            </button>
          )}

          {/* Reversao de Pagamento por engano (Controller no seu pedido) */}
          {isController &&
            (order.assignedControllerId === currentUser?.id || order.controllerId === currentUser?.id) &&
            isOrderSettled(order) &&
            onRevertOrder && (
              <button
                type="button"
                onClick={() => onRevertOrder(order)}
                className="py-1.5 px-2.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                title="Reverter liquidação feita por engano"
              >
                <RotateCcw size={12} /> Reverter Pagamento
              </button>
            )}

          {/* Ajuste de Vencimento de Credito (Controller no seu pedido) */}
          {isController &&
            (order.assignedControllerId === currentUser?.id || order.controllerId === currentUser?.id) &&
            isOrderOpenCredit(order) &&
            onAdjustCredit && (
              <button
                type="button"
                onClick={() => onAdjustCredit(order)}
                className="py-1.5 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                title="Ajustar data limite do crédito"
              >
                <Calendar size={12} /> Ajustar Vencimento
              </button>
            )}

          {/* Acoes de Credito e Pagamento */}
          {!isOrderSettled(order) && !isOrderOpenCredit(order) && onPutOnCredit && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onPutOnCredit(order)}
              className="py-1.5 px-2.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
            >
              <HandCoins size={12} /> Pôr a Crédito
            </button>
          )}
          {!isOrderSettled(order) &&
            order.paymentMethod === "fiado" &&
            order.creditStatus === "pending_approval" &&
            onApproveCredit && (
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => onApproveCredit(order)}
                className="py-1.5 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck size={12} /> Aprovar Crédito
              </button>
            )}
          {!isOrderSettled(order) && onSettlePayment && !(
            currentUser?.role === 'controller' &&
            Boolean(currentUser?.id) &&
            (order.clientId === currentUser?.id || (order as any).userId === currentUser?.id)
          ) && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onSettlePayment(order)}
              className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
            >
              <Check size={12} /> Liquidar
            </button>
          )}

          {isSuperAdmin && onDeleteOrder && (
            <button
              type="button"
              onClick={() => onDeleteOrder(order.id)}
              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
              title="Apagar permanentemente"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      )}

      {/* Post-Sale Actions (Clients) */}
      {(isClient || isOwnOrder) && order.status === "entregue" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {onRepeat && (
            <button
              type="button"
              onClick={() => onRepeat(order)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-200 dark:border-orange-900/50 bg-orange-50 dark:bg-orange-900/20 px-3 py-2 text-[11px] font-bold text-orange-700 dark:text-orange-400 transition-colors hover:bg-orange-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Repetir Pedido
            </button>
          )}
          {onReview && (
            <button
              type="button"
              onClick={() => onReview(order)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 px-3 py-2 text-[11px] font-bold text-white dark:text-slate-900 transition-colors cursor-pointer"
            >
              <Star className="h-3.5 w-3.5" />
              Avaliar Entrega
            </button>
          )}
        </div>
      )}

      {/* Acoes de Progressao de Estado (Admin / Controller) */}
      {!isClient && !isStaff && (order.status as string) !== "cancelado" && onChangeStatus && (
        <div className="mt-3 flex flex-wrap gap-2">
          {order.status === "recebido" && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onChangeStatus(order, "em_preparacao")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-sky-100 dark:bg-sky-900/30 px-3 py-2 text-xs font-bold text-sky-800 dark:text-sky-400 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Preparar</span>
            </button>
          )}

          {order.status === "em_preparacao" && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onChangeStatus(order, "pronto")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 px-3 py-2 text-xs font-bold text-indigo-800 dark:text-indigo-400 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Pronto / A Caminho</span>
            </button>
          )}

          {order.status === "pronto" && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onChangeStatus(order, "entregue")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-400 transition-colors cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Entregue</span>
            </button>
          )}

          {!isOrderSettled(order) && (order.status as string) !== "cancelado" && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onChangeStatus(order, order.status, true)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-bold text-white dark:text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Confirmar Pagamento</span>
            </button>
          )}
        </div>
      )}

      {/* Cancelar Pedido (Admin / Controller) */}
      {!isClient && !isStaff && (order.status as string) !== "cancelado" && order.status !== "entregue" && onChangeStatus && (
        <div className="mt-2 text-center">
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onChangeStatus(order, "cancelado")}
            className="text-[10px] font-bold uppercase tracking-wider text-rose-500 hover:underline cursor-pointer disabled:opacity-50"
          >
            Cancelar Pedido
          </button>
        </div>
      )}
    </article>
  );
};