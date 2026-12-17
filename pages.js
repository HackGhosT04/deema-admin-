const PAGES = {};
const view = $('#view');
const sw = on => `<button class="sw${on ? ' on' : ''}" role="switch" aria-checked="${!!on}"></button>`;
const chipsHtml = (list, cur, prefix = '') => list.map(s => `<button class="chip${s === cur ? ' on' : ''}" data-f="${prefix}${s}">${s}</button>`).join('');
const confirmDel = (what, fn) => modal('Delete ' + what + '?', '<p>This cannot be undone.</p>', [{
  label: 'Delete',
  kind: 'danger',
  fn: async () => {
    try {
      await fn();
      toast(what + ' deleted');
    } catch (error) {
      console.error(`Could not delete ${what}.`, error);
      toast(error.message || `Could not delete ${what}.`);
      return false;
    }
  }
}]);

PAGES.orders = () => {
  const rows = [];
  let loadMessage = 'Loading orders…';
  let f = 'All', q = new URLSearchParams(location.search).get('q') || '';
  let pf = 'All';
  view.innerHTML = `<div class="toolbar"><input class="field search" id="q" placeholder="Search orders" value="${esc(q)}"><div class="chips" id="chips"></div></div>
  <section class="panel"><div class="tbl"><table><thead><tr><th>Order ID</th><th>Customer Name</th><th>Location</th><th>Payment Provider</th><th>Date</th><th>Status</th><th>Items</th><th>Total Amount</th><th>Actions</th></tr></thead><tbody id="rows"></tbody></table></div></section>`;
  const draw = () => {
    $('#chips').innerHTML = chipsHtml(['All', 'Pending', 'Paid', 'Payment review required', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Refunded'], f) + chipsHtml(['All', 'Ozow'], pf, 'pp:');
    const l = rows.filter(r => 
      (f === 'All' || r.status === f) && 
      (pf === 'All' || r.provider === pf) && 
      (r.id + r.name + r.uid + r.location + r.provider).toLowerCase().includes(q.toLowerCase())
    );
    const cols = l.length ? l.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(r.name)}</td><td>${esc(r.location || '—')}</td><td>${esc(r.provider || '—')}</td><td>${esc(r.date)}</td><td><span class="st ${esc(r.statusCode)}">${esc(r.status)}</span></td><td>${r.items}</td><td>${esc(r.total)}</td>
      <td><button class="act" data-a="details" data-id="${esc(r.id)}" aria-label="View details for ${esc(r.id)}">${icon('orders')}</button><button class="act" data-a="edit" data-id="${esc(r.id)}" aria-label="Edit ${esc(r.id)}">${icon('edit')}</button></td></tr>`).join('') : `<tr><td colspan="9" class="empty">${esc(loadMessage)}</td></tr>`;
    $('#rows').innerHTML = cols;
  };
  $('#q').oninput = e => { q = e.target.value; draw(); };
  $('#chips').onclick = e => { 
    const c = e.target.closest('[data-f]'); 
    if (c) { 
      if (c.dataset.f.startsWith('pp:')) {
        pf = c.dataset.f.replace('pp:', '');
      } else {
        f = c.dataset.f; 
      }
      draw(); 
    } 
  };
  $('#rows').onclick = e => {
    const b = e.target.closest('.act'); if (!b) return;
    const r = rows.find(x => x.id === b.dataset.id);
    if (!r) return;
    if (b.dataset.a === 'details') {
      const itemRows = r.orderItems.filter((item) => item && typeof item === 'object').map((item) =>
        `<li>${esc(item.productName || item.id)} × ${Number(item.quantity) || 0} — R${((Number(item.unitPriceCents) || 0) / 100).toFixed(2)} each</li>`
      ).join('');
      const address = r.shippingAddress;
      const addressLines = [address.street1, address.street2, address.city, address.state, address.postcode, address.country]
        .filter(Boolean).map(esc).join('<br>');
      modal(`Order ${r.id}`, `
        <p><strong>Customer:</strong> ${esc(r.name)} (${esc(r.customerEmail || 'no email recorded')})</p>
        <p><strong>Cellphone:</strong> ${esc(r.customerPhone || 'Not recorded')}</p>
        <p><strong>Customer UID:</strong> ${esc(r.uid || '—')}</p>
        <p><strong>Status:</strong> ${esc(r.status)}</p>
        <p><strong>Payment:</strong> ${esc(r.provider)} · ${esc(r.total)} · Ref ${esc(r.paymentReference || '—')}</p>
        <p><strong>Refund status:</strong> ${esc(r.refundStatus || '—')}</p>
        <p><strong>Subtotal:</strong> R${(r.subtotalCents / 100).toFixed(2)} · <strong>Delivery:</strong> R${(r.shippingCents / 100).toFixed(2)} · <strong>Discount:</strong> R${(r.discountCents / 100).toFixed(2)}</p>
        <p><strong>Delivery option:</strong> ${esc(r.deliveryProvider || '—')}</p>
        <p><strong>Placed:</strong> ${esc(r.date)}</p>
        <p><strong>Shipping address:</strong><br>${addressLines || 'Not recorded'}</p>
        <p><strong>Items:</strong></p><ul>${itemRows || '<li>No line items recorded</li>'}</ul>
        ${r.trackingNumber ? `<p><strong>Tracking:</strong> ${esc(r.carrier)} ${esc(r.trackingNumber)}</p>` : ''}
        ${r.trackingUrl ? `<p><a href="${esc(r.trackingUrl)}" target="_blank" rel="noopener noreferrer">Open tracking page</a></p>` : ''}`,
      []);
      return;
    }
    
    const statuses = ['pending-payment', 'payment-review-required', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
    if (r.statusCode === 'paid') statuses.unshift('paid');
    if (r.statusCode === 'refunded' ||
        (r.provider === 'Ozow' && r.paymentStatus === 'paid' &&
         !['pending', 'submitted', 'complete'].includes(r.refundStatus))) {
      statuses.push('refunded');
    }
    const statusOptions = statuses.map(s => `<option value="${s}"${s === r.statusCode ? ' selected' : ''}>${s.replace(/-/g, ' ')}</option>`).join('');
    const carriers = ['BobGo', 'Courier Guy', 'Fastway', 'Aramex', 'DHL', 'FedEx', 'UPS', 'Other'];
    const carrierOptions = carriers.map(c => {
      const value = c.toLowerCase().replace(/\s+/g, '-');
      return `<option value="${value}"${value === r.carrier ? ' selected' : ''}>${c}</option>`;
    }).join('');
    const trackingHtml = `
      <label>Tracking Number<input class="field" id="mTracking" value="${esc(r.trackingNumber || '')}" placeholder="e.g. 1234567890"></label>
      <label>Carrier<select class="field" id="mCarrier">${carrierOptions}</select></label>
      <label>Tracking URL (optional)<input class="field" id="mTrackingUrl" type="url" value="${esc(r.trackingUrl || '')}" placeholder="Auto-generated if left blank"></label>
    `;
    
    modal('Edit ' + r.id, `<p><strong>${esc(r.name)}</strong></p><label>Status<select class="field" id="m2">${statusOptions}</select></label>${trackingHtml}`,
      [{ label: 'Save', fn: async m => {
          const newStatus = $('#m2', m).value;
          const oldStatus = r.statusCode;
          const trackingNumber = $('#mTracking', m)?.value?.trim() || '';
          const carrier = $('#mCarrier', m)?.value || '';
          const trackingUrl = $('#mTrackingUrl', m)?.value?.trim() || '';
          const trackingChanged = trackingNumber !== r.trackingNumber ||
            carrier !== r.carrier || trackingUrl !== r.trackingUrl;
          if (['shipped', 'delivered'].includes(newStatus) && (!trackingNumber || !carrier)) {
            toast('Add a tracking number and carrier before marking this order shipped or delivered.');
            return false;
          }
          
          const btn = $('.macts .btn:not(.ghost)', m);
          if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
          
          try {
            const fb = await window.adminReady();
            const token = await fb.auth.currentUser.getIdToken();
            const projectId = window.DEEMA_FIREBASE_CONFIG.projectId;
            
            // Update status if changed
            if (newStatus === 'refunded' && newStatus !== oldStatus) {
              const resp = await fetch(`https://europe-west1-${projectId}.cloudfunctions.net/requestOzowRefund`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ orderId: r.id })
              });
              const data = await resp.json();
              if (!resp.ok) throw new Error(data.error || 'Failed to request the Ozow refund');
              toast(`Refund request ${data.status}. The order updates after Ozow confirms it.`);
            } else if (newStatus !== oldStatus) {
              const resp = await fetch(`https://europe-west1-${projectId}.cloudfunctions.net/updateOrderStatus`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ orderId: r.id, newStatus })
              });
              const data = await resp.json();
              if (!resp.ok) throw new Error(data.error || 'Failed to update status');
              r.status = newStatus;
              r.statusCode = newStatus;
              toast(r.id + ' status updated to ' + newStatus);
            }
            
            // Update tracking if provided and status is shipped/delivered
            if (trackingChanged && trackingNumber && carrier) {
                const trackResp = await fetch(`https://europe-west1-${projectId}.cloudfunctions.net/updateOrderTracking`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                  },
                  body: JSON.stringify({ 
                    orderId: r.id, 
                    trackingNumber, 
                    carrier,
                    trackingUrl: trackingUrl || undefined
                  })
                });
                const trackData = await trackResp.json();
                if (!trackResp.ok) throw new Error(trackData.error || 'Failed to update tracking');
                r.trackingNumber = trackingNumber;
                r.carrier = carrier;
                r.trackingUrl = trackData.trackingUrl;
                toast('Tracking information updated.');
            }
            
            draw();
          } catch (err) {
            toast(err.message || 'Could not update order');
            if (btn) { btn.disabled = false; btn.textContent = 'Save'; }
            return false; // keep modal open
          }
        } }]);
  };
  draw();
  window.adminReady().then(({ db }) => {
    db.collection('orders').orderBy('createdAt', 'desc').limit(100).onSnapshot((snapshot) => {
      const labels = {
        'pending-payment': 'Pending',
        paid: 'Paid',
        'payment-review-required': 'Payment review required',
        pending: 'Pending',
        confirmed: 'Confirmed',
        processing: 'Processing',
        shipped: 'Shipped',
        delivered: 'Delivered',
        cancelled: 'Cancelled',
        refunded: 'Refunded'
      };
      rows.splice(0, rows.length, ...snapshot.docs.map((doc) => {
        const data = doc.data();
        const address = data.shippingAddress || {};
        const statusCode = data.status || 'pending-payment';
        const createdAt = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : null;
        const amountCents = Number(data.amountCents);
        return {
          id: doc.id,
          uid: data.uid || '',
          customerEmail: data.customerEmail || '',
          customerPhone: data.customerPhone || '',
          name: data.customerName || data.customerEmail || data.uid || 'Customer',
          location: [address.street2, address.city, address.state, address.postcode].filter(Boolean).join(', '),
          provider: data.paymentMethod === 'ozow' ? 'Ozow' : data.paymentMethod || '—',
          paymentStatus: data.paymentStatus || '',
          refundStatus: data.refundStatus || '',
          paymentReference: data.paymentReference || data.merchantTransactionId || '',
          date: createdAt ? createdAt.toLocaleDateString('en-ZA') : '—',
          status: labels[statusCode] || statusCode,
          statusCode,
          items: Array.isArray(data.items) ? data.items.length : 0,
          total: `R${(Number.isFinite(amountCents) ? amountCents / 100 : 0).toFixed(2)}`,
          subtotalCents: Math.round((Number(data.subtotal) || 0) * 100),
          shippingCents: Number(data.shippingCents) || 0,
          discountCents: Number(data.discountCents) || 0,
          deliveryProvider: data.deliveryProvider || '',
          trackingNumber: data.trackingNumber || '',
          carrier: data.carrier || '',
          trackingUrl: data.trackingUrl || '',
          orderItems: Array.isArray(data.items) ? data.items : [],
          shippingAddress: address
        };
      }));
      loadMessage = snapshot.empty ? 'No orders yet.' : '';
      draw();
    }, (error) => {
      console.error('Could not load orders.', error);
      loadMessage = 'Orders could not be loaded. Refresh the page or check your admin access.';
      draw();
    });
  }).catch((error) => {
    console.error('Could not initialize the orders page.', error);
    loadMessage = 'Orders could not be loaded. Refresh the page or check your admin access.';
    draw();
  });
};

