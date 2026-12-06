/* ============================================================
   AJO SAVE — PAYMENTS PAGE  (admin/js/payment.js)

   Layout:
   - LEFT  : Pending payments only — admin marks them Paid
   - RIGHT : Paid history panel — member list → drill-down
   ============================================================ */

var _allPayments     = [];
var _pendingPayments = [];
var _paidPayments    = [];
var _viewingPayment  = null;
var _memberMap       = {};   // email → { name, email, payments[], totalPaid }

// ── Helpers ──────────────────────────────────────────────────
function getInitials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ── Build & normalise payment lists ──────────────────────────
function buildPaymentList() {
    var raw = getAllPayments();

    // Keep only Pending and Paid — strip Upcoming and Expired
    var filtered = raw.filter(function (p) {
        var s = (p.status || '').toLowerCase();
        return s === 'pending' || s === 'paid' || s === 'completed';
        // 'expired' is intentionally excluded — expired payments never appear
        // in the admin pending queue; they were cleared when the deadline passed
    });

    // Normalise statuses
    _allPayments = filtered.map(function (p) {
        var s = (p.status || '').toLowerCase();
        var status = (s === 'paid' || s === 'completed') ? 'Paid' : 'Pending';
        return Object.assign({}, p, { status: status });
    });

    // Pending sorted by due date asc; Paid newest-first
    _allPayments.sort(function (a, b) {
        if (a.status === 'Paid' && b.status !== 'Paid') return 1;
        if (a.status !== 'Paid' && b.status === 'Paid') return -1;
        if (a.status === 'Pending') return new Date(a.date || 0) - new Date(b.date || 0);
        return new Date(b.paidAt || b.date || 0) - new Date(a.paidAt || a.date || 0);
    });

    _pendingPayments = _allPayments.filter(function (p) { return p.status === 'Pending'; });
    _paidPayments    = _allPayments.filter(function (p) { return p.status === 'Paid'; });

    // Build member map from paid payments
    _memberMap = {};
    _paidPayments.forEach(function (p) {
        var key = (p.email || '').toLowerCase();
        if (!key) return;
        if (!_memberMap[key]) {
            _memberMap[key] = { email: p.email, name: p.memberName || p.email, payments: [], totalPaid: 0 };
        }
        _memberMap[key].payments.push(p);
        _memberMap[key].totalPaid += Number(p.amount || 0);
    });
}

// ── Summary cards ─────────────────────────────────────────────
function renderSummaryCards() {
    var elT = document.getElementById('sumTotal');
    var elD = document.getElementById('sumCompleted');
    var elP = document.getElementById('sumPending');
    if (elT) elT.textContent = _allPayments.length;
    if (elD) elD.textContent = _paidPayments.length;
    if (elP) elP.textContent = _pendingPayments.length;
}

// ── Pending table ─────────────────────────────────────────────
function applyPendingFilters() {
    var memberVal = ((document.getElementById('filterMember')  || {}).value || '').trim();
    var dateVal   = ((document.getElementById('filterDate')    || {}).value || '').trim();
    var search    = ((document.getElementById('searchPayment') || {}).value || '').toLowerCase().trim();

    var result = _pendingPayments.filter(function (p) {
        var matchMember = !memberVal || (p.email || '') === memberVal;
        var matchDate   = !dateVal   || (p.date && p.date.slice(0, 10) === dateVal);
        var matchSearch = !search    ||
            (p.memberName || '').toLowerCase().includes(search) ||
            (p.email      || '').toLowerCase().includes(search) ||
            (p.id         || '').toLowerCase().includes(search) ||
            (p.payment    || '').toLowerCase().includes(search);
        return matchMember && matchDate && matchSearch;
    });

    renderPendingTable(result);
}

