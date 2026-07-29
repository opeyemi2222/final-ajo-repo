/* ============================================================
   AJO SAVE — PAYMENTS PAGE  (admin/js/payment.js)
   ============================================================ */

var _allPayments  = [];   // enriched list across all members
var _viewingPayment = null;

// ── Build full payments list ──────────────────────────────────
function buildPaymentList() {
    _allPayments = getAllPayments(); // data.js — newest first
}

// ── Summary cards ─────────────────────────────────────────────
function renderPaymentSummary(list) {
    var total     = list.length;
    var completed = list.filter(function (p) { return p.status === 'Completed'; }).length;
    var pending   = list.filter(function (p) { return p.status === 'Pending'; }).length;
    var upcoming  = list.filter(function (p) { return p.status === 'Upcoming'; }).length;

    var elTotal     = document.getElementById('sumTotal');
    var elCompleted = document.getElementById('sumCompleted');
    var elPending   = document.getElementById('sumPending');
    var elUpcoming  = document.getElementById('sumUpcoming');

    if (elTotal)     elTotal.textContent     = total;
    if (elCompleted) elCompleted.textContent = completed;
    if (elPending)   elPending.textContent   = pending;
    if (elUpcoming)  elUpcoming.textContent  = upcoming;
}

// ── Render table ──────────────────────────────────────────────
function renderPaymentTable(list) {
    var tbody   = document.getElementById('paymentTableBody');
    var emptyEl = document.getElementById('paymentEmpty');
    if (!tbody) return;

    renderPaymentSummary(list);

    if (!list || !list.length) {
        tbody.innerHTML = '';
        if (emptyEl) emptyEl.classList.remove('d-none');
        return;
    }
    if (emptyEl) emptyEl.classList.add('d-none');

    tbody.innerHTML = list.map(function (p, i) {
        var statusMap = {
            'Completed': { cls: 'bg-success',                label: 'Completed' },
            'Pending':   { cls: 'bg-warning text-dark',      label: 'Pending'   },
            'Upcoming':  { cls: 'bg-primary',                label: 'Upcoming'  }
        };
        var sc = statusMap[p.status] || { cls: 'bg-secondary', label: p.status };

        var method = p.paymentMethod || '—';
        var card   = p.cardType ? ' (' + p.cardType + (p.cardLast ? ' ••' + p.cardLast : '') + ')' : '';

        return '<tr>' +
            '<td>' + (i + 1) + '</td>' +
            '<td><strong>' + (p.memberName || p.email) + '</strong>' +
                '<div style="font-size:11px;color:#94a3b8;">' + (p.email || '') + '</div></td>' +
            '<td style="font-family:monospace;font-size:11px;color:#64748b;">' + (p.id || '—') + '</td>' +
            '<td style="font-size:13px;">' + (p.payment || 'Scheduled') + '</td>' +
            '<td style="font-weight:700;">' + fmtMoney(p.amount) + '</td>' +
            '<td style="font-size:12px;white-space:nowrap;">' + fmtDate(p.date) + '</td>' +
            '<td style="font-size:12px;">' + method + card + '</td>' +
            '<td><span class="badge ' + sc.cls + '">' + sc.label + '</span></td>' +
            '<td style="white-space:nowrap;">' +
                '<button class="btn btn-primary btn-sm me-1 viewPaymentBtn" data-idx="' + i + '" title="View"><i class="fa fa-eye"></i></button>' +
                (p.status === 'Pending'
                    ? '<button class="btn btn-success btn-sm me-1 approveBtn" data-email="' + p.email + '" data-id="' + p.id + '" title="Mark Completed"><i class="fa fa-check"></i></button>'
                    : '') +
                (p.status === 'Upcoming'
                    ? '<button class="btn btn-warning btn-sm me-1 markPendingBtn" data-email="' + p.email + '" data-id="' + p.id + '" title="Mark Pending"><i class="fa fa-clock"></i></button>'
                    : '') +
                '<button class="btn btn-danger btn-sm deletePaymentBtn" data-email="' + p.email + '" data-id="' + p.id + '" title="Delete"><i class="fa fa-trash"></i></button>' +
            '</td>' +
        '</tr>';
    }).join('');
}

