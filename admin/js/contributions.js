/* ============================================================
   AJO SAVE — CONTRIBUTIONS PAGE  (admin/js/contributions.js)
   ============================================================ */

var _allContribs = [];   // full enriched list

// ── Build full contributions list ────────────────────────────
function buildContribList() {
    _allContribs = getAllContributions(); // from data.js — all members, newest first
}

// ── Render summary cards ─────────────────────────────────────
function renderContribSummary(list) {
    var totalIn  = list.filter(function (e) { return e.type === 'contribute'; })
                       .reduce(function (s, e) { return s + e.amount; }, 0);
    var totalOut = list.filter(function (e) { return e.type === 'withdraw'; })
                       .reduce(function (s, e) { return s + e.amount; }, 0);

    var elIn      = document.getElementById('sumTotalContrib');
    var elOut     = document.getElementById('sumTotalWd');
    var elNet     = document.getElementById('sumNet');
    var elEntries = document.getElementById('sumEntries');

    if (elIn)      elIn.textContent      = fmtMoney(totalIn);
    if (elOut)     elOut.textContent     = fmtMoney(totalOut);
    if (elNet)     elNet.textContent     = fmtMoney(Math.max(0, totalIn - totalOut));
    if (elEntries) elEntries.textContent = list.length;
}

// ── Render table ─────────────────────────────────────────────
function renderContribTable(list) {
    var tbody   = document.getElementById('contribTableBody');
    var emptyEl = document.getElementById('contribEmpty');
    if (!tbody) return;

    if (!list || !list.length) {
        tbody.innerHTML = '';
        if (emptyEl) emptyEl.classList.remove('d-none');
        renderContribSummary([]);
        return;
    }
    if (emptyEl) emptyEl.classList.add('d-none');
    renderContribSummary(list);

    tbody.innerHTML = list.map(function (e, i) {
        var isIn     = e.type === 'contribute';
        var typeBadge = isIn
            ? '<span class="badge" style="background:#d1fae5;color:#065f46;"><i class="fa-solid fa-arrow-down me-1"></i>Contribution</span>'
            : '<span class="badge" style="background:#fee2e2;color:#991b1b;"><i class="fa-solid fa-arrow-up me-1"></i>Withdrawal</span>';
        var amtColor = isIn ? '#059669' : '#dc2626';
        var sign     = isIn ? '+' : '−';

        return '<tr>' +
            '<td>' + (i + 1) + '</td>' +
            '<td><strong>' + (e.memberName || e.email) + '</strong>' +
                '<div style="font-size:11px;color:#94a3b8;">' + (e.email || '') + '</div></td>' +
            '<td>' + typeBadge + '</td>' +
            '<td style="font-weight:700;color:' + amtColor + ';">' + sign + ' ' + fmtMoney(e.amount) + '</td>' +
            '<td style="font-size:12px;color:#64748b;max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="' + (e.note || '') + '">' + (e.note || '—') + '</td>' +
            '<td style="font-size:12px;white-space:nowrap;">' + fmtDateTime(e.date) + '</td>' +
            '<td style="font-weight:600;">' + fmtMoney(e.balanceAfter) + '</td>' +
            '<td>' +
                '<button class="btn btn-primary btn-sm me-1 viewContribBtn" data-idx="' + i + '" title="View"><i class="fa fa-eye"></i></button>' +
                '<button class="btn btn-danger btn-sm deleteContribBtn" data-email="' + e.email + '" data-id="' + e.id + '" title="Delete"><i class="fa fa-trash"></i></button>' +
            '</td>' +
        '</tr>';
    }).join('');
}