function renderPendingTable(list) {
    var tbody      = document.getElementById('paymentTableBody');
    var emptyEl    = document.getElementById('paymentEmpty');
    var countBadge = document.getElementById('pendingCountBadge');
    if (!tbody) return;

    if (countBadge) countBadge.textContent = list.length;

    if (!list.length) {
        tbody.innerHTML = '';
        if (emptyEl) emptyEl.classList.remove('d-none');
        return;
    }
    if (emptyEl) emptyEl.classList.add('d-none');

    tbody.innerHTML = list.map(function (p, i) {
        var method = p.paymentMethod || '—';
        var card   = p.cardType
            ? ' (' + p.cardType + (p.cardLast ? ' ••' + p.cardLast : '') + ')'
            : '';

        return '<tr>' +
            '<td style="color:var(--muted);font-size:13px;">' + (i + 1) + '</td>' +
            '<td>' +
                '<strong style="font-size:13.5px;">' + escapeHtml(p.memberName || p.email) + '</strong>' +
                '<div style="font-size:11.5px;color:var(--muted);">' + escapeHtml(p.email || '') + '</div>' +
            '</td>' +
            '<td><span class="ref-code">' + escapeHtml(p.id || '—') + '</span></td>' +
            '<td style="font-size:13px;">' + escapeHtml(p.payment || 'Scheduled') + '</td>' +
            '<td style="font-weight:700;">' + fmtMoney(p.amount) + '</td>' +
            '<td style="font-size:12.5px;white-space:nowrap;color:var(--muted);">' + fmtDate(p.date) + '</td>' +
            '<td style="font-size:12.5px;color:var(--muted);">' + escapeHtml(method + card) + '</td>' +
            '<td>' +
                '<div class="action-btns">' +
                    '<button class="btn btn-primary btn-sm viewPaymentBtn" data-id="' + escapeHtml(p.id) + '" title="View Receipt"><i class="fa fa-eye"></i></button>' +
                    '<button class="btn btn-success btn-sm approveBtn" data-email="' + escapeHtml(p.email || '') + '" data-id="' + escapeHtml(p.id) + '" title="Mark as Paid"><i class="fa fa-check"></i></button>' +
                '</div>' +
            '</td>' +
        '</tr>';
    }).join('');
}

// ── History panel — member list ───────────────────────────────
function renderHistoryPanel() {
    var listEl  = document.getElementById('panelMemberList');
    var emptyEl = document.getElementById('panelMemberEmpty');
    if (!listEl) return;

    var members = Object.values(_memberMap);

    // Sort by most recent paid date descending
    members.sort(function (a, b) {
        var aLast = a.payments.reduce(function (d, p) {
            var dt = p.paidAt || p.date || '';
            return dt > d ? dt : d;
        }, '');
        var bLast = b.payments.reduce(function (d, p) {
            var dt = p.paidAt || p.date || '';
            return dt > d ? dt : d;
        }, '');
        return bLast > aLast ? 1 : -1;
    });

    if (!members.length) {
        listEl.innerHTML =
            '<div class="panel-empty" id="panelMemberEmpty">' +
                '<i class="fa-solid fa-users"></i>' +
                'No payment history yet.' +
            '</div>';
        return;
    }

    listEl.innerHTML = members.map(function (m) {
        var initials = getInitials(m.name);
        var count    = m.payments.length;
        var total    = fmtMoney(m.totalPaid);
        return '<div class="panel-member-item" data-email="' + escapeHtml(m.email) + '">' +
            '<div class="panel-member-avatar">' + escapeHtml(initials) + '</div>' +
            '<div class="panel-member-info">' +
                '<div class="panel-member-name">' + escapeHtml(m.name) + '</div>' +
                '<div class="panel-member-email">' + escapeHtml(m.email) + '</div>' +
            '</div>' +
            '<div style="text-align:right;flex-shrink:0;">' +
                '<span class="panel-member-badge">' + count + ' paid</span>' +
                '<div style="font-size:11px;color:var(--muted);margin-top:2px;">' + total + '</div>' +
            '</div>' +
        '</div>';
    }).join('');

    // Wire clicks → drill-down
    listEl.querySelectorAll('.panel-member-item').forEach(function (item) {
        item.addEventListener('click', function () {
            listEl.querySelectorAll('.panel-member-item').forEach(function (el) {
                el.classList.remove('active');
            });
            item.classList.add('active');
            openDrillDown(item.dataset.email);
        });
    });
}