// ── Filters ───────────────────────────────────────────────────
function applyPaymentFilters() {
    var memberVal = (document.getElementById('filterMember') || {}).value || '';
    var statusVal = (document.getElementById('filterStatus') || {}).value || '';
    var dateVal   = (document.getElementById('filterDate')   || {}).value || '';
    var search    = ((document.getElementById('searchPayment') || {}).value || '').toLowerCase().trim();

    var result = _allPayments.filter(function (p) {
        var matchMember = !memberVal || p.email === memberVal;
        var matchStatus = !statusVal || p.status === statusVal;
        var matchDate   = !dateVal   || (p.date && p.date.slice(0, 10) === dateVal);
        var matchSearch = !search    ||
            (p.memberName || '').toLowerCase().includes(search) ||
            (p.email      || '').toLowerCase().includes(search) ||
            (p.id         || '').toLowerCase().includes(search) ||
            (p.payment    || '').toLowerCase().includes(search);
        return matchMember && matchStatus && matchDate && matchSearch;
    });

    renderPaymentTable(result);
}

// ── Populate member filter dropdown ──────────────────────────
function populateMemberFilter() {
    var sel = document.getElementById('filterMember');
    if (!sel) return;
    var accounts = getAccounts();
    sel.innerHTML = '<option value="">All Members</option>' +
        accounts.map(function (a) {
            return '<option value="' + a.email + '">' + (a.name || a.email) + '</option>';
        }).join('');
}

// ── View payment detail modal ─────────────────────────────────
function openViewPayment(idx) {
    var p = _allPayments[idx];
    if (!p) return;
    _viewingPayment = p;

    var bodyEl   = document.getElementById('viewPaymentBody');
    var footerEl = document.getElementById('viewPaymentFooter');
    if (!bodyEl) return;

    var statusMap = {
        'Completed': { color: '#059669', bg: '#d1fae5', icon: 'fa-circle-check' },
        'Pending':   { color: '#d97706', bg: '#fef3c7', icon: 'fa-clock'         },
        'Upcoming':  { color: '#2563eb', bg: '#dbeafe', icon: 'fa-calendar-days' }
    };
    var sc = statusMap[p.status] || { color: '#64748b', bg: '#f1f5f9', icon: 'fa-circle' };

    bodyEl.innerHTML =
        '<div style="text-align:center;margin-bottom:20px;">' +
            '<div style="width:56px;height:56px;border-radius:50%;background:' + sc.bg + ';' +
                 'display:flex;align-items:center;justify-content:center;font-size:22px;margin:0 auto 10px;color:' + sc.color + ';">' +
                 '<i class="fa-solid ' + sc.icon + '"></i></div>' +
            '<h4 style="font-weight:800;color:#172033;">' + fmtMoney(p.amount) + '</h4>' +
            '<span class="badge" style="background:' + sc.bg + ';color:' + sc.color + ';font-size:12px;">' + p.status + '</span>' +
        '</div>' +
        '<hr style="border-color:#e2e8f0;" />' +
        pmtRow('Member',      p.memberName || p.email) +
        pmtRow('Reference',   '<span style="font-family:monospace;font-size:11px;">' + (p.id || '—') + '</span>') +
        pmtRow('Payment',     p.payment || '—') +
        pmtRow('Due Date',    fmtDate(p.date)) +
        pmtRow('Frequency',   p.frequency || '—') +
        (p.paidAt   ? pmtRow('Paid On',   fmtDateTime(p.paidAt))      : '') +
        (p.paymentMethod ? pmtRow('Method', p.paymentMethod + (p.cardType ? ' — ' + p.cardType + (p.cardLast ? ' ••' + p.cardLast : '') : '')) : '') +
        (p.paymentNote || p.note ? pmtRow('Note', p.paymentNote || p.note) : '') +
        (p.cardName ? pmtRow('Card Name', p.cardName) : '') +
        (p.cardExpiry ? pmtRow('Card Expiry', p.cardExpiry) : '');

    // Footer actions
    footerEl.innerHTML = '';
    if (p.status === 'Pending') {
        var approveBtn = document.createElement('button');
        approveBtn.className = 'btn btn-success me-2';
        approveBtn.innerHTML = '<i class="fa-solid fa-check me-1"></i>Mark as Completed';
        approveBtn.addEventListener('click', function () {
            updatePaymentStatus(p.email, p.id, 'Completed');
            bootstrap.Modal.getInstance(document.getElementById('viewPaymentModal')).hide();
        });
        footerEl.appendChild(approveBtn);
    }
    if (p.status === 'Upcoming') {
        var pendingBtn = document.createElement('button');
        pendingBtn.className = 'btn btn-warning me-2';
        pendingBtn.innerHTML = '<i class="fa-solid fa-clock me-1"></i>Mark as Pending';
        pendingBtn.addEventListener('click', function () {
            updatePaymentStatus(p.email, p.id, 'Pending');
            bootstrap.Modal.getInstance(document.getElementById('viewPaymentModal')).hide();
        });
        footerEl.appendChild(pendingBtn);
    }
    var closeBtn = document.createElement('button');
    closeBtn.className = 'btn btn-secondary';
    closeBtn.textContent = 'Close';
    closeBtn.setAttribute('data-bs-dismiss', 'modal');
    footerEl.appendChild(closeBtn);

    new bootstrap.Modal(document.getElementById('viewPaymentModal')).show();
}