// ── Filters ───────────────────────────────────────────────────
function applyContribFilters() {
    var memberVal = (document.getElementById('filterMember') || {}).value || '';
    var typeVal   = (document.getElementById('filterType')   || {}).value || '';
    var dateVal   = (document.getElementById('filterDate')   || {}).value || '';
    var search    = ((document.getElementById('searchContribution') || {}).value || '').toLowerCase().trim();

    var result = _allContribs.filter(function (e) {
        var matchMember = !memberVal || e.email === memberVal;
        var matchType   = !typeVal   || e.type  === typeVal;
        var matchDate   = !dateVal   || (e.date && e.date.slice(0, 10) === dateVal);
        var matchSearch = !search    ||
            (e.memberName || '').toLowerCase().includes(search) ||
            (e.email       || '').toLowerCase().includes(search) ||
            (e.note        || '').toLowerCase().includes(search);
        return matchMember && matchType && matchDate && matchSearch;
    });

    renderContribTable(result);
}

// ── Populate member select dropdowns ─────────────────────────
function populateMemberSelects() {
    var accounts  = getAccounts();
    var filterSel = document.getElementById('filterMember');
    var addSel    = document.getElementById('acMember');

    var opts = accounts.map(function (a) {
        return '<option value="' + a.email + '">' + (a.name || a.email) + '</option>';
    }).join('');

    if (filterSel) filterSel.innerHTML = '<option value="">All Members</option>' + opts;
    if (addSel)    addSel.innerHTML    = '<option value="">— Select member —</option>' + opts;
}

// ── View contribution detail modal ────────────────────────────
function openViewContrib(idx) {
    var e      = _allContribs[idx];
    var bodyEl = document.getElementById('viewContribBody');
    if (!e || !bodyEl) return;

    var isIn     = e.type === 'contribute';
    var amtColor = isIn ? '#059669' : '#dc2626';
    var sign     = isIn ? '+' : '−';

    bodyEl.innerHTML =
        '<div style="text-align:center;margin-bottom:20px;">' +
            '<div style="width:60px;height:60px;border-radius:50%;background:' + (isIn ? '#d1fae5' : '#fee2e2') + ';' +
                 'display:flex;align-items:center;justify-content:center;font-size:24px;margin:0 auto 10px;color:' + amtColor + ';">' +
                 '<i class="fa-solid ' + (isIn ? 'fa-arrow-down' : 'fa-arrow-up') + '"></i></div>' +
            '<h4 style="font-weight:800;color:' + amtColor + ';">' + sign + ' ' + fmtMoney(e.amount) + '</h4>' +
            '<p style="margin:0;color:#64748b;font-size:13px;">' + (isIn ? 'Contribution' : 'Withdrawal') + '</p>' +
        '</div>' +
        '<hr style="border-color:#e2e8f0;" />' +
        contribRow('Member',       e.memberName || e.email) +
        contribRow('Email',        e.email) +
        contribRow('Reference',    '<span style="font-family:monospace;font-size:12px;">' + (e.id || '—') + '</span>') +
        contribRow('Note',         e.note || '—') +
        contribRow('Date & Time',  fmtDateTime(e.date)) +
        contribRow('Balance After', '<strong>' + fmtMoney(e.balanceAfter) + '</strong>') +
        (e.method ? contribRow('Method', e.method) : '');

    new bootstrap.Modal(document.getElementById('viewContribModal')).show();
}

function contribRow(label, val) {
    return '<div style="display:flex;justify-content:space-between;padding:9px 0;' +
           'border-bottom:1px solid #f1f5f9;font-size:13px;">' +
           '<span style="color:#64748b;">' + label + '</span>' +
           '<span>' + val + '</span></div>';
}