PAGES.products = () => {
  // Real catalogue: uploaded by the admin into Firestore, images into Storage.
  const builtIns = [
    { id: 'curl-cream', name: 'Leave-in-cream' },
    { id: 'scalp-oil', name: 'All-in-One Hair Oil' },
    { id: 'shine-mist', name: 'Hydra-quench Mist' },
    { id: 'starter-trio', name: 'Hydration Trio' }
  ];
  let items = [];
  let builtInInventory = new Map();
  view.innerHTML = `<div class="toolbar"><input class="field search" id="q" placeholder="Search products"><button class="btn" id="import-legacy">Import current catalog</button><button class="btn right" id="add">Add product</button></div>
  <p class="form-status">Import the existing Deema catalog, or use “Add product” to upload a product photo, details, price and stock. Visible products appear in the storefront; set the real on-hand quantity before opening checkout.</p>
  <section class="panel"><div class="panel-head"><h3>Checkout delivery pricing</h3></div>
    <p class="form-status">Product prices are saved to the catalog and read by the checkout server. These delivery settings are also used by the server for new quotes and payment requests. Pending orders keep their original price.</p>
    <form id="delivery-settings-form" class="toolbar">
      <label>Delivery fee (R)<input class="field" id="delivery-fee" type="number" min="0" max="100000" step="0.01" value="99.00" required></label>
      <label>Free delivery above product subtotal (R)<input class="field" id="free-delivery-threshold" type="number" min="0" max="100000" step="0.01" value="850.00" required></label>
      <button class="btn" id="save-delivery-settings" type="submit">Save delivery pricing</button>
    </form>
    <p class="form-status" id="delivery-settings-status" role="status" aria-live="polite"></p>
  </section>
  <p class="form-status" id="catalog-import-status" role="status" aria-live="polite"></p>
  <section class="panel" id="legacy-inventory-panel"><div class="panel-head"><h3>Legacy inventory (before catalog import)</h3></div><div class="tbl"><table><thead><tr><th>Product</th><th>On hand</th><th>Reserved</th><th>Available</th><th>Actions</th></tr></thead><tbody id="built-in-rows"></tbody></table></div></section>
  <section class="panel"><div class="tbl"><table><thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>Visible</th><th>Actions</th></tr></thead><tbody id="rows"></tbody></table></div></section>`;
  let q = '';
  const parseRandToCents = (value) => {
    const match = String(value).trim().match(/^(\d{1,6})(?:\.(\d{1,2}))?$/);
    if (!match) return null;
    const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
    return Number.isSafeInteger(cents) && cents <= 10000000 ? cents : null;
  };
  const loadDeliverySettings = async () => {
    const status = $('#delivery-settings-status');
    try {
      const { db } = await window.adminReady();
      const snapshot = await db.collection('storeSettings').doc('commerce').get();
      if (!snapshot.exists) return;
      const settings = snapshot.data();
      if (Number.isSafeInteger(settings.shippingFeeCents) && settings.shippingFeeCents >= 0 &&
          settings.shippingFeeCents <= 10000000) {
        $('#delivery-fee').value = (settings.shippingFeeCents / 100).toFixed(2);
      }
      if (Number.isSafeInteger(settings.freeShippingThresholdCents) &&
          settings.freeShippingThresholdCents >= 0 && settings.freeShippingThresholdCents <= 10000000) {
        $('#free-delivery-threshold').value = (settings.freeShippingThresholdCents / 100).toFixed(2);
      }
      if (!Number.isSafeInteger(settings.shippingFeeCents) ||
          !Number.isSafeInteger(settings.freeShippingThresholdCents)) {
        status.textContent = 'Saved delivery settings are incomplete or invalid. Review both values and save to repair them.';
      }
    } catch (error) {
      console.error('Could not load checkout delivery settings.', error);
      status.textContent = error.message || 'Could not load delivery settings.';
    }
  };
  $('#delivery-settings-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const shippingFeeCents = parseRandToCents($('#delivery-fee').value);
    const freeShippingThresholdCents = parseRandToCents($('#free-delivery-threshold').value);
    const status = $('#delivery-settings-status');
    if (shippingFeeCents === null || freeShippingThresholdCents === null) {
      status.textContent = 'Enter delivery amounts between R0 and R100,000, using no more than two decimal places.';
      return;
    }
    const button = $('#save-delivery-settings');
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      const fb = await window.adminReady();
      const user = fb.auth.currentUser;
      if (!user) throw new Error('Sign in again before changing delivery pricing.');
      await fb.db.collection('storeSettings').doc('commerce').set({
        shippingFeeCents,
        freeShippingThresholdCents,
        updatedAt: fb.serverTimestamp(),
        updatedBy: user.uid
      }, { merge: true });
      status.textContent = 'Delivery pricing saved. New checkout quotes and payment requests will use these settings.';
    } catch (error) {
      console.error('Could not save checkout delivery settings.', error);
      status.textContent = error.message || 'Could not save delivery settings.';
    } finally {
      button.disabled = false;
      button.textContent = 'Save delivery pricing';
    }
  });
  loadDeliverySettings();
  const drawBuiltInInventory = () => {
    $('#built-in-rows').innerHTML = builtIns.filter((product) => !items.some((item) => item.id === product.id)).map((product) => {
      const inventory = builtInInventory.get(product.id) || { stock: 0, reservedStock: 0 };
      return `<tr><td>${esc(product.name)}</td><td>${inventory.stock}</td><td>${inventory.reservedStock}</td><td>${Math.max(0, inventory.stock - inventory.reservedStock)}</td><td><button class="act" data-inventory-id="${product.id}" aria-label="Set stock for ${esc(product.name)}">${icon('edit')}</button></td></tr>`;
    }).join('');
  };
  const img = p => p.imageUrl
    ? `<img class="pthumb" src="${esc(p.imageUrl)}" alt="">`
    : `<span class="pthumb ph" aria-hidden="true">${icon('tag')}</span>`;
  const draw = () => {
    const l = items.filter(p => p.name.toLowerCase().includes(q.toLowerCase()));
    $('#rows').innerHTML = l.length ? l.map(p => {
      const available = Math.max(0, p.stock - p.reservedStock);
      return `<tr><td><span class="pwrap">${img(p)}<span>${esc(p.name)}</span></span></td><td>R${p.price.toFixed(2)}</td><td>${available} available / ${p.stock} on hand</td><td>${sw(p.visible).replace('<button', `<button data-i="${items.indexOf(p)}"`)}</td>
      <td><button class="act" data-a="edit" data-i="${items.indexOf(p)}" aria-label="Edit ${esc(p.name)}">${icon('edit')}</button><button class="act" data-a="del" data-i="${items.indexOf(p)}" aria-label="Delete ${esc(p.name)}">${icon('trash')}</button></td></tr>`;
    }).join('') : '<tr><td colspan="5" class="empty">No products yet. Use “Add product” to create the first listing.</td></tr>';
  };
  const refresh = () => Promise.all([
    window.adminListProducts(),
    window.adminReady().then(({ db }) => db.collection('inventory').get())
  ]).then(([list, inventorySnapshot]) => {
    items = list;
    builtInInventory = new Map(inventorySnapshot.docs.map((doc) => [doc.id, doc.data()]));
    $('#legacy-inventory-panel').hidden = builtIns.every((product) => list.some((item) => item.id === product.id));
    drawBuiltInInventory();
    draw();
  }).catch((error) => {
    console.error('Could not load products.', error);
    $('#rows').innerHTML = '<tr><td colspan="5" class="empty">Products could not be loaded. Refresh the page or check your admin access.</td></tr>';
  });
  const form = p => modal(p ? 'Edit product' : 'Upload product', `
    <label>Product photo${p ? ' (leave blank to keep the current one)' : ''}<input class="field" id="mImg" type="file" accept="image/*"></label>
    <label>Name<input class="field" id="m1" maxlength="120" value="${p ? esc(p.name) : ''}" placeholder="e.g. Hydrating Hair Spray"></label>
    <label>Description<input class="field" id="mDesc" maxlength="500" value="${p ? esc(p.description) : ''}" placeholder="Short description"></label>
    <label>Subtitle<input class="field" id="mSubtitle" value="${p ? esc(p.subtitle) : ''}" maxlength="240" placeholder="Optional product detail"></label>
    <label>Category<input class="field" id="mCategory" value="${p ? esc(p.category) : 'nourish'}" maxlength="40" placeholder="e.g. nourish"></label>
    <label>Price (R)<input class="field" id="m2" type="number" min="0" step="0.01" value="${p ? p.price : ''}"></label>
    <label>Available to sell<input class="field" id="m3" type="number" min="0" max="100000" step="1" value="${p ? Math.max(0, p.stock - p.reservedStock) : ''}" placeholder="e.g. 25"></label>
    <p class="form-status">${p ? `${p.reservedStock} unit(s) are reserved for active checkouts. Saving adds this amount to the available quantity to set total stock on hand.` : 'This is the quantity customers can buy immediately.'}</p>
    <label>Badge (optional)<input class="field" id="mBadge" value="${p ? esc(p.badge) : ''}" maxlength="60" placeholder="e.g. Best seller"></label>
    <label>Ingredients<textarea class="field" id="mIngredients" maxlength="5000">${p ? esc(p.ingredients) : ''}</textarea></label>
    <label>Directions (one step per line)<textarea class="field" id="mDirections">${p ? esc(p.directions.join('\n')) : ''}</textarea></label>
    <label><input id="mBundle" type="checkbox"${p && p.isBundle ? ' checked' : ''}> List as a bundle</label>`,
    [{ label: p ? 'Save changes' : 'Upload product', fn: m => {
      const name = $('#m1', m).value.trim(), price = +$('#m2', m).value;
      const description = $('#mDesc', m).value.trim();
      const availableStock = Number($('#m3', m).value);
      const reservedStock = p ? p.reservedStock : 0;
      const stock = availableStock + reservedStock;
      const file = $('#mImg', m).files[0];
      const directions = $('#mDirections', m).value.split(/\r?\n/).map((step) => step.trim()).filter(Boolean);
      if (!name || !Number.isFinite(price) || price < 0 || !Number.isSafeInteger(availableStock) ||
          availableStock < 0 || !Number.isSafeInteger(stock) || stock > 100000) {
        toast('Enter a name, valid price and a whole-number available quantity between 0 and 100,000.');
        return false;
      }
      if (name.length > 120 || description.length > 500 || directions.length > 20) {
        toast('Keep the name under 120 characters, description under 500 characters, and directions to 20 steps or fewer.');
        return false;
      }
      if (!p && !file) { toast('Choose a product photo to upload'); return false; }
      if (file && (file.size === 0 || file.size >= 5 * 1024 * 1024 ||
          (file.type && !file.type.startsWith('image/')))) {
        toast('Choose a valid image smaller than 5 MB.');
        return false;
      }
      const btn = $('.macts .btn:not(.ghost)', m); if (btn) { btn.disabled = true; btn.textContent = 'Uploading…'; }
      window.adminSaveProduct({
        id: p && p.id,
        name,
        description,
        subtitle: $('#mSubtitle', m).value.trim(),
        ingredients: $('#mIngredients', m).value.trim(),
        directions,
        category: $('#mCategory', m).value.trim(),
        badge: $('#mBadge', m).value.trim(),
        isBundle: $('#mBundle', m).checked,
        price,
        stock,
        reservedStock,
        visible: p ? p.visible : true
      }, file)
        .then(() => { toast(name + (p ? ' updated' : ' uploaded to the shop')); m.remove(); refresh(); })
        .catch(err => { toast(err.friendly || err.message || 'Upload failed'); if (btn) { btn.disabled = false; btn.textContent = p ? 'Save changes' : 'Upload product'; } });
      return false; // keep the modal open until the upload settles
    } }]);
  $('#add').onclick = () => form();
  $('#q').oninput = e => { q = e.target.value; draw(); };
  $('#import-legacy').onclick = async () => {
    const button = $('#import-legacy');
    const status = $('#catalog-import-status');
    button.disabled = true;
    status.textContent = 'Importing current products and copying images into Firebase Storage…';
    try {
      const fb = await window.adminReady();
      const token = await fb.auth.currentUser.getIdToken();
      const projectId = window.DEEMA_FIREBASE_CONFIG.projectId;
      const response = await fetch(`https://europe-west1-${projectId}.cloudfunctions.net/migrateLegacyCatalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({})
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not import the current catalog.');
      status.textContent = `Imported ${result.imported.length} product(s); ${result.skipped.length} already existed. Their images are now stored in Firebase Storage.`;
      await refresh();
    } catch (error) {
      console.error('Could not import the current product catalog.', error);
      status.textContent = error.message || 'Could not import the current catalog.';
    } finally {
      button.disabled = false;
    }
  };
  $('#built-in-rows').onclick = (event) => {
    const button = event.target.closest('[data-inventory-id]');
    if (!button) return;
    const product = builtIns.find((item) => item.id === button.dataset.inventoryId);
    if (!product) return;
    const inventory = builtInInventory.get(product.id) || { stock: 0, reservedStock: 0 };
    modal(`Set stock: ${product.name}`, `
      <p>Set the quantity customers can buy. Active checkouts keep their reserved units separate.</p>
      <p class="form-status">${inventory.reservedStock} unit(s) currently reserved. Total on hand will be available stock plus reserved stock.</p>
      <label>Available to sell<input class="field" id="builtInStock" type="number" min="0" max="100000" step="1" value="${Math.max(0, inventory.stock - inventory.reservedStock)}"></label>`,
    [{ label: 'Save stock', fn: async (modalElement) => {
      const availableStock = Number($('#builtInStock', modalElement).value);
      const stock = availableStock + inventory.reservedStock;
      if (!Number.isSafeInteger(availableStock) || availableStock < 0 ||
          !Number.isSafeInteger(stock) || stock > 100000) {
        toast('Enter a whole-number available quantity between 0 and 100,000.');
        return false;
      }
      const saveButton = $('.macts .btn:not(.ghost)', modalElement);
      if (saveButton) { saveButton.disabled = true; saveButton.textContent = 'Saving…'; }
      try {
        const fb = await window.adminReady();
        const token = await fb.auth.currentUser.getIdToken();
        const projectId = window.DEEMA_FIREBASE_CONFIG.projectId;
        const response = await fetch(`https://europe-west1-${projectId}.cloudfunctions.net/updateBuiltInInventory`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ productId: product.id, stock })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not save product stock.');
        toast(`${product.name} stock updated.`);
        modalElement.remove();
        await refresh();
      } catch (error) {
        console.error('Could not update built-in product stock.', error);
        toast(error.message || 'Could not save product stock.');
        if (saveButton) { saveButton.disabled = false; saveButton.textContent = 'Save stock'; }
        return false;
      }
    } }]);
  };
  $('#rows').onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    const p = items[+b.dataset.i];
    if (b.classList.contains('sw')) {
      const previousVisibility = p.visible;
      p.visible = !previousVisibility;
      window.adminSaveProduct(p).then(() => {
        draw();
        toast(p.name + (p.visible ? ' is visible in the shop' : ' is hidden from the shop'));
      }).catch((error) => {
        p.visible = previousVisibility;
        console.error('Could not update product visibility.', error);
        toast(error.message || 'Could not update product visibility.');
        draw();
      });
    }
    else if (b.dataset.a === 'edit') form(p);
    else confirmDel(p.name, () => window.adminDeleteProduct(p).then(refresh));
  };
  refresh();
};

