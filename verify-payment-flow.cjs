const fs = require('fs');
const vm = require('vm');

const storage = {};
const localStorage = {
  getItem(key) { return Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null; },
  setItem(key, value) { storage[key] = String(value); },
  removeItem(key) { delete storage[key]; }
};

const window = {
  location: { pathname: '/admin/payment.html', search: '', replace: function () {} },
  addEventListener() {},
  dispatchEvent() {},
  __ADMIN_API_BASE: 'http://localhost:3000'
};
const document = {
  addEventListener() {},
  getElementById() { return null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement() { return { style: {}, classList: { add() {}, remove() {} }, appendChild() {}, setAttribute() {}, innerHTML: '', textContent: '', remove() {} }; },
  body: { appendChild() {}, removeChild() {}, innerHTML: '' },
  head: { appendChild() {}, removeChild() {}, innerHTML: '' }
};
const bootstrap = { Modal: { getInstance() { return { hide() {} }; } } };
const fetch = async () => ({ ok: true, json: async () => ({}) });

const context = {
  window,
  document,
  localStorage,
  console,
  bootstrap,
  fetch,
  CustomEvent: function CustomEvent(name, opts) { return { type: name, detail: opts && opts.detail }; },
  URLSearchParams,
  setTimeout,
  clearTimeout,
  navigator: { userAgent: 'node' }
};
context.global = context;
context.globalThis = context;
vm.createContext(context);

const dataJs = fs.readFileSync('admin/js/data.js', 'utf8');
const paymentJs = fs.readFileSync('admin/js/payment.js', 'utf8');
vm.runInContext(dataJs + '\n' + paymentJs, context);

context.__adminApiCache.members = [{ email: 'member@example.com', name: 'Alice', memberId: 'M-1' }];
context.__adminApiCache.payments = [{ id: 'pay-1', email: 'member@example.com', memberName: 'Alice', amount: 250, payment: 'Weekly', date: '2026-07-30', status: 'Pending' }];
context.__adminApiCache.contributions = [];
context.getAccounts = function () { return context.__adminApiCache.members; };

(async () => {
  await context.updatePaymentStatus('member@example.com', 'pay-1', 'Completed');
  const saved = JSON.parse(localStorage.getItem('contribData_member@example.com'));
  const total = context.getTotalContributions();
  const members = context.getMemberStats();
  console.log(JSON.stringify({ savedHistoryLength: saved.history.length, totalContribution: total, activeMembers: members.active }, null, 2));
})();
