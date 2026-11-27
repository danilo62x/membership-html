/* ===== Query helpers — table search/sort/paginate + membership metrics =====
   Ports React src/data/query.ts. Backs DataTable, dashboard KPIs and reports. */
(function (global) {
  // ---- Generic table helpers ----
  function getValue(row, key) {
    return key.split('.').reduce((o, k) => (o == null ? o : o[k]), row);
  }

  function searchRows(list, query, keys) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return list;
    return list.filter((row) =>
      keys.some((k) => {
        const v = getValue(row, k);
        return v != null && String(v).toLowerCase().includes(q);
      })
    );
  }

  function sortRows(list, key, dir) {
    if (!key) return list;
    const out = [...list];
    out.sort((a, b) => {
      const av = getValue(a, key);
      const bv = getValue(b, key);
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') return dir === 'desc' ? bv - av : av - bv;
      const cmp = String(av).localeCompare(String(bv));
      return dir === 'desc' ? -cmp : cmp;
    });
    return out;
  }

  function paginate(list, page, perPage) {
    const start = (page - 1) * perPage;
    return list.slice(start, start + perPage);
  }

  function pageCount(total, perPage) {
    return Math.max(1, Math.ceil(total / perPage));
  }

  // ---- Period helper ----
  function withinPeriod(iso, period) {
    if (period === 'all' || !period) return true;
    const days = period === '30d' ? 30 : period === '90d' ? 90 : 365;
    return new Date(iso).getTime() >= Date.now() - days * 86400000;
  }

  // ---- Subscriber filtering ----
  function filterSubscribers(list, f) {
    f = f || {};
    const q = (f.query || '').trim().toLowerCase();
    return list.filter((s) => {
      if (q && !(s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q))) return false;
      if (f.plan && s.plan !== f.plan) return false;
      if (f.status && s.status !== f.status) return false;
      return true;
    });
  }

  function sortSubscribersByNextCharge(list) {
    return [...list].sort((a, b) => +new Date(a.nextCharge) - +new Date(b.nextCharge));
  }

  // ---- Invoice filtering ----
  function filterInvoices(list, f, nameOf) {
    f = f || {};
    const q = (f.query || '').trim().toLowerCase();
    return list.filter((inv) => {
      if (q && !(inv.number.toLowerCase().includes(q) || (nameOf(inv.subscriberId) || '').toLowerCase().includes(q)))
        return false;
      if (f.status && inv.status !== f.status) return false;
      if (!withinPeriod(inv.date, f.period)) return false;
      return true;
    });
  }

  function sortInvoicesByDateDesc(list) {
    return [...list].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  }

  // ---- Core metrics ----
  function totalMrr(subscriptions) {
    return Math.round(subscriptions.reduce((sum, s) => sum + s.mrr, 0) * 100) / 100;
  }

  function countByStatus(subscribers, status) {
    return subscribers.filter((s) => s.status === status).length;
  }

  function startedThisMonth(iso) {
    const d = new Date(iso);
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }

  function dashboardMetrics(subscribers, subscriptions) {
    const mrr = totalMrr(subscriptions);
    const active = countByStatus(subscribers, 'ativo');
    const trials = countByStatus(subscribers, 'trial');
    const churn = Data.CHURN_SERIES;
    const churnRate = churn[churn.length - 1].value;
    const prevChurn = churn[churn.length - 2].value;
    const prevMrr = Data.MRR_SERIES[Data.MRR_SERIES.length - 2].value;
    const newSubs = Data.NEW_SUBS_SERIES;
    const newThisMonth = subscribers.filter((s) => startedThisMonth(s.startedAt)).length;
    const withLtv = subscribers.filter((s) => s.ltv > 0);
    const avgLtv = withLtv.length ? withLtv.reduce((sum, s) => sum + s.ltv, 0) / withLtv.length : 0;

    return {
      mrr,
      mrrTrend: prevMrr ? ((mrr - prevMrr) / prevMrr) * 100 : 0,
      activeSubscribers: active,
      activeTrend: 4.2,
      churnRate,
      churnTrend: churnRate - prevChurn,
      newThisMonth: newThisMonth || newSubs[newSubs.length - 1].value,
      trials,
      avgLtv: Math.round(avgLtv * 100) / 100,
      arr: Math.round(mrr * 12 * 100) / 100,
    };
  }

  // ---- Chart series ----
  function mrrSeries() {
    return Data.MRR_SERIES;
  }
  function churnSeries() {
    return Data.CHURN_SERIES;
  }
  function newSubsSeries() {
    return Data.NEW_SUBS_SERIES;
  }
  function revenueByPlan(subscriptions) {
    return Data.revenueByPlanFrom(subscriptions);
  }

  function subscribersByStatus(subscribers) {
    const order = ['ativo', 'trial', 'inadimplente', 'cancelado'];
    return order.map((status) => ({ status, count: countByStatus(subscribers, status) }));
  }

  function cohortRetention() {
    return Data.COHORT_RETENTION;
  }

  // ---- Per-subscriber helpers ----
  function invoicesForSubscriber(invoices, subscriberId) {
    return sortInvoicesByDateDesc(invoices.filter((i) => i.subscriberId === subscriberId));
  }
  function subscriptionForSubscriber(subscriptions, subscriberId) {
    return subscriptions.find((s) => s.subscriberId === subscriberId);
  }
  function subscriberName(subscribers, id) {
    const s = subscribers.find((x) => x.id === id);
    return s ? s.name : '—';
  }
  function planLabel(plan) {
    return Data.planById(plan).name;
  }

  global.Query = {
    searchRows,
    sortRows,
    paginate,
    pageCount,
    filterSubscribers,
    sortSubscribersByNextCharge,
    filterInvoices,
    sortInvoicesByDateDesc,
    totalMrr,
    countByStatus,
    dashboardMetrics,
    mrrSeries,
    churnSeries,
    newSubsSeries,
    revenueByPlan,
    subscribersByStatus,
    cohortRetention,
    invoicesForSubscriber,
    subscriptionForSubscriber,
    subscriberName,
    planLabel,
  };
})(window);
