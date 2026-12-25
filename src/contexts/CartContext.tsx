import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createOrder,
  loadDraft,
  saveDraft,
  subscribeSavedForLater,
  addSavedForLater,
  removeSavedForLater,
  getEcommerceSettings,
  subscribePromoCodes,
  DEFAULT_ECOMMERCE_SETTINGS
} from '../services/dataService';
import {
  calculateDeliveryZone,
  type DeliveryCalculationResult
} from '../utils/deliveryCalculator';
import type {
  AppUser,
  CartItem,
  DeliveryMode,
  EcommerceSettings,
  MarmitaDish,
  MarmitaOrder,
  PaymentMethod,
  PromoCode,
  SavedForLaterItem
} from '../types';
import { useAuth } from './AuthContext';

interface CartContextValue {
  items: CartItem[];
  savedItems: SavedForLaterItem[];
  totalItems: number;
  subtotalAmount: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  selectedClientId: string;
  notes: string;
  draftUpdatedAt: string | null;
  
  deliveryMode: DeliveryMode;
  setDeliveryMode: (mode: DeliveryMode) => void;
  address: string;
  setAddress: (addr: string) => void;
  postalCode: string;
  setPostalCode: (cp: string) => void;
  localityId: string;
  setLocalityId: (locId: string) => void;
  deliveryCalc: DeliveryCalculationResult;
  timeWindow: string;
  setTimeWindow: (tw: string) => void;
  promoCodeInput: string;
  setPromoCodeInput: (code: string) => void;
  appliedPromo: PromoCode | null;
  applyPromoCode: (codeStr: string) => boolean;
  removePromoCode: () => void;
  paymentMethod: PaymentMethod;
  setPaymentMethod: (pm: PaymentMethod) => void;
  creditDueDate: string;
  setCreditDueDate: (date: string) => void;
  nif: string;
  setNif: (nif: string) => void;

  settings: EcommerceSettings;
  
  setSelectedClientId: (clientId: string) => void;
  setNotes: (notes: string) => void;
  addFromMenu: (dishes: MarmitaDish[], quantities: Record<string, number>, observations?: Record<string, string>) => number;
  updateItemQuantity: (dishId: string, quantity: number) => void;
  updateItemObservation: (dishId: string, obs: string) => void;
  removeItem: (dishId: string) => void;
  clearCart: () => Promise<void>;
  saveCartAsDraft: () => Promise<void>;
  
  // Saved for later
  saveForLater: (item: CartItem) => Promise<void>;
  moveToCart: (item: SavedForLaterItem) => Promise<void>;
  deleteSavedItem: (id: string) => Promise<void>;
  
  submitOrder: (clients: AppUser[], posData?: { clientName?: string; clientPhone?: string; sellerId?: string; sellerName?: string; paymentConfirmed?: boolean }) => Promise<MarmitaOrder>;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [savedItems, setSavedItems] = useState<SavedForLaterItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [draftUpdatedAt, setDraftUpdatedAt] = useState<string | null>(null);

  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('delivery');
  const [address, setAddress] = useState<string>('');
  const [postalCode, setPostalCode] = useState<string>('');
  const [localityId, setLocalityId] = useState<string>('');
  const [timeWindow, setTimeWindow] = useState<string>('');
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mbway');
  const [creditDueDate, setCreditDueDate] = useState<string>('');
  const [nif, setNif] = useState<string>('');

  const [availablePromos, setAvailablePromos] = useState<PromoCode[]>([]);
  const [settings, setSettings] = useState<EcommerceSettings>(DEFAULT_ECOMMERCE_SETTINGS);

  // Load Settings
  useEffect(() => {
    getEcommerceSettings().then(setSettings).catch(() => undefined);
    const unsubPromo = subscribePromoCodes(setAvailablePromos);
    return () => unsubPromo();
  }, []);

  // Load Saved For Later
  useEffect(() => {
    if (!user) {
      setSavedItems([]);
      return;
    }
    const unsub = subscribeSavedForLater(user.id, setSavedItems);
    return () => unsub();
  }, [user]);