PAGES.customers = () => {
  const customers = new Map();
  const orderTotals = new Map();
  let query = '';
  let loadMessage = 'Loading customers…';
  view.innerHTML = `<div class="toolbar"><input class="field search" id="q" placeholder="Search customers"></div>
  <section class="panel"><div class="tbl"><table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Total Spent</th><th>Joined</th><th>Actions</th></tr></thead><tbody id="rows"></tbody></table></div></section>
  <section class="panel"><div class="panel-head"><h3>Support and follow-up tickets</h3></div><div class="tbl"><table><thead><tr><th>Subject</th><th>Customer</th><th>Order</th><th>Priority</th><th>Status</th><th>Created</th></tr></thead><tbody id="ticket-rows"><tr><td colspan="6" class="empty">Loading support tickets…</td></tr></tbody></table></div></section>
  <section class="panel"><div class="panel-head"><h3>Store activity</h3></div><div class="tbl"><table><thead><tr><th>Event</th><th>Customer UID</th><th>Order</th><th>Date</th></tr></thead><tbody id="activity-rows"><tr><td colspan="4" class="empty">Loading store activity…</td></tr></tbody></table></div></section>`;
  const draw = () => {
    const list = [...customers.values()].filter((customer) =>
      `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase().includes(query.toLowerCase())
    );
    $('#rows').innerHTML = list.length ? list.map((customer) => {
      const orders = orderTotals.get(customer.uid) || { count: 0, spentCents: 0 };
      return `<tr><td>${esc(customer.name)}</td><td>${esc(customer.email)}</td><td>${esc(customer.phone || '—')}</td><td>${orders.count}</td><td>R${(orders.spentCents / 100).toFixed(2)}</td><td>${esc(customer.joined)}</td><td><button class="act" data-uid="${esc(customer.uid)}" aria-label="View orders for ${esc(customer.name)}">${icon('orders')}</button><button class="act" data-reset-email="${esc(customer.email)}" aria-label="Send password reset email to ${esc(customer.name)}">↻</button></td></tr>`;
    }).join('') : `<tr><td colspan="7" class="empty">${esc(customers.size ? 'No matching customers.' : loadMessage)}</td></tr>`;
  };
  $('#q').oninput = (event) => { query = event.target.value; draw(); };
  $('#rows').onclick = e => {
    const button = e.target.closest('.act');
    if (!button) return;
    if (button.dataset.resetEmail) {
      const email = button.dataset.resetEmail;
      modal('Send password reset email?', `<p>Firebase will send a password-reset link to <strong>${esc(email)}</strong>. Deema staff cannot view a customer’s current password.</p>`, [{
        label: 'Send reset link',
        fn: async () => {
          try {
            await window.unifiedPasswordReset(email);
            toast('If an account exists for this address, Firebase has sent a password-reset email.');
          } catch (error) {
            console.error('Could not send a customer password reset email.', error);
            toast(error.friendly || error.message || 'Could not send the password-reset email.');
            return false;
          }
        }
      }]);
      return;
    }
    if (button.dataset.uid) location.href = 'orders.html?q=' + encodeURIComponent(button.dataset.uid);
  };
  draw();
  window.adminReady().then(({ db }) => {
    db.collection('profiles').onSnapshot((snapshot) => {
      customers.clear();
      snapshot.forEach((doc) => {
        const data = doc.data();
        const joined = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate().toLocaleDateString('en-ZA') : '—';
        customers.set(doc.id, {
          uid: doc.id,
          name: `${data.firstName || ''} ${data.lastName || ''}`.trim() || data.email || doc.id,
          email: data.email || '',
          phone: data.phoneNumber || '',
          joined
        });
      });
      loadMessage = 'No customers yet.';
      draw();
    }, (error) => {
      console.error('Could not load customers.', error);
      loadMessage = 'Customers could not be loaded. Refresh the page or check your admin access.';
      draw();
    });
    db.collection('orders').onSnapshot((snapshot) => {
      orderTotals.clear();
      snapshot.forEach((doc) => {
        const data = doc.data();
        if (!data.uid) return;
        const totals = orderTotals.get(data.uid) || { count: 0, spentCents: 0 };
        totals.count += 1;
        if (data.status === 'paid' && Number.isSafeInteger(data.amountCents)) {
          totals.spentCents += data.amountCents;
        }
        orderTotals.set(data.uid, totals);
      });
      draw();
    }, (error) => console.error('Could not load customer order totals.', error));
    db.collection('tickets').orderBy('createdAt', 'desc').limit(100).onSnapshot((snapshot) => {
      $('#ticket-rows').innerHTML = snapshot.empty
        ? '<tr><td colspan="6" class="empty">No support tickets.</td></tr>'
        : snapshot.docs.map((doc) => {
          const ticket = doc.data();
          const created = ticket.createdAt && ticket.createdAt.toDate
            ? ticket.createdAt.toDate().toLocaleString('en-ZA')
            : '—';
          return `<tr><td>${esc(ticket.subject || ticket.description || 'Support follow-up')}</td><td>${esc(ticket.customer || ticket.customerEmail || ticket.uid || 'Customer')}</td><td>${esc(ticket.orderId || '—')}</td><td>${esc(ticket.priority || 'normal')}</td><td>${esc(ticket.status || 'open')}</td><td>${esc(created)}</td></tr>`;
        }).join('');
    }, (error) => {
      console.error('Could not load admin support tickets.', error);
      $('#ticket-rows').innerHTML = '<tr><td colspan="6" class="empty">Support tickets could not be loaded. Check admin access.</td></tr>';
    });
    db.collection('notifications').orderBy('createdAt', 'desc').limit(100).onSnapshot((snapshot) => {
      $('#activity-rows').innerHTML = snapshot.empty
        ? '<tr><td colspan="4" class="empty">No store activity recorded.</td></tr>'
        : snapshot.docs.map((doc) => {
          const activity = doc.data();
          const created = activity.createdAt && activity.createdAt.toDate
            ? activity.createdAt.toDate().toLocaleString('en-ZA')
            : '—';
          return `<tr><td>${esc(activity.title || activity.type || 'Store update')}${activity.message ? `<br><small>${esc(activity.message)}</small>` : ''}</td><td>${esc(activity.uid || '—')}</td><td>${esc(activity.orderId || '—')}</td><td>${esc(created)}</td></tr>`;
        }).join('');
    }, (error) => {
      console.error('Could not load admin store activity.', error);
      $('#activity-rows').innerHTML = '<tr><td colspan="4" class="empty">Store activity could not be loaded. Check admin access.</td></tr>';
    });
  }).catch((error) => {
    console.error('Could not initialize the customers page.', error);
    loadMessage = 'Customers could not be loaded. Refresh the page or check your admin access.';
    draw();
  });
};

PAGES.marketing = () => {
  const promotions = new Map();
  let products = [];
  let editingCode = "";
  let search = "";
  view.innerHTML = `
    <section class="panel pbody">
      <h3>Promotion codes</h3>
      <p>Create a scheduled percentage discount for selected products or the full catalog. Promotion codes can stack with the first-order offer, but discounts never exceed the eligible item subtotal.</p>
      <form id="promotion-form" class="form-grid">
        <label>Code<input class="field" id="promotion-code" maxlength="40" pattern="[A-Za-z0-9_-]{2,40}" required></label>
        <label>Discount (%)<input class="field" id="promotion-percent" type="number" min="1" max="100" step="1" required></label>
        <label>Starts<input class="field" id="promotion-starts" type="datetime-local" required></label>
        <label>Ends<input class="field" id="promotion-ends" type="datetime-local" required></label>
        <label class="inline-check"><input id="promotion-active" type="checkbox" checked> Active</label>
        <label class="inline-check"><input id="promotion-all" type="checkbox"> Applies to all products</label>
        <label id="promotion-products-label">Products<select class="field" id="promotion-products" multiple size="5"></select></label>
        <div><button class="btn" type="submit" id="promotion-submit">Create promotion</button> <button class="btn ghost" type="button" id="promotion-cancel" hidden>Cancel edit</button></div>
        <p id="promotion-status" role="status" aria-live="polite"></p>
      </form>
    </section>
    <div class="toolbar"><input class="field search" id="promotion-search" placeholder="Search promotions"></div>
    <section class="panel"><div class="tbl"><table><thead><tr><th>Code</th><th>Discount</th><th>Scope</th><th>Schedule</th><th>Status</th><th>Actions</th></tr></thead><tbody id="promotion-rows"><tr><td colspan="6" class="empty">Loading promotions…</td></tr></tbody></table></div></section>`;

  const form = $('#promotion-form');
  const codeInput = $('#promotion-code');
  const productsSelect = $('#promotion-products');
  const productsLabel = $('#promotion-products-label');
  const status = $('#promotion-status');
  const dateForInput = (timestamp) => {
    const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '';
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
  };
  const isCurrent = (promotion) => {
    const now = Date.now();
    return promotion.active === true && promotion.startsAt?.toMillis?.() <= now && promotion.endsAt?.toMillis?.() > now;
  };
  const draw = () => {
    const matches = [...promotions.entries()].filter(([code, promotion]) =>
      `${code} ${promotion.percentOff} ${promotion.allProducts ? 'all products' : (promotion.productIds || []).join(' ')}`
        .toLowerCase().includes(search.toLowerCase())
    );
    $('#promotion-rows').innerHTML = matches.length
      ? matches.map(([code, promotion]) => {
        const scope = promotion.allProducts ? 'All products' : `${(promotion.productIds || []).length} selected`;
        const schedule = `${dateForInput(promotion.startsAt).replace('T', ' ')} – ${dateForInput(promotion.endsAt).replace('T', ' ')}`;
        const state = isCurrent(promotion) ? 'Active' : promotion.active ? 'Scheduled / expired' : 'Inactive';
        return `<tr><td>${esc(code)}</td><td>${esc(promotion.percentOff)}%</td><td>${esc(scope)}</td><td>${esc(schedule)}</td><td>${esc(state)}</td>
          <td><button class="act" data-promotion-edit="${esc(code)}" aria-label="Edit ${esc(code)}">${icon('edit')}</button>
          <button class="act" data-promotion-delete="${esc(code)}" aria-label="Delete ${esc(code)}">${icon('trash')}</button></td></tr>`;
      }).join('')
      : '<tr><td colspan="6" class="empty">No promotions match this search.</td></tr>';
  };
  const resetForm = () => {
    editingCode = "";
    form.reset();
    codeInput.disabled = false;
    $('#promotion-active').checked = true;
    $('#promotion-submit').textContent = 'Create promotion';
    $('#promotion-cancel').hidden = true;
    productsLabel.hidden = false;
    status.textContent = "";
  };
  $('#promotion-all').onchange = () => { productsLabel.hidden = $('#promotion-all').checked; };
  $('#promotion-cancel').onclick = resetForm;
  $('#promotion-search').oninput = (event) => { search = event.target.value.trim(); draw(); };
  form.onsubmit = async (event) => {
    event.preventDefault();
    const code = editingCode || codeInput.value.trim().toUpperCase();
    const percentOff = Number($('#promotion-percent').value);
    const startsAt = new Date($('#promotion-starts').value);
    const endsAt = new Date($('#promotion-ends').value);
    const allProducts = $('#promotion-all').checked;
    const productIds = [...productsSelect.selectedOptions].map((option) => option.value);
    if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code) || !Number.isInteger(percentOff) ||
        percentOff < 1 || percentOff > 100 || Number.isNaN(startsAt.getTime()) ||
        Number.isNaN(endsAt.getTime()) || startsAt >= endsAt || (!allProducts && !productIds.length)) {
      status.textContent = 'Enter a valid code, percentage, date range, and at least one product (or choose all products).';
      return;
    }
    const submit = $('#promotion-submit');
    submit.disabled = true;
    status.textContent = 'Saving promotion…';
    try {
      const fb = await window.adminReady();
      const existing = promotions.get(code);
      await fb.db.collection('promotions').doc(code).set({
        code,
        percentOff,
        allProducts,
        productIds: allProducts ? [] : productIds,
        active: $('#promotion-active').checked,
        startsAt: firebase.firestore.Timestamp.fromDate(startsAt),
        endsAt: firebase.firestore.Timestamp.fromDate(endsAt),
        createdAt: existing?.createdAt || fb.serverTimestamp(),
        updatedAt: fb.serverTimestamp()
      });
      toast(`Promotion ${code} saved.`);
      resetForm();
    } catch (error) {
      console.error('Could not save the promotion.', error);
      status.textContent = error.message || 'The promotion could not be saved.';
    } finally {
      submit.disabled = false;
    }
  };
  $('#promotion-rows').onclick = async (event) => {
    const edit = event.target.closest('[data-promotion-edit]');
    const remove = event.target.closest('[data-promotion-delete]');
    if (edit) {
      const code = edit.dataset.promotionEdit;
      const promotion = promotions.get(code);
      if (!promotion) return;
      resetForm();
      editingCode = code;
      codeInput.value = code;
      codeInput.disabled = true;
      $('#promotion-percent').value = promotion.percentOff;
      $('#promotion-starts').value = dateForInput(promotion.startsAt);
      $('#promotion-ends').value = dateForInput(promotion.endsAt);
      $('#promotion-active').checked = promotion.active === true;
      $('#promotion-all').checked = promotion.allProducts === true;
      productsLabel.hidden = $('#promotion-all').checked;
      [...productsSelect.options].forEach((option) => {
        option.selected = (promotion.productIds || []).includes(option.value);
      });
      $('#promotion-submit').textContent = 'Save promotion';
      $('#promotion-cancel').hidden = false;
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (remove) {
      const code = remove.dataset.promotionDelete;
      await confirmDel(`promotion ${code}`, async () => {
        const fb = await window.adminReady();
        await fb.db.collection('promotions').doc(code).delete();
      });
    }
  };

  window.adminReady().then(async ({ db }) => {
    const [productSnapshot] = await Promise.all([
      db.collection('products').orderBy('name').get()
    ]);
    products = productSnapshot.docs.map((product) => ({ id: product.id, name: product.get('name') || product.id }));
    productsSelect.innerHTML = products.map((product) =>
      `<option value="${esc(product.id)}">${esc(product.name)}</option>`
    ).join('');
    db.collection('promotions').orderBy('updatedAt', 'desc').onSnapshot((snapshot) => {
      promotions.clear();
      snapshot.forEach((document) => promotions.set(document.id, document.data()));
      draw();
    }, (error) => {
      console.error('Could not load promotions.', error);
      $('#promotion-rows').innerHTML = '<tr><td colspan="6" class="empty">Promotions could not be loaded. Check admin access.</td></tr>';
    });
  }).catch((error) => {
    console.error('Could not initialize promotion management.', error);
    $('#promotion-rows').innerHTML = '<tr><td colspan="6" class="empty">Promotion tools could not be initialized.</td></tr>';
  });
};

PAGES.invoices = () => {
  const invoices = new Map();
  let search = "";
  view.innerHTML = `
    <div class="toolbar">
      <input class="field search" id="invoice-search" placeholder="Search invoice, order, customer">
      <select class="field" id="invoice-payment-status"><option value="all">All payment statuses</option><option value="paid">Paid</option><option value="refunded">Refunded</option><option value="failed">Failed</option></select>
      <select class="field" id="invoice-generation-status"><option value="all">All PDF statuses</option><option value="ready">Ready</option><option value="failed">Generation failed</option><option value="generating">Generating</option></select>
      <input class="field" id="invoice-from" type="date" aria-label="Invoice date from">
      <input class="field" id="invoice-to" type="date" aria-label="Invoice date to">
      <button class="btn" id="invoice-backfill" type="button">Generate missing invoices</button>
      <span id="invoice-backfill-status" role="status" aria-live="polite"></span>
    </div>
    <section class="panel"><div class="tbl"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Order</th><th>Date</th><th>Total</th><th>Payment</th><th>PDF</th><th>Actions</th></tr></thead><tbody id="invoice-rows"><tr><td colspan="8" class="empty">Loading invoices…</td></tr></tbody></table></div></section>`;
  const rowBody = $('#invoice-rows');
  const draw = () => {
    const generationFilter = $('#invoice-generation-status').value;
    const paymentFilter = $('#invoice-payment-status').value;
    const from = $('#invoice-from').value ? new Date(`${$('#invoice-from').value}T00:00:00`) : null;
    const to = $('#invoice-to').value ? new Date(`${$('#invoice-to').value}T23:59:59.999`) : null;
    const rows = [...invoices.entries()].filter(([id, invoice]) => {
      const haystack = `${id} ${invoice.invoiceNumber} ${invoice.orderId} ${invoice.customerName} ${invoice.customerEmail}`.toLowerCase();
      const date = invoice.invoiceDate?.toDate?.() || null;
      return haystack.includes(search.toLowerCase()) &&
        (generationFilter === 'all' || invoice.generationStatus === generationFilter) &&
        (paymentFilter === 'all' || invoice.paymentStatus === paymentFilter) &&
        (!from || date >= from) && (!to || date <= to);
    });
    rowBody.innerHTML = rows.length ? rows.map(([id, invoice]) => {
      const date = invoice.invoiceDate?.toDate?.().toLocaleDateString('en-ZA') || '—';
      const total = Number(invoice.totalCents || 0) / 100;
      const error = invoice.generationError ? `<small>${esc(invoice.generationError)}</small>` : '';
      return `<tr><td>${esc(invoice.invoiceNumber || id)}</td><td>${esc(invoice.customerName)}<br><small>${esc(invoice.customerEmail)}</small></td>
        <td><a href="orders.html?q=${encodeURIComponent(invoice.orderId || '')}">${esc(invoice.orderId)}</a><br><small>Ref: ${esc(invoice.paymentReference || '—')}</small></td><td>${esc(date)}</td><td>${esc(fmtR(total))}</td><td>${esc(invoice.paymentStatus || '—')}</td>
        <td>${esc(invoice.generationStatus || 'unknown')}${error}</td><td>
        ${invoice.generationStatus === 'ready' ? `<button class="act" data-invoice-download="${esc(id)}" aria-label="Download invoice ${esc(invoice.invoiceNumber)}">${icon('down')}</button>` : ''}
        ${invoice.generationStatus === 'failed' ? `<button class="act" data-invoice-retry="${esc(id)}" aria-label="Retry invoice ${esc(invoice.invoiceNumber)}">${icon('edit')}</button>` : ''}
        </td></tr>`;
    }).join('') : '<tr><td colspan="8" class="empty">No invoices match these filters.</td></tr>';
  };
  $('#invoice-search').oninput = (event) => { search = event.target.value.trim(); draw(); };
  $('#invoice-generation-status').onchange = draw;
  $('#invoice-payment-status').onchange = draw;
  $('#invoice-from').onchange = draw;
  $('#invoice-to').onchange = draw;
  $('#invoice-backfill').onclick = async (event) => {
    const button = event.currentTarget;
    const status = $('#invoice-backfill-status');
    let cursor = "";
    let scanned = 0;
    let created = 0;
    const failures = [];
    button.disabled = true;
    try {
      const fb = await window.adminReady();
      while (true) {
        status.textContent = `Checking paid orders… ${scanned} scanned`;
        const response = await fetch(`https://europe-west1-${window.DEEMA_FIREBASE_CONFIG.projectId}.cloudfunctions.net/backfillPaidOrderInvoices`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await fb.auth.currentUser.getIdToken()}`
          },
          body: JSON.stringify({ cursor })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not generate missing invoices.');
        scanned += Number(result.scanned) || 0;
        created += Number(result.created) || 0;
        failures.push(...(Array.isArray(result.failures) ? result.failures : []));
        if (!result.hasMore) break;
        if (!result.nextCursor || result.nextCursor === cursor) {
          throw new Error('Invoice backfill stopped because its pagination cursor did not advance.');
        }
        cursor = result.nextCursor;
      }
      status.textContent = failures.length
        ? `Scanned ${scanned}; created ${created}; ${failures.length} invoice generation failure(s).`
        : `Scanned ${scanned} paid orders; created ${created} invoice record(s).`;
      if (failures.length) console.error('Some invoices could not be generated.', failures);
      else toast(`Invoice backfill complete. ${created} record(s) created.`);
    } catch (error) {
      console.error('Could not backfill paid-order invoices.', error);
      status.textContent = error.message || 'Invoice backfill failed.';
    } finally {
      button.disabled = false;
    }
  };
  rowBody.onclick = async (event) => {
    const download = event.target.closest('[data-invoice-download]');
    const retry = event.target.closest('[data-invoice-retry]');
    if (download) {
      const invoice = invoices.get(download.dataset.invoiceDownload);
      if (!invoice?.pdfPath) return;
      try {
        const fb = await window.adminReady();
        const response = await fetch(`https://europe-west1-${window.DEEMA_FIREBASE_CONFIG.projectId}.cloudfunctions.net/downloadInvoicePdf`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await fb.auth.currentUser.getIdToken()}`
          },
          body: JSON.stringify({ invoiceId: download.dataset.invoiceDownload })
        });
        if (!response.ok) {
          const result = await response.json();
          throw new Error(result.error || 'Could not download the invoice PDF.');
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const anchor = Object.assign(document.createElement('a'), {
          href: url,
          download: `${invoice.invoiceNumber}.pdf`
        });
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (error) {
        console.error('Could not download the invoice PDF.', error);
        toast(error.message || 'The invoice PDF could not be downloaded.');
      }
    } else if (retry) {
      const invoice = invoices.get(retry.dataset.invoiceRetry);
      if (!invoice) return;
      retry.disabled = true;
      try {
        const fb = await window.adminReady();
        const response = await fetch(`https://europe-west1-${window.DEEMA_FIREBASE_CONFIG.projectId}.cloudfunctions.net/retryInvoicePdf`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await fb.auth.currentUser.getIdToken()}`
          },
          body: JSON.stringify({ orderId: invoice.orderId })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Invoice generation retry failed.');
        toast(`Invoice ${invoice.invoiceNumber} generated.`);
      } catch (error) {
        console.error('Could not retry the invoice PDF.', error);
        toast(error.message || 'Invoice generation retry failed.');
        retry.disabled = false;
      }
    }
  };
  window.adminReady().then(({ db }) => {
    db.collection('invoices').orderBy('invoiceDate', 'desc').onSnapshot((snapshot) => {
      invoices.clear();
      snapshot.forEach((document) => invoices.set(document.id, document.data()));
      draw();
    }, (error) => {
      console.error('Could not load admin invoices.', error);
      rowBody.innerHTML = '<tr><td colspan="8" class="empty">Invoices could not be loaded. Check admin access.</td></tr>';
    });
  }).catch((error) => {
    console.error('Could not initialize invoice management.', error);
    rowBody.innerHTML = '<tr><td colspan="8" class="empty">Invoice tools could not be initialized.</td></tr>';
  });
};

PAGES.login = () => {
  $('#lform').onsubmit = async e => {
    e.preventDefault();
    const btn = $('#lbtn'), err = $('#lerr');
    err.hidden = true;
    btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      // One login for everyone: admins land on admin.html, customers on
      // their own dashboard.
      const res = await window.unifiedSignIn($('#lemail').value, $('#lpass').value);
      if (res.role === 'verification') {
        $('#lform').hidden = true;
        $('#rform').hidden = true;
        $('#resetForm').hidden = true;
        $('#verifyCard').hidden = false;
        $('#verifyAddress').textContent = res.email || 'your email address';
        $('#verifyStatus').textContent = res.message || '';
        btn.disabled = false;
        btn.textContent = 'Sign in';
        return;
      }
      location.href = res.redirect;
    } catch (ex) {
      err.textContent = ex.friendly || ex.message;
      err.hidden = false;
      btn.disabled = false; btn.textContent = 'Sign in';
    }
  };
};

PAGES[document.body.dataset.page]?.();
