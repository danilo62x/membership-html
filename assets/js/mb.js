/* ===== Membership stores — ports React useSubStore (mb-sub) + useCheckoutStore (mb-checkout) =====
   mb-sub: plans / subscribers / subscriptions / invoices / content + persisted filters.
   Mutations: addPlan, updatePlan, archivePlan, setSubscriberStatus, retryInvoice,
   addContent, toggleContentPublished, filter setters. mb-checkout: selectedPlan + cycle. */
(function (global) {
  const SUB_KEY = 'mb-sub';
  const CHECKOUT_KEY = 'mb-checkout';

  const EMPTY_SUBSCRIBER_FILTERS = { query: '', plan: '', status: '' };
  const EMPTY_INVOICE_FILTERS = { query: '', status: '', period: 'all' };

  // ---- mb-sub store -------------------------------------------------------
  const DEFAULTS = () => ({
    plans: Data.PLANS,
    subscribers: Data.SUBSCRIBERS,
    subscriptions: Data.SUBSCRIPTIONS,
    invoices: Data.INVOICES,
    content: Data.CONTENT,
    subscriberFilters: { ...EMPTY_SUBSCRIBER_FILTERS },
    invoiceFilters: { ...EMPTY_INVOICE_FILTERS },
  });

  let state = DEFAULTS();
  const listeners = new Set();
  let seq = 0;
  const nextId = (p) => `${p}-${Date.now()}-${++seq}`;

  function load() {
    try {
      const raw = localStorage.getItem(SUB_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        state = {
          plans: p.plans || Data.PLANS,
          subscribers: p.subscribers || Data.SUBSCRIBERS,
          subscriptions: p.subscriptions || Data.SUBSCRIPTIONS,
          invoices: p.invoices || Data.INVOICES,
          content: p.content || Data.CONTENT,
          subscriberFilters: { ...EMPTY_SUBSCRIBER_FILTERS, ...(p.subscriberFilters || {}) },
          invoiceFilters: { ...EMPTY_INVOICE_FILTERS, ...(p.invoiceFilters || {}) },
        };
      }
    } catch (_) {}
  }

  function persist() {
    try {
      localStorage.setItem(SUB_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function set(patch) {
    state = { ...state, ...patch };
    persist();
    listeners.forEach((cb) => cb(state));
  }

  function get() {
    return state;
  }

  function subscribe(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  function syncSubscription(sub, prev) {
    return {
      id: (prev && prev.id) || `subscription-${sub.id}`,
      subscriberId: sub.id,
      plan: sub.plan,
      cycle: sub.cycle,
      status: sub.status,
      mrr: sub.status === 'ativo' ? Data.planMrr(sub.plan, sub.cycle) : 0,
      renewsAt: sub.nextCharge,
    };
  }

  // ---- plans ----
  function updatePlan(id, patch) {
    set({ plans: state.plans.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  }
  function addPlan(plan) {
    if (state.plans.some((p) => p.id === plan.id)) {
      updatePlan(plan.id, plan);
      return;
    }
    set({ plans: [...state.plans, { ...plan, active: true }] });
  }
  function archivePlan(id) {
    set({ plans: state.plans.map((p) => (p.id === id ? { ...p, active: !p.active } : p)) });
  }

  // ---- subscribers / subscriptions ----
  function setSubscriberStatus(id, status) {
    const subscribers = state.subscribers.map((s) => (s.id === id ? { ...s, status } : s));
    const target = subscribers.find((s) => s.id === id);
    const subscriptions = state.subscriptions.map((sub) =>
      sub.subscriberId === id && target ? syncSubscription(target, sub) : sub
    );
    set({ subscribers, subscriptions });
  }

  // ---- invoices ----
  function retryInvoice(id) {
    set({
      invoices: state.invoices.map((inv) =>
        inv.id === id && inv.status !== 'paga' ? { ...inv, status: 'paga' } : inv
      ),
    });
    const inv = state.invoices.find((i) => i.id === id);
    if (inv) {
      const sub = state.subscribers.find((s) => s.id === inv.subscriberId);
      if (sub && sub.status === 'inadimplente') setSubscriberStatus(sub.id, 'ativo');
    }
  }

  // ---- content ----
  function addContent(item) {
    const content = { ...item, id: nextId('c') };
    set({ content: [content, ...state.content] });
    return content;
  }
  function toggleContentPublished(id) {
    set({ content: state.content.map((c) => (c.id === id ? { ...c, published: !c.published } : c)) });
  }

  // ---- filters ----
  function setSubscriberFilters(patch) {
    set({ subscriberFilters: { ...state.subscriberFilters, ...patch } });
  }
  function resetSubscriberFilters() {
    set({ subscriberFilters: { ...EMPTY_SUBSCRIBER_FILTERS } });
  }
  function setInvoiceFilters(patch) {
    set({ invoiceFilters: { ...state.invoiceFilters, ...patch } });
  }
  function resetInvoiceFilters() {
    set({ invoiceFilters: { ...EMPTY_INVOICE_FILTERS } });
  }

  function reset() {
    set(DEFAULTS());
  }

  // ---- mb-checkout store --------------------------------------------------
  let checkout = { selectedPlan: 'pro', cycle: 'monthly' };
  function loadCheckout() {
    try {
      const raw = localStorage.getItem(CHECKOUT_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        checkout = {
          selectedPlan: p.selectedPlan || 'pro',
          cycle: p.cycle || 'monthly',
        };
      }
    } catch (_) {}
  }
  function persistCheckout() {
    try {
      localStorage.setItem(CHECKOUT_KEY, JSON.stringify(checkout));
    } catch (_) {}
  }
  function getCheckout() {
    return checkout;
  }
  function selectPlan(plan) {
    checkout = { ...checkout, selectedPlan: plan };
    persistCheckout();
  }
  function setCycle(cycle) {
    checkout = { ...checkout, cycle };
    persistCheckout();
  }

  load();
  loadCheckout();

  global.MB = {
    EMPTY_SUBSCRIBER_FILTERS,
    EMPTY_INVOICE_FILTERS,
    get,
    set,
    subscribe,
    addPlan,
    updatePlan,
    archivePlan,
    setSubscriberStatus,
    retryInvoice,
    addContent,
    toggleContentPublished,
    setSubscriberFilters,
    resetSubscriberFilters,
    setInvoiceFilters,
    resetInvoiceFilters,
    reset,
    // checkout
    getCheckout,
    selectPlan,
    setCycle,
  };
})(window);