  // Load Draft
  useEffect(() => {
    if (!user) {
      setItems([]);
      setSelectedClientId('');
      setNotes('');
      setDraftUpdatedAt(null);
      return;
    }
    let mounted = true;
    loadDraft(user.id)
      .then((draft) => {
        if (!mounted || !draft) return;
        setItems(draft.items || []);
        setSelectedClientId(draft.selectedClientId || '');
        setNotes(draft.notes || '');
        setDraftUpdatedAt(draft.updatedAt || null);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [user]);

  const addFromMenu = useCallback(
    (dishes: MarmitaDish[], quantities: Record<string, number>, observations?: Record<string, string>): number => {
      let addedCount = 0;
      setItems((prev) => {
        const next = [...prev];
        dishes.forEach((dish) => {
          const qty = quantities[dish.id] || 0;
          if (qty <= 0) return;
          addedCount += qty;
          const obs = observations ? observations[dish.id] : undefined;
          const idx = next.findIndex((item) => item.dishId === dish.id);
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              quantity: next[idx].quantity + qty,
              observations: obs !== undefined ? obs : next[idx].observations,
            };
          } else {
            next.push({
              dishId: dish.id,
              name: dish.name,
              unitPrice: dish.price,
              quantity: qty,
              iconUrl: dish.iconUrl,
              observations: obs,
            });
          }
        });
        return next;
      });
      return addedCount;
    },
    []
  );

  const updateItemQuantity = useCallback((dishId: string, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) {
        return prev.filter((item) => item.dishId !== dishId);
      }
      return prev.map((item) =>
        item.dishId === dishId ? { ...item, quantity } : item
      );
    });
  }, []);

  const updateItemObservation = useCallback((dishId: string, observations: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.dishId === dishId ? { ...item, observations } : item
      )
    );
  }, []);

  const removeItem = useCallback((dishId: string) => {
    setItems((prev) => prev.filter((item) => item.dishId !== dishId));
  }, []);

  const clearCart = useCallback(async () => {
    setItems([]);
    setNotes('');
    setAppliedPromo(null);
    setPromoCodeInput('');
    if (user) {
      await saveDraft(user.id, { items: [], notes: '' }).catch(() => undefined);
    }
  }, [user]);

  const saveCartAsDraft = useCallback(async () => {
    if (!user) return;
    const draft = await saveDraft(user.id, {
      items,
      selectedClientId,
      notes,
    });
    setDraftUpdatedAt(draft.updatedAt);
  }, [items, notes, selectedClientId, user]);

  const saveForLater = async (item: CartItem) => {
    if (!user) return;
    await addSavedForLater({
      userId: user.id,
      dishId: item.dishId,
      name: item.name,
      price: item.unitPrice,
      iconUrl: item.iconUrl,
    });
    removeItem(item.dishId);
  };

  const moveToCart = async (saved: SavedForLaterItem) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.dishId === saved.dishId);
      if (idx >= 0) {
        return prev.map((i) => i.dishId === saved.dishId ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, {
        dishId: saved.dishId,
        name: saved.name,
        unitPrice: saved.price,
        quantity: 1,
        iconUrl: saved.iconUrl,
      }];
    });
    await removeSavedForLater(saved.id);
  };

  const deleteSavedItem = async (id: string) => {
    await removeSavedForLater(id);
  };

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const subtotalAmount = useMemo(
    () => Number(items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2)),
    [items]
  );

  const applyPromoCode = (codeStr: string) => {
    const found = availablePromos.find((p) => p.code === codeStr.trim().toUpperCase() && p.isActive);
    if (found) {
      setAppliedPromo(found);
      return true;
    }
    return false;
  };

  const removePromoCode = () => {
    setAppliedPromo(null);
    setPromoCodeInput('');
  };

  const deliveryCalc = useMemo(() => {
    return calculateDeliveryZone({
      address,
      postalCode,
      localityId,
      subtotal: subtotalAmount,
      timeWindow,
      settings,
    });
  }, [address, postalCode, localityId, subtotalAmount, timeWindow, settings]);

  const deliveryFee = useMemo(() => {
    if (deliveryMode === 'takeaway') return 0;
    if (appliedPromo?.type === 'free_delivery') return 0;
    return deliveryCalc.finalDeliveryFee;
  }, [deliveryMode, appliedPromo, deliveryCalc]);

  const discountAmount = useMemo(() => {
    if (!appliedPromo) return 0;
    if (appliedPromo.type === 'percentage') {
      return Number(((subtotalAmount * appliedPromo.value) / 100).toFixed(2));
    }
    if (appliedPromo.type === 'fixed') {
      return Math.min(subtotalAmount, appliedPromo.value);
    }
    return 0;
  }, [appliedPromo, subtotalAmount]);

  const totalAmount = useMemo(() => {
    return Number(Math.max(0, subtotalAmount - discountAmount + deliveryFee).toFixed(2));
  }, [subtotalAmount, discountAmount, deliveryFee]);

  const submitOrder = useCallback(
    async (clients: AppUser[], posData?: { clientName?: string; clientPhone?: string; sellerId?: string; sellerName?: string; paymentConfirmed?: boolean }): Promise<MarmitaOrder> => {
      if (!user) throw new Error('Utilizador não autenticado.');
      if (items.length === 0) throw new Error('O carrinho está vazio.');

      if (deliveryMode === 'delivery') {
        if (!address.trim()) {
          throw new Error('Por favor preencha a morada de entrega (Rua, Nº, Andar).');
        }
        if (!deliveryCalc.isDeliverable) {
          throw new Error(
            deliveryCalc.errorMessage ||
              'Entrega indisponível para esta distância (> 25 km). Sugerimos levantamento Takeaway em Santo Amaro, Oeiras.'
          );
        }
        if (!deliveryCalc.minOrderReached) {
          throw new Error(
            `O valor mínimo para entrega na ${deliveryCalc.zoneName} é de €${deliveryCalc.minOrderRequired.toFixed(2)}. Adicione mais €${deliveryCalc.minOrderDifference.toFixed(2)} ao carrinho ou escolha Takeaway.`
          );
        }
      } else {
        if (subtotalAmount < settings.minOrderValue) {
          throw new Error(`O valor mínimo de encomenda é de €${settings.minOrderValue.toFixed(2)}.`);
        }
      }

      if (paymentMethod === 'fiado') {
        if (!creditDueDate || !creditDueDate.trim()) {
          throw new Error('Por favor selecione a Data de Pagamento / Vencimento para a compra a crédito ("Fiado").');
        }
        const due = new Date(creditDueDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (Number.isNaN(due.getTime()) || due < today) {
          throw new Error('A data de vencimento do crédito não pode ser anterior ao dia atual.');
        }
      }

      let client: AppUser | null = null;
      if (posData?.clientName?.trim()) {
        client = {
          id: selectedClientId || `pos_${Date.now()}`,
          name: posData.clientName.trim(),
          phone: posData.clientPhone?.trim() || '',
          role: 'user',
          accessKey: '',
          commissionRate: 0,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      } else if (user.role === 'controller' && selectedClientId) {
        client = clients.find((c) => c.id === selectedClientId) || null;
      }

      const isOperatorCheckout = user.role === 'controller' || user.role === 'admin' || user.role === 'super_admin';
      const order = await createOrder({
        items,
        currentUser: user,
        client,
        clientPhone: posData?.clientPhone?.trim() || client?.phone || user.phone || '',
        notes,
        deliveryMode,
        address,
        timeWindow,
        promoCode: appliedPromo?.code,
        paymentMethod,
        creditDueDate: paymentMethod === 'fiado' ? creditDueDate : null,
        creditStatus: paymentMethod === 'fiado' ? (isOperatorCheckout ? 'approved' : 'pending_approval') : 'none',
        nif,
        assignedControllerId:
          posData?.sellerId ||
          (user.role === 'controller' ? user.id : null) ||
          (client as any)?.assignedControllerId ||
          (client as any)?.controllerId ||
          null,
        assignedControllerName:
          posData?.sellerName ||
          (user.role === 'controller' ? user.name : null) ||
          (client as any)?.assignedControllerName ||
          (client as any)?.controllerName ||
          undefined,
        controllerName:
          posData?.sellerName ||
          (client as any)?.assignedControllerName ||
          (client as any)?.controllerName ||
          undefined,
        subtotalAmount,
        discountAmount,
        deliveryFee,
        totalAmount,
        deliveryZone: deliveryMode === 'delivery' ? deliveryCalc.zoneName : 'Takeaway (Santo Amaro)',
        estimatedDistanceKm: deliveryMode === 'delivery' ? deliveryCalc.estimatedDistanceKm : 0,
        deliveryPostalCode: deliveryMode === 'delivery' ? postalCode : '',
        deliveryLocality: deliveryMode === 'delivery' ? (deliveryCalc.detectedLocality || localityId) : 'Santo Amaro, Oeiras',
        isNightRate: deliveryMode === 'delivery' ? deliveryCalc.isNightRate : false,
      });

      await clearCart();
      return order;
    },
    [
      user,
      items,
      selectedClientId,
      notes,
      deliveryMode,
      address,
      postalCode,
      localityId,
      deliveryCalc,
      timeWindow,
      appliedPromo,
      paymentMethod,
      creditDueDate,
      nif,
      subtotalAmount,
      discountAmount,
      deliveryFee,
      totalAmount,
      settings.minOrderValue,
      clearCart,
    ]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        savedItems,
        totalItems,
        subtotalAmount,
        discountAmount,
        deliveryFee,
        totalAmount,
        selectedClientId,
        notes,
        draftUpdatedAt,
        deliveryMode,
        setDeliveryMode,
        address,
        setAddress,
        postalCode,
        setPostalCode,
        localityId,
        setLocalityId,
        deliveryCalc,
        timeWindow,
        setTimeWindow,
        promoCodeInput,
        setPromoCodeInput,
        appliedPromo,
        applyPromoCode,
        removePromoCode,
        paymentMethod,
        setPaymentMethod,
        creditDueDate,
        setCreditDueDate,
        nif,
        setNif,
        settings,
        setSelectedClientId,
        setNotes,
        addFromMenu,
        updateItemQuantity,
        updateItemObservation,
        removeItem,
        clearCart,
        saveCartAsDraft,
        saveForLater,
        moveToCart,
        deleteSavedItem,
        submitOrder,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
};