// ── History panel — drill-down ────────────────────────────────
function openDrillDown(email) {
    var drillEl    = document.getElementById('panelDrill');
    var memberList = document.getElementById('panelMemberList');
    var nameEl     = document.getElementById('panelDrillName');
    var listEl     = document.getElementById('panelDrillList');
    if (!drillEl || !listEl) return;

    var member = _memberMap[(email || '').toLowerCase()];
    if (!member) return;

    // Show drill, hide member list
    memberList.classList.add('d-none');
    drillEl.classList.remove('d-none');

    if (nameEl) nameEl.textContent = member.name;

    // Sort newest paid first
    var sorted = member.payments.slice().sort(function (a, b) {
        return new Date(b.paidAt || b.date || 0) - new Date(a.paidAt || a.date || 0);
    });

    if (!sorted.length) {
        listEl.innerHTML = '<div class="panel-empty"><i class="fa-solid fa-receipt"></i>No paid payments.</div>';
        return;
    }

    // Compute running totals for this member
    var cumulative = 0;
    var rows = sorted.map(function (p) {
        cumulative += Number(p.amount || 0);
        var paidDate = p.paidAt
            ? new Date(p.paidAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : fmtDate(p.date);
        var dueDate  = fmtDate(p.date);
        var method   = p.paymentMethod ? p.paymentMethod : '—';

        return '<div class="panel-drill-item">' +
            '<div class="panel-drill-row">' +
                '<span class="panel-drill-desc">' + escapeHtml(p.payment || 'Payment') + '</span>' +
                '<span class="panel-drill-amount">' + fmtMoney(p.amount) + '</span>' +
            '</div>' +
            '<div class="panel-drill-meta" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">' +
                '<span><i class="fa-solid fa-calendar-check me-1" style="color:#16a34a;"></i>Paid: ' + paidDate + '</span>' +
                '<span style="color:var(--border,#d1d5db);">|</span>' +
                '<span>Due: ' + dueDate + '</span>' +
                '<span style="color:var(--border,#d1d5db);">|</span>' +
                '<span>' + escapeHtml(method) + '</span>' +
            '</div>' +
            '<div style="font-size:10.5px;color:var(--muted);margin-top:3px;font-family:monospace;">' +
                escapeHtml(p.id || '') +
            '</div>' +
        '</div>';
    });

    // Prepend a total summary row
    var summaryHtml =
        '<div style="padding:12px 16px;background:var(--primary-light,#eaf2ff);border-bottom:1.5px solid var(--border,#e1e6ef);">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;">' +
                '<span style="font-size:12.5px;font-weight:700;color:var(--primary,#1e3a8a);">' +
                    '<i class="fa-solid fa-circle-check me-2" style="color:#16a34a;"></i>' +
                    sorted.length + ' payment' + (sorted.length !== 1 ? 's' : '') + ' paid' +
                '</span>' +
                '<strong style="color:#16a34a;font-size:14px;">' + fmtMoney(cumulative) + ' total</strong>' +
            '</div>' +
        '</div>';

    listEl.innerHTML = summaryHtml + rows.join('');
}

// ── Close drill, show member list ─────────────────────────────
function closeDrillDown() {
    var drillEl    = document.getElementById('panelDrill');
    var memberList = document.getElementById('panelMemberList');
    if (drillEl)    drillEl.classList.add('d-none');
    if (memberList) {
        memberList.classList.remove('d-none');
        memberList.querySelectorAll('.panel-member-item').forEach(function (el) {
            el.classList.remove('active');
        });
    }
}

// ── Populate member filter dropdown ──────────────────────────
function populateMemberFilter() {
    var sel = document.getElementById('filterMember');
    if (!sel) return;
    // Only show members who have pending payments in the dropdown
    var emails = new Set(_pendingPayments.map(function (p) { return (p.email || '').toLowerCase(); }).filter(Boolean));
    var options = getAccounts()
        .filter(function (a) { return emails.has((a.email || '').toLowerCase()); })
        .map(function (a) {
            return '<option value="' + escapeHtml(a.email) + '">' + escapeHtml(a.name || a.email) + '</option>';
        }).join('');
    sel.innerHTML = '<option value="">All Members</option>' + options;
}

// =========================================
// ADMIN DEADLINE EXPIRATION RUNNER
// =========================================
// Runs on page load and periodically.
// Scans ALL members' scheduledPayments,
// marks any unpaid payment whose deadline
// has passed as 'Expired', writes it back
// to localStorage per-member, and fires
// the /expire-payments server route.
// NEVER modifies paid/completed entries.
// NEVER touches contribData — only payments.
// =========================================

function runAdminDeadlineExpiration() {
    var accounts = getAccounts();
    var today    = new Date();
    today.setHours(0, 0, 0, 0);
    var expiredAt = new Date().toISOString();

    var allExpiredIds = [];
    var changed       = false;

    accounts.forEach(function (acc) {
        var payments = getMemberPayments(acc.email);
        if (!payments.length) return;

        var memberChanged = false;
        var updated = payments.map(function (p) {
            var s = (p.status || '').toLowerCase();
            // Skip paid, completed, already expired
            if (s === 'paid' || s === 'completed' || s === 'expired') return p;
            if (!p.deadline) return p;

            var deadlineDate = new Date(p.deadline + 'T23:59:59');
            if (deadlineDate < today) {
                allExpiredIds.push(p.id);
                memberChanged = true;
                changed       = true;
                return Object.assign({}, p, { status: 'Expired', expiredAt: expiredAt });
            }
            return p;
        });

        if (memberChanged) {
            saveMemberPayments(acc.email, updated);
            // Signal the user's dashboard to refresh if open in another tab
            try {
                localStorage.setItem('adminPaymentUpdated', JSON.stringify({
                    email: acc.email, status: 'Expired', ts: Date.now()
                }));
            } catch (e) {}
        }
    });

    if (!changed) return;

    // Update the in-memory API cache so the UI reflects changes immediately
    (__adminApiCache.payments || []).forEach(function (p) {
        if (allExpiredIds.indexOf(p.id) !== -1) {
            var s = (p.status || '').toLowerCase();
            if (s !== 'paid' && s !== 'completed') {
                p.status    = 'Expired';
                p.expiredAt = expiredAt;
            }
        }
    });

    // Persist to server in the background
    fetch(getApiBase() + '/expire-payments', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ ids: allExpiredIds, expiredAt: expiredAt })
    }).catch(function () { /* server offline — localStorage is source of truth */ });

    // Rebuild lists to remove newly expired from pending queue
    fullRefresh();
    adminToast(allExpiredIds.length + ' payment' +
        (allExpiredIds.length !== 1 ? 's' : '') +
        ' expired and removed from the pending queue.', 'info');
}

