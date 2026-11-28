const ICONS = {
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  orders: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  chart: '<path d="M18 20V10M12 20V4M6 20v-6"/>',
  mega: '<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>'
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
document.querySelectorAll('i[data-i]').forEach(el => el.replaceWith(Object.assign(document.createElement('span'), { innerHTML: icon(el.dataset.i), style: 'display:contents' })));

// Stat cards
const miniBars = () => {
  const h = [20, 35, 25, 40, 50, 35, 55, 70, 45, 60, 80, 95];
  return `<svg class="viz" viewBox="0 0 240 44" preserveAspectRatio="none">${h.map((v, i) =>
    `<rect x="${i * 20 + 2}" y="${44 - v * 0.44}" width="14" height="${v * 0.44}" rx="2" fill="#502d02"/>`).join('')}</svg>`;
};
const miniLine = () => `<svg class="viz" viewBox="0 0 240 44" preserveAspectRatio="none">
  <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#B93232" stop-opacity=".25"/><stop offset="1" stop-color="#B93232" stop-opacity="0"/></linearGradient></defs>
  <path d="M0 36C20 24 30 38 55 26S85 36 110 28 140 8 165 22 205 20 240 4V44H0Z" fill="url(#fade)"/>
  <path d="M0 36C20 24 30 38 55 26S85 36 110 28 140 8 165 22 205 20 240 4" fill="none" stroke="#B93232" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg>`;

// Uses the admin-auth Firebase bundle; only touches Firestore, never Auth.
const fmtR = n => 'R' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const shortDate = ts => {
  const d = ts && ts.toDate ? ts.toDate() : new Date(ts || Date.now());
  return d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
};

// Format payment provider for display
const formatPaymentProvider = method => {
  const map = {
    'paystack': 'Paystack'
  };
  return map[method] || method;
};

// Format location from shipping address
const formatLocation = address => {
  if (!address) return '—';
  const parts = [address.street2, address.city, address.state, address.postcode].filter(Boolean);
  return parts.length ? parts.join(', ') : '—';
};

if (window.DEEMA_ADMIN_PREVIEW) {
  const notice = document.getElementById('admin-preview-notice');
  if (notice) notice.hidden = false;
} else window.adminReady().then(({ db }) => {
  if (document.body.dataset.page !== 'dashboard') return;

  const ordersTable = document.getElementById('orders');
  const statsElement = document.getElementById('stats');
  const chartElement = document.getElementById('chart');
  let orders = [];
  let productCount = null;
  let customerCount = null;
  const statusLabels = {
    'pending-payment': 'Payment pending',
    'payment-review-required': 'Payment review required',
    paid: 'Paid'
  };
  const render = () => {
    if (productCount !== null && customerCount !== null) {
      const recentRevenueCents = orders.reduce((total, order) =>
        order.status === 'paid' && Number.isSafeInteger(order.amountCents)
          ? total + order.amountCents
          : total, 0);
      const recentOrders = orders.filter((order) => {
        const createdAt = order.createdAt && order.createdAt.toDate ? order.createdAt.toDate().getTime() : 0;
        return createdAt >= Date.now() - 864e5;
      }).length;
      const cards = [
        { label: 'Paid revenue (latest 500 orders)', value: fmtR(recentRevenueCents / 100) },
        { label: 'New orders (24h)', value: recentOrders.toLocaleString('en-US') },
        { label: 'Products', value: productCount.toLocaleString('en-US') },
        { label: 'Customers', value: customerCount.toLocaleString('en-US') }
      ];
      if (statsElement) statsElement.innerHTML = cards.map((card, index) => `<article class="card">
        <div class="row"><span>${esc(card.label)}</span>${index < 2 ? '<span class="badge">live</span>' : ''}</div>
        <strong>${esc(card.value)}</strong>${index < 2 ? (index ? miniLine() : miniBars()) : ''}</article>`).join('');
    }

    if (ordersTable) {
      ordersTable.innerHTML = orders.length ? orders.slice(0, 6).map((order) => {
        const customer = order.customerName || order.customerEmail || order.uid;
        const status = statusLabels[order.status] || order.status || 'Unknown';
        const total = Number.isSafeInteger(order.amountCents) ? order.amountCents / 100 : 0;
        return `<tr><td>${esc(order.id)}</td><td>${esc(customer)}</td><td>${esc(formatLocation(order.shippingAddress))}</td><td>${esc(formatPaymentProvider(order.paymentMethod))}</td><td>${esc(shortDate(order.createdAt))}</td>
          <td><span class="st ${esc(order.status || 'unknown')}">${esc(status)}</span></td><td>${Array.isArray(order.items) ? order.items.length : 0}</td><td>${esc(fmtR(total))}</td>
          <td><button class="act" aria-label="Edit order ${esc(order.id)}">${icon('edit')}</button></td></tr>`;
      }).join('') : '<tr><td colspan="9" class="empty">No orders yet.</td></tr>';
    }

    const days = [...Array(30)].map((_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (29 - i)); d.setHours(0, 0, 0, 0);
      return { d, v: 0 };
    });
    orders.forEach((order) => {
      if (order.status !== 'paid' || !Number.isSafeInteger(order.amountCents)) return;
      const ts = order.createdAt;
      const dt = ts && ts.toDate ? ts.toDate() : new Date(ts || 0);
      const slot = days.find(k => dt >= k.d && dt < new Date(k.d.getTime() + 864e5));
      if (slot) slot.v += order.amountCents / 100;
    });
    const vals = days.map(k => k.v);
    const max = Math.max(1000, ...vals);
    const W = 1100, H = 250, L = 52, R = 10, T = 22, B = 46, pw = W - L - R, ph = H - T - B;
    const x = i => L + (i + 0.5) * pw / vals.length, y = v => T + ph - v / max * ph, bw = pw / vals.length * 0.52;
    const tick = Math.ceil(max / 4 / 100) * 100;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily revenue, last 30 days" font-family='Manrope,Arial,sans-serif'>`;
    for (let v = 0; v <= max; v += tick) {
      s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#E4DBCF"/><text x="${L - 8}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#412603">R${v.toLocaleString('en-US')}</text>`;
    }
    vals.forEach((v, i) => {
      const lbl = `${days[i].d.getDate()}/${days[i].d.getMonth() + 1}`;
      s += `<rect x="${x(i) - bw / 2}" y="${y(v)}" width="${bw}" height="${y(0) - y(v)}" fill="#B93232"><title>Revenue: ${fmtR(v)} (${lbl})</title></rect>`;
      if (i % 5 === 0) s += `<text x="${x(i)}" y="${H - 22}" font-size="10.5" text-anchor="middle" fill="#412603">${lbl}</text>`;
    });
    s += `<text x="${W / 2}" y="${H - 4}" font-size="11.5" text-anchor="middle" fill="#111">Date</text>`;
    s += `<text transform="translate(11 ${T + ph / 2}) rotate(-90)" font-size="11" text-anchor="middle" fill="#111">Revenue</text></svg>`;
    if (chartElement) chartElement.innerHTML = s;
  };

  db.collection('profiles').onSnapshot((snapshot) => {
    customerCount = snapshot.size;
    render();
  }, (error) => {
    console.error('Could not load dashboard customers.', error);
    if (statsElement) statsElement.innerHTML = '<p class="empty">Customer totals could not be loaded.</p>';
  });
  db.collection('products').onSnapshot((snapshot) => {
    productCount = snapshot.size;
    render();
  }, (error) => {
    console.error('Could not load dashboard products.', error);
    if (statsElement) statsElement.innerHTML = '<p class="empty">Product totals could not be loaded.</p>';
  });
  db.collection('orders').orderBy('createdAt', 'desc').limit(500).onSnapshot((snapshot) => {
    orders = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    render();
  }, (error) => {
    console.error('Could not load dashboard orders.', error);
    if (ordersTable) ordersTable.innerHTML = '<tr><td colspan="9" class="empty">Orders could not be loaded. Refresh or check your admin access.</td></tr>';
    if (chartElement) chartElement.textContent = 'Revenue data could not be loaded.';
    if (statsElement) statsElement.innerHTML = '<p class="empty">Order totals could not be loaded.</p>';
  });
}).catch((error) => {
  console.error('Could not initialize the admin dashboard.', error);
  const ordersTable = document.getElementById('orders');
  if (ordersTable) ordersTable.innerHTML = '<tr><td colspan="9" class="empty">Dashboard data could not be loaded. Refresh or check your admin access.</td></tr>';
});