function pmtRow(label, val) {
    return '<div style="display:flex;justify-content:space-between;padding:9px 0;' +
           'border-bottom:1px solid #f1f5f9;font-size:13px;">' +
           '<span style="color:#64748b;">' + label + '</span>' +
           '<span>' + val + '</span></div>';
}

// ── Update payment status ─────────────────────────────────────
function updatePaymentStatus(email, id, newStatus) {
    var payments = getMemberPayments(email);
    var updated  = false;

    payments = payments.map(function (p) {
        if (p.id === id) {
            p.status = newStatus;
            if (newStatus === 'Completed' && !p.paidAt) {
                p.paidAt = new Date().toISOString();
            }
            updated = true;
        }
        return p;
    });

    if (updated) {
        saveMemberPayments(email, payments);

        // If marking as Completed, also record contribution in member's contribData
        if (newStatus === 'Completed') {
            var payment = payments.find(function (p) { return p.id === id; });
            if (payment) {
                var data    = getMemberContribData(email);
                var balance = calcBalance(data);
                var newBal  = balance + payment.amount;
                data.history.push({
                    id:           'C-' + Date.now(),
                    type:         'contribute',
                    amount:       payment.amount,
                    note:         (payment.payment || 'Payment') + ' — approved by admin',
                    date:         new Date().toISOString(),
                    balanceAfter: newBal,
                    adminApproved: true
                });
                saveMemberContribData(email, data);
            }
        }

        buildPaymentList();
        applyPaymentFilters();
        adminToast('Payment status updated to ' + newStatus + '.', 'success');
    }
}

// ── Delete payment ────────────────────────────────────────────
function deletePayment(email, id) {
    adminConfirm('Delete this payment record? This cannot be undone.', function () {
        var payments = getMemberPayments(email).filter(function (p) { return p.id !== id; });
        saveMemberPayments(email, payments);
        buildPaymentList();
        applyPaymentFilters();
        adminToast('Payment deleted.', 'success');
    });
}

// ── Boot ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {

    buildPaymentList();
    populateMemberFilter();
    renderPaymentTable(_allPayments);

    // Filter events
    ['filterMember', 'filterStatus', 'filterDate', 'searchPayment'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) {
            el.addEventListener('input',  applyPaymentFilters);
            el.addEventListener('change', applyPaymentFilters);
        }
    });

    // Clear filters
    var clearBtn = document.getElementById('clearFiltersBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', function () {
            ['filterMember', 'filterStatus', 'filterDate', 'searchPayment'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.value = '';
            });
            renderPaymentTable(_allPayments);
        });
    }

    // Table row actions (delegation)
    document.addEventListener('click', function (e) {
        var viewBtn       = e.target.closest('.viewPaymentBtn');
        var approveBtn    = e.target.closest('.approveBtn');
        var markPendingBtn = e.target.closest('.markPendingBtn');
        var deleteBtn     = e.target.closest('.deletePaymentBtn');

        if (viewBtn)        openViewPayment(parseInt(viewBtn.dataset.idx, 10));
        if (approveBtn)     updatePaymentStatus(approveBtn.dataset.email,     approveBtn.dataset.id,     'Completed');
        if (markPendingBtn) updatePaymentStatus(markPendingBtn.dataset.email, markPendingBtn.dataset.id, 'Pending');
        if (deleteBtn)      deletePayment(deleteBtn.dataset.email, deleteBtn.dataset.id);
    });

});