// ── Full refresh ──────────────────────────────────────────────
function fullRefresh() {
    buildPaymentList();
    renderSummaryCards();
    populateMemberFilter();
    applyPendingFilters();
    renderHistoryPanel();
}

// ── View payment receipt modal ────────────────────────────────
function openViewPayment(paymentId) {
    var p = _allPayments.find(function (x) { return String(x.id) === String(paymentId); });
    if (!p) { adminToast('Payment not found.', 'error'); return; }
    _viewingPayment = p;

    var bodyEl   = document.getElementById('viewPaymentBody');
    var footerEl = document.getElementById('viewPaymentFooter');
    if (!bodyEl) return;

    var isPaid   = p.status === 'Paid';
    var sc = isPaid
        ? { color: '#059669', bg: '#d1fae5', icon: 'fa-circle-check' }
        : { color: '#d97706', bg: '#fef3c7', icon: 'fa-clock' };

    bodyEl.innerHTML =
        '<div style="text-align:center;margin-bottom:20px;">' +
            '<div style="width:56px;height:56px;border-radius:50%;background:' + sc.bg + ';' +
                 'display:flex;align-items:center;justify-content:center;font-size:22px;' +
                 'margin:0 auto 10px;color:' + sc.color + ';">' +
                 '<i class="fa-solid ' + sc.icon + '"></i></div>' +
            '<h4 style="font-weight:800;color:var(--text);">' + fmtMoney(p.amount) + '</h4>' +
            '<span class="badge" style="background:' + sc.bg + ';color:' + sc.color + ';font-size:12px;">' + p.status + '</span>' +
        '</div>' +
        '<hr style="border-color:var(--border);" />' +
        pmtRow('Member',    escapeHtml(p.memberName || p.email)) +
        pmtRow('Email',     escapeHtml(p.email || '—')) +
        pmtRow('Reference', '<span style="font-family:monospace;font-size:11px;">' + escapeHtml(p.id || '—') + '</span>') +
        pmtRow('Description', escapeHtml(p.payment || '—')) +
        pmtRow('Due Date',  fmtDate(p.date)) +
        pmtRow('Frequency', escapeHtml(p.frequency || '—')) +
        (p.paidAt        ? pmtRow('Paid On', fmtDateTime(p.paidAt)) : '') +
        (p.paymentMethod ? pmtRow('Method',  escapeHtml(p.paymentMethod +
            (p.cardType ? ' — ' + p.cardType + (p.cardLast ? ' ••' + p.cardLast : '') : ''))) : '') +
        ((p.paymentNote || p.note) ? pmtRow('Note', escapeHtml(p.paymentNote || p.note)) : '');

    // Footer
    footerEl.innerHTML = '';
    if (!isPaid) {
        var appBtn = document.createElement('button');
        appBtn.className = 'btn btn-success me-2';
        appBtn.innerHTML = '<i class="fa-solid fa-check me-1"></i>Mark as Paid';
        appBtn.addEventListener('click', function () {
            bootstrap.Modal.getInstance(document.getElementById('viewPaymentModal')).hide();
            updatePaymentStatus(p.email, p.id, 'Paid');
        });
        footerEl.appendChild(appBtn);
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
           'border-bottom:1px solid var(--border-light);font-size:13px;">' +
           '<span style="color:var(--muted);">' + label + '</span>' +
           '<span style="font-weight:600;text-align:right;max-width:60%;">' + val + '</span></div>';
}

// ── Add contribution entry when payment is marked Paid ────────
function addContributionEntryForPayment(email, payment, newStatus) {
    if (!email || !payment) return null;
    var ns = String(newStatus || '').toLowerCase();
    if (ns !== 'paid' && ns !== 'completed') return null;

    var existingId = 'C-PAY-' + payment.id;
    var emailLower = (email || '').toLowerCase();

    var contribData = { goal: 0, history: [], walletBalance: 0, cycleStartBalance: 0 };
    try {
        var stored = JSON.parse(localStorage.getItem(userKey('contribData', email)));
        if (stored && Array.isArray(stored.history)) contribData = stored;
    } catch (e) {}

    if (!contribData.history.length) {
        var apiContribs = (__adminApiCache.contributions || []).filter(function (c) {
            return (c.email || '').toLowerCase() === emailLower;
        });
        if (apiContribs.length) contribData.history = apiContribs.slice();
    }

    var history = Array.isArray(contribData.history) ? contribData.history : [];

    var already = history.some(function (e) {
        return (e.id && e.id === existingId) ||
               (e.paymentRef && String(e.paymentRef) === String(payment.id));
    });
    if (already) return null;

    var currentBal = history.reduce(function (b, e) {
        return String(e.type || '').toLowerCase() === 'withdraw'
            ? b - Number(e.amount || 0)
            : b + Number(e.amount || 0);
    }, 0);

    var amount       = Number(payment.amount || 0);
    var finalBalance = currentBal + amount;

    var entry = {
        id:           existingId,
        type:         'contribute',
        amount:       amount,
        note:         payment.payment || payment.note || 'Payment confirmed by admin',
        date:         payment.paidAt || new Date().toISOString(),
        balanceAfter: finalBalance,
        paymentRef:   String(payment.id),
        email:        email,
        memberName:   payment.memberName || email
    };

    history.push(entry);
    contribData.history       = history;

    // Apply interest milestones before saving
    applyMemberInterestMilestones(contribData);

    contribData.walletBalance = contribData.history.reduce(function (b, e) {
        return e.type === 'withdraw' ? b - Number(e.amount || 0) : b + Number(e.amount || 0);
    }, 0);
    saveMemberContribData(email, contribData);
    return entry;
}

// ── Update payment status ─────────────────────────────────────
async function updatePaymentStatus(email, id, newStatus) {

    // 1. Find payment
    var matched = null;
    var source  = null;

    var cIdx = (__adminApiCache.payments || []).findIndex(function (p) {
        return String(p.id) === String(id);
    });
    if (cIdx !== -1) {
        matched = Object.assign({}, __adminApiCache.payments[cIdx]);
        source  = 'api';
    }

    if (!matched && email) {
        var lp = [];
        try { lp = JSON.parse(localStorage.getItem(userKey('scheduledPayments', email))) || []; } catch (e) {}
        var li = lp.findIndex(function (p) { return String(p.id) === String(id); });
        if (li !== -1) { matched = Object.assign({}, lp[li]); source = 'local'; }
    }

    if (!matched) {
        var accounts = getAccounts();
        outer:
        for (var ai = 0; ai < accounts.length; ai++) {
            var acc = accounts[ai];
            var ap  = [];
            try { ap = JSON.parse(localStorage.getItem(userKey('scheduledPayments', acc.email))) || []; } catch (e) {}
            for (var pi = 0; pi < ap.length; pi++) {
                if (String(ap[pi].id) === String(id)) {
                    matched = Object.assign({}, ap[pi]);
                    matched.email      = matched.email      || acc.email;
                    matched.memberName = matched.memberName || acc.name || acc.email;
                    email  = acc.email;
                    source = 'local';
                    break outer;
                }
            }
        }
    }

    if (!matched) { adminToast('Payment not found.', 'error'); return; }

    var prevStatus = matched.status;
    if (prevStatus === newStatus) return;

    // 2. Apply change
    matched.status = newStatus;
    if (newStatus === 'Paid') matched.paidAt = matched.paidAt || new Date().toISOString();
    if (!matched.email) matched.email = email || '';
    if (!matched.memberName) {
        var m = getAccounts().find(function (a) {
            return (a.email || '').toLowerCase() === (matched.email || '').toLowerCase();
        });
        matched.memberName = m ? (m.name || matched.email) : matched.email;
    }

    // 3. Update API cache in memory
    if (source === 'api' && cIdx !== -1) {
        __adminApiCache.payments[cIdx] = matched;
    } else {
        var ci = (__adminApiCache.payments || []).findIndex(function (p) {
            return String(p.id) === String(id);
        });
        if (ci !== -1) {
            __adminApiCache.payments[ci] = matched;
        } else {
            if (!__adminApiCache.payments) __adminApiCache.payments = [];
            __adminApiCache.payments.push(matched);
        }
    }

    // 4. Write to user's localStorage + broadcast
    var userEmail = (matched.email || email || '').toLowerCase().trim();
    if (userEmail) {
        var stored = [];
        try { stored = JSON.parse(localStorage.getItem(userKey('scheduledPayments', userEmail))) || []; } catch (e) {}
        var changed = false;
        stored = stored.map(function (p) {
            if (String(p.id) === String(id)) {
                changed = true;
                return Object.assign({}, p, { status: newStatus, paidAt: matched.paidAt || p.paidAt || '' });
            }
            return p;
        });
        if (changed) {
            localStorage.setItem(userKey('scheduledPayments', userEmail), JSON.stringify(stored));
            try {
                localStorage.setItem('adminPaymentUpdated', JSON.stringify({
                    id: id, email: userEmail, status: newStatus, ts: Date.now()
                }));
            } catch (e) {}
        }
    }

    // 5. Add contribution entry if marking Paid
    var newContrib = null;
    if ((newStatus === 'Paid' || newStatus === 'Completed') &&
        prevStatus !== 'Paid' && prevStatus !== 'Completed') {
        newContrib = addContributionEntryForPayment(matched.email || email, matched, newStatus);
        if (newContrib) {
            if (!__adminApiCache.contributions) __adminApiCache.contributions = [];
            __adminApiCache.contributions = __adminApiCache.contributions.filter(function (c) {
                return c.id !== newContrib.id &&
                       (c.paymentRef || '') !== String(matched.id || '');
            });
            __adminApiCache.contributions.unshift(Object.assign({}, newContrib, {
                email:      matched.email      || email,
                memberName: matched.memberName || email,
                memberId:   matched.memberId   || email
            }));
            try { localStorage.setItem('adminContributionUpdated', String(Date.now())); } catch (e) {}
        }
    }

    // 6. Re-render immediately
    fullRefresh();
    adminToast('Payment marked as Paid.', 'success');

    // 7. Persist to server in the background
    (async function () {
        try {
            var patchRes = await fetch(getApiBase() + '/payments/' + encodeURIComponent(id), {
                method:  'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status:        newStatus.toLowerCase(),
                    paidAt:        matched.paidAt        || '',
                    paymentMethod: matched.paymentMethod || '',
                    email:         matched.email         || email,
                    memberName:    matched.memberName    || '',
                    memberId:      matched.memberId      || email
                })
            });

            if (!patchRes.ok) {
                await fetch(getApiBase() + '/payments', {
                    method:  'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        id:            String(matched.id),
                        memberId:      matched.memberId      || email,
                        email:         matched.email         || email,
                        memberName:    matched.memberName    || email,
                        payment:       matched.payment       || 'Scheduled payment',
                        amount:        Number(matched.amount || 0),
                        date:          matched.date          || new Date().toISOString(),
                        status:        newStatus.toLowerCase(),
                        frequency:     matched.frequency     || '',
                        note:          matched.note          || '',
                        paymentMethod: matched.paymentMethod || '',
                        paidAt:        matched.paidAt        || '',
                        cardType:      matched.cardType      || '',
                        cardLast:      matched.cardLast      || '',
                        createdAt:     matched.createdAt     || new Date().toISOString()
                    })
                });
            }

            if (newContrib) {
                await fetch(getApiBase() + '/contributions', {
                    method:  'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        id:           newContrib.id,
                        memberId:     matched.memberId   || email,
                        email:        matched.email      || email,
                        memberName:   matched.memberName || email,
                        type:         'contribute',
                        amount:       newContrib.amount,
                        note:         newContrib.note,
                        date:         newContrib.date,
                        balanceAfter: newContrib.balanceAfter,
                        paymentRef:   String(matched.id),
                        createdAt:    newContrib.date
                    })
                });
            }
        } catch (err) {
            // sync failure — saved locally
        }
    })();
}