// ── Save new contribution (admin-recorded) ───────────────────
function saveContrib() {
    var email  = (document.getElementById('acMember') || {}).value || '';
    var type   = (document.getElementById('acType')   || {}).value || 'contribute';
    var amount = parseFloat((document.getElementById('acAmount') || {}).value || '0');
    var note   = ((document.getElementById('acNote')  || {}).value || '').trim();
    var dateRaw = ((document.getElementById('acDate') || {}).value || '');

    var alertEl = document.getElementById('addContribAlert');
    function showErr(msg) {
        if (alertEl) {
            alertEl.className = 'alert alert-danger mb-3';
            alertEl.textContent = msg;
            alertEl.classList.remove('d-none');
        }
    }

    if (!email)             { showErr('Please select a member.');          return; }
    if (!amount || amount < 1) { showErr('Please enter a valid amount.');  return; }

    var data    = getMemberContribData(email);
    var balance = calcBalance(data);

    if (type === 'withdraw' && amount > balance) {
        showErr('Cannot withdraw ₦' + amount.toLocaleString('en-NG') +
                '. Member balance is ' + fmtMoney(balance) + '.');
        return;
    }

    var newBalance = type === 'contribute' ? balance + amount : balance - amount;
    var isoDate    = dateRaw ? new Date(dateRaw).toISOString() : new Date().toISOString();

    var entry = {
        id:           'C-' + Date.now(),
        type:         type,
        amount:       amount,
        note:         note || ('Admin recorded ' + type),
        date:         isoDate,
        balanceAfter: newBalance,
        adminRecorded: true
    };

    data.history.push(entry);
    saveMemberContribData(email, data);

    bootstrap.Modal.getInstance(document.getElementById('addContribModal')).hide();
    document.getElementById('acAmount').value = '';
    document.getElementById('acNote').value   = '';
    if (alertEl) alertEl.classList.add('d-none');

    buildContribList();
    populateMemberSelects();
    applyContribFilters();
    adminToast('Contribution recorded successfully.', 'success');
}

// ── Delete a contribution entry ───────────────────────────────
function deleteContrib(email, id) {
    adminConfirm('Delete this contribution entry? This cannot be undone.', function () {
        var data = getMemberContribData(email);
        data.history = (data.history || []).filter(function (e) { return e.id !== id; });
        // Recalculate balanceAfter for remaining entries
        var running = 0;
        data.history = data.history.map(function (e) {
            running = e.type === 'contribute' ? running + e.amount : running - e.amount;
            e.balanceAfter = running;
            return e;
        });
        saveMemberContribData(email, data);
        buildContribList();
        applyContribFilters();
        adminToast('Entry deleted.', 'success');
    });
}

// ── Boot ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {

    buildContribList();
    populateMemberSelects();
    renderContribTable(_allContribs);

    // Set default date on add form to now
    var acDate = document.getElementById('acDate');
    if (acDate) {
        var now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        acDate.value = now.toISOString().slice(0, 16);
    }

    // Filter events
    ['filterMember', 'filterType', 'filterDate', 'searchContribution'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) {
            el.addEventListener('input',  applyContribFilters);
            el.addEventListener('change', applyContribFilters);
        }
    });

    // Clear filters
    var clearBtn = document.getElementById('clearFiltersBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', function () {
            ['filterMember','filterType','filterDate','searchContribution'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.value = '';
            });
            renderContribTable(_allContribs);
        });
    }

    // Add contribution button
    var addBtn = document.getElementById('addContribBtn');
    if (addBtn) {
        addBtn.addEventListener('click', function () {
            var alertEl = document.getElementById('addContribAlert');
            if (alertEl) alertEl.classList.add('d-none');
            new bootstrap.Modal(document.getElementById('addContribModal')).show();
        });
    }

    // Save button in modal
    var saveBtn = document.getElementById('saveContribBtn');
    if (saveBtn) saveBtn.addEventListener('click', saveContrib);

    // Table row actions (delegation)
    document.addEventListener('click', function (e) {
        var viewBtn   = e.target.closest('.viewContribBtn');
        var deleteBtn = e.target.closest('.deleteContribBtn');

        if (viewBtn)   openViewContrib(parseInt(viewBtn.dataset.idx, 10));
        if (deleteBtn) deleteContrib(deleteBtn.dataset.email, deleteBtn.dataset.id);
    });

});
