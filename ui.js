// Shared interactions for every admin page. Load after admin.js.
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const toastBox = Object.assign(document.createElement('div'), { className: 'toasts' });
document.body.append(toastBox);
function toast(msg) {
  const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
  toastBox.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2400);
}

function modal(title, body, actions = []) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3><div>${body}</div><div class="macts"></div></div>`;
  [{ label: 'Cancel', kind: 'ghost' }, ...actions].forEach(a => {
    const b = Object.assign(document.createElement('button'), { className: 'btn ' + (a.kind || ''), textContent: a.label });
    b.onclick = async () => {
      if (!a.fn) { ov.remove(); return; }
      const result = a.fn(ov);
      if (result && typeof result.then === 'function') {
        b.disabled = true;
        try {
          if (await result !== false) ov.remove();
          else b.disabled = false;
        } catch (error) {
          b.disabled = false;
          throw error;
        }
      } else if (result !== false) ov.remove();
    };
    $('.macts', ov).append(b);
  });
  ov.addEventListener('click', e => e.target === ov && ov.remove());
  document.body.append(ov);
  const first = $('input,select', ov);
  if (first) first.focus();
  return ov;
}
addEventListener('keydown', e => e.key === 'Escape' && $('.overlay')?.remove());

// Popover menu under a button
function pop(btn, html, onPick) {
  const old = $('.pop');
  const same = old && old.dataset.for === btn.id;
  old?.remove();
  if (same) return;
  const p = Object.assign(document.createElement('div'), { className: 'pop', innerHTML: html });
  p.dataset.for = btn.id;
  const r = btn.getBoundingClientRect();
  p.style.top = r.bottom + 6 + 'px';
  p.style.right = Math.max(8, innerWidth - r.right) + 'px';
  p.addEventListener('click', e => {
    const o = e.target.closest('[data-v]');
    if (o && onPick) { p.remove(); onPick(o.dataset.v, o); }
  });
  document.body.append(p);
}
document.addEventListener('click', e => {
  if (!e.target.closest('.pop,#btnSearch,#btnBell,#btnUser,#btnDate')) $('.pop')?.remove();
  const t = e.target.closest('[data-toast]');
  if (t) toast(t.dataset.toast);
  const a = e.target.closest('a[href="#"]');
  if (a) { e.preventDefault(); toast('Coming soon'); }
});

// Top bar
const NOTES = [['New order #10046', 'orders.html', '2 minutes ago'], ['Low stock: Hairline Serum', 'products.html', '1 hour ago'], ['New customer signed up', 'customers.html', 'Today']];
$('#btnSearch')?.addEventListener('click', e => {
  pop(e.currentTarget, '<input class="field" id="gq" placeholder="Search orders, then press Enter">');
  const q = $('#gq');
  if (q) { q.focus(); q.onkeydown = ev => ev.key === 'Enter' && (location.href = 'orders.html?q=' + encodeURIComponent(q.value)); }
});
$('#btnBell')?.addEventListener('click', e => {
  e.currentTarget.classList.add('read');
  pop(e.currentTarget, NOTES.map(n => `<button data-v="${n[1]}"><b>${n[0]}</b><small>${n[2]}</small></button>`).join(''), v => (location.href = v));
});
$('#btnUser')?.addEventListener('click', e => pop(e.currentTarget,
  '<button data-v="login.html">Logout</button>', v => (location.href = v)));
$('#btnDate')?.addEventListener('click', e => pop(e.currentTarget,
  ['Today', 'Last 7 days', 'Last 30 days', 'This month'].map(d => `<button data-v="${d}">${d}</button>`).join(''),
  v => { $('#dateLabel').textContent = v; toast('Showing ' + v.toLowerCase() + ' (sample data)'); }));

// Dashboard: cards open their pages, order buttons respond
if (document.body.dataset.page === 'dashboard') {
  document.querySelectorAll('#stats .card').forEach((c, i) => {
    c.onclick = () => (location.href = ['invoices', 'orders', 'products', 'customers'][i] + '.html');
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('.act');
    if (!b) return;
    const id = b.getAttribute('aria-label').split(' ').pop();
    if (b.getAttribute('aria-label').startsWith('Edit')) location.href = 'orders.html?q=' + encodeURIComponent(id);
    else modal('Delete ' + id + '?', '<p>This removes the order from the list.</p>', [{ label: 'Delete', kind: 'danger', fn: () => { b.closest('tr').remove(); toast(id + ' deleted'); } }]);
  });
}