// ── Boot ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async function () {

    await ensureAdminDataLoaded();

    // Run deadline expiration BEFORE first render so expired payments
    // never appear in the pending queue
    runAdminDeadlineExpiration();

    fullRefresh();

    // Filter / search events
    ['filterMember', 'filterDate', 'searchPayment'].forEach(function (elId) {
        var el = document.getElementById(elId);
        if (el) {
            el.addEventListener('input',  applyPendingFilters);
            el.addEventListener('change', applyPendingFilters);
        }
    });

    // Clear filters
    var clearBtn = document.getElementById('clearFiltersBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', function () {
            ['filterMember', 'filterDate', 'searchPayment'].forEach(function (elId) {
                var el = document.getElementById(elId);
                if (el) el.value = '';
            });
            applyPendingFilters();
        });
    }

    // Back button in drill-down
    var backBtn = document.getElementById('panelDrillBack');
    if (backBtn) backBtn.addEventListener('click', closeDrillDown);

    // Table row button delegation
    document.addEventListener('click', function (e) {
        var viewBtn    = e.target.closest('.viewPaymentBtn');
        var approveBtn = e.target.closest('.approveBtn');
        if (viewBtn)    openViewPayment(viewBtn.dataset.id);
        if (approveBtn) updatePaymentStatus(approveBtn.dataset.email, approveBtn.dataset.id, 'Paid');
    });

    // Re-render if admin data refreshes
    window.addEventListener('adminDataChanged', function () {
        runAdminDeadlineExpiration();
        fullRefresh();
    });

    // ── Periodic deadline checker (every 60 seconds) ──────────
    // Catches deadlines that pass while the admin keeps the page open.
    setInterval(function () {
        runAdminDeadlineExpiration();
    }, 60 * 1000);
});
