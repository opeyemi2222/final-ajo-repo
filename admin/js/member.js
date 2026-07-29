/* ============================================================
   AJO SAVE — MEMBERS PAGE  (admin/js/member.js)
   ============================================================ */

var _allMembers  = [];   // enriched list built on load
var _editingEmail = null; // null = adding, string = editing

// ── Build enriched member list ───────────────────────────────
function buildMemberList() {
    var accounts = getAccounts();
    _allMembers = accounts.map(function (acc) {
        var data    = getMemberContribData(acc.email);
        var balance = Math.max(0, calcBalance(data));
        var active  = data.history && data.history.length > 0;
        return Object.assign({}, acc, { balance: balance, active: active, contribData: data });
    });

    // Sort newest first
    _allMembers.sort(function (a, b) {
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
}

// ── Render table ─────────────────────────────────────────────
function renderMembers(list) {
    var tbody   = document.getElementById('memberTableBody');
    var emptyEl = document.getElementById('memberEmpty');
    if (!tbody) return;

    if (!list || !list.length) {
        tbody.innerHTML = '';
        if (emptyEl) emptyEl.classList.remove('d-none');
        return;
    }
    if (emptyEl) emptyEl.classList.add('d-none');

    tbody.innerHTML = list.map(function (m, i) {
        var badge = m.active
            ? '<span class="badge bg-success">Active</span>'
            : '<span class="badge bg-secondary">No activity</span>';

        return '<tr>' +
            '<td>' + (i + 1) + '</td>' +
            '<td><strong>' + (m.name || '—') + '</strong></td>' +
            '<td style="font-family:monospace;font-size:12px;color:#64748b;">' + fmtMemberId(m.memberId) + '</td>' +
            '<td style="font-size:13px;">' + (m.email || '—') + '</td>' +
            '<td style="font-size:13px;">' + (m.phone || '—') + '</td>' +
            '<td style="font-size:12px;color:#64748b;">' + (m.memberSince || fmtDate(m.createdAt) || '—') + '</td>' +
            '<td style="font-weight:700;">' + fmtMoney(m.balance) + '</td>' +
            '<td>' + badge + '</td>' +
            '<td>' +
                '<button class="btn btn-primary btn-sm me-1 viewMemberBtn" data-email="' + m.email + '" title="View"><i class="fa fa-eye"></i></button>' +
                '<button class="btn btn-warning btn-sm me-1 editMemberBtn" data-email="' + m.email + '" title="Edit"><i class="fa fa-edit"></i></button>' +
                '<button class="btn btn-danger btn-sm deleteMemberBtn" data-email="' + m.email + '" title="Delete"><i class="fa fa-trash"></i></button>' +
            '</td>' +
        '</tr>';
    }).join('');
}

// ── Summary strip ─────────────────────────────────────────────
function renderSummary() {
    var stats = getMemberStats();
    var sumTotal    = document.getElementById('sumTotal');
    var sumActive   = document.getElementById('sumActive');
    var sumInactive = document.getElementById('sumInactive');
    if (sumTotal)    sumTotal.textContent    = stats.total;
    if (sumActive)   sumActive.textContent   = stats.active;
    if (sumInactive) sumInactive.textContent = stats.inactive;
}

// ── Filter helpers ────────────────────────────────────────────
function applyFilters() {
    var nameVal   = (document.getElementById('filterName')   || {}).value || '';
    var statusVal = (document.getElementById('filterStatus') || {}).value || '';
    var search    = (document.getElementById('searchMember') || {}).value || '';
    var term      = (nameVal + search).toLowerCase().trim();

    var result = _allMembers.filter(function (m) {
        var matchText = !term ||
            (m.name  || '').toLowerCase().includes(term) ||
            (m.email || '').toLowerCase().includes(term) ||
            fmtMemberId(m.memberId).toLowerCase().includes(term);

        var matchStatus = !statusVal ||
            (statusVal === 'active'   &&  m.active) ||
            (statusVal === 'inactive' && !m.active);

        return matchText && matchStatus;
    });

    renderMembers(result);
}

// ── View modal ────────────────────────────────────────────────
function openViewModal(email) {
    var m = _allMembers.find(function (x) { return x.email === email; });
    if (!m) return;

    var bodyEl = document.getElementById('viewMemberBody');
    if (!bodyEl) return;

    var data       = m.contribData || { goal: 0, history: [] };
    var totalSaved = (data.history || [])
        .filter(function (e) { return e.type === 'contribute'; })
        .reduce(function (s, e) { return s + e.amount; }, 0);
    var totalWd = (data.history || [])
        .filter(function (e) { return e.type === 'withdraw'; })
        .reduce(function (s, e) { return s + e.amount; }, 0);
    var payments = getMemberPayments(email);
    var pending  = payments.filter(function (p) { return p.status === 'Pending'; }).length;
    var completed = payments.filter(function (p) { return p.status === 'Completed'; }).length;

    bodyEl.innerHTML =
        '<div class="row g-3">' +
            '<div class="col-sm-6">' +
                '<div style="background:#f8fafc;border-radius:10px;padding:16px;">' +
                    row('Full Name',   m.name    || '—') +
                    row('Email',       m.email   || '—') +
                    row('Phone',       m.phone   || '—') +
                    row('Member ID',   '<span style="font-family:monospace;">' + fmtMemberId(m.memberId) + '</span>') +
                    row('Date Joined', m.memberSince || fmtDate(m.createdAt) || '—') +
                    row('Role',        m.role || 'Savings Member') +
                '</div>' +
            '</div>' +
            '<div class="col-sm-6">' +
                '<div style="background:#f8fafc;border-radius:10px;padding:16px;">' +
                    row('Savings Goal',     data.goal > 0 ? fmtMoney(data.goal) : 'Not set') +
                    row('Current Balance',  '<strong style="color:#2563eb;">' + fmtMoney(m.balance) + '</strong>') +
                    row('Total Contributed', fmtMoney(totalSaved)) +
                    row('Total Withdrawn',   fmtMoney(totalWd)) +
                    row('Scheduled Payments', payments.length + ' total') +
                    row('Pending / Completed', pending + ' pending · ' + completed + ' completed') +
                '</div>' +
            '</div>' +
        '</div>';

    new bootstrap.Modal(document.getElementById('viewMemberModal')).show();
}

function row(label, val) {
    return '<div style="display:flex;justify-content:space-between;padding:8px 0;' +
           'border-bottom:1px solid #e2e8f0;font-size:13px;">' +
           '<span style="color:#64748b;">' + label + '</span>' +
           '<span>' + val + '</span></div>';
}

// ── Add / Edit modal ─────────────────────────────────────────
function openAddModal() {
    _editingEmail = null;
    document.getElementById('memberModalTitle').textContent = 'Add Member';
    document.getElementById('memberForm').reset();
    document.getElementById('mfEmail').disabled = false;
    hideModalAlert();
    new bootstrap.Modal(document.getElementById('memberModal')).show();
}

function openEditModal(email) {
    var raw = getRawAccounts().find(function (a) { return a.email === email; });
    if (!raw) return;

    _editingEmail = email;
    document.getElementById('memberModalTitle').textContent = 'Edit Member';
    document.getElementById('mfName').value    = raw.name    || '';
    document.getElementById('mfEmail').value   = raw.email   || '';
    document.getElementById('mfPhone').value   = raw.phone   || '';
    document.getElementById('mfRole').value    = raw.role    || '';
    document.getElementById('mfJoined').value  = raw.memberSince || '';
    document.getElementById('mfPassword').value = '';
    document.getElementById('mfEmail').disabled = true; // email is PK, can't change
    hideModalAlert();
    new bootstrap.Modal(document.getElementById('memberModal')).show();
}

function showModalAlert(msg, type) {
    var el = document.getElementById('memberModalAlert');
    if (!el) return;
    el.className = 'alert alert-' + type + ' d-flex align-items-center gap-2 mb-3';
    el.innerHTML = msg;
    el.classList.remove('d-none');
}

function hideModalAlert() {
    var el = document.getElementById('memberModalAlert');
    if (el) el.classList.add('d-none');
}

// ── Save member ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {

    buildMemberList();
    renderSummary();
    renderMembers(_allMembers);

    // Pre-fill search from URL query (from dashboard global search)
    var params = new URLSearchParams(window.location.search);
    var qs = params.get('search');
    if (qs) {
        var searchEl = document.getElementById('searchMember');
        if (searchEl) { searchEl.value = qs; applyFilters(); }
    }

    // Filter events
    ['filterName', 'filterStatus', 'searchMember'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('input', applyFilters);
        if (el) el.addEventListener('change', applyFilters);
    });

    // Add member button
    var addBtn = document.getElementById('addMemberBtn');
    if (addBtn) addBtn.addEventListener('click', openAddModal);

    // Save button inside modal
    var saveBtn = document.getElementById('memberFormSave');
    if (saveBtn) {
        saveBtn.addEventListener('click', function () {
            var name   = (document.getElementById('mfName').value   || '').trim();
            var email  = (document.getElementById('mfEmail').value  || '').trim().toLowerCase();
            var phone  = (document.getElementById('mfPhone').value  || '').trim();
            var pwd    = (document.getElementById('mfPassword').value || '').trim();
            var role   = (document.getElementById('mfRole').value   || '').trim() || 'Savings Member';
            var joined = (document.getElementById('mfJoined').value || '').trim();

            if (!name)  { showModalAlert('Full name is required.', 'danger'); return; }
            if (!email) { showModalAlert('Email is required.', 'danger'); return; }
            if (!phone) { showModalAlert('Phone is required.', 'danger'); return; }

            var rawAccounts = getRawAccounts();

            if (_editingEmail) {
                // Edit existing
                var idx = rawAccounts.findIndex(function (a) { return a.email === _editingEmail; });
                if (idx === -1) { showModalAlert('Member not found.', 'danger'); return; }
                rawAccounts[idx].name        = name;
                rawAccounts[idx].phone       = phone;
                rawAccounts[idx].role        = role;
                rawAccounts[idx].memberSince = joined || rawAccounts[idx].memberSince;
                if (pwd && pwd.length >= 6) rawAccounts[idx].password = pwd;
                else if (pwd && pwd.length < 6) {
                    showModalAlert('Password must be at least 6 characters.', 'danger'); return;
                }
                saveAccounts(rawAccounts);
                adminToast(name + ' updated successfully.', 'success');

            } else {
                // Add new
                var exists = rawAccounts.find(function (a) { return a.email === email; });
                if (exists) { showModalAlert('An account with this email already exists.', 'danger'); return; }
                if (!pwd || pwd.length < 6) { showModalAlert('Password must be at least 6 characters.', 'danger'); return; }

                // Generate member ID
                var maxSeq = 0;
                rawAccounts.forEach(function (a) {
                    if (a.memberId) {
                        var seq = parseInt((a.memberId.split('-')[1] || '0'), 10);
                        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
                    }
                });
                var newId = 'AJO-' + String(maxSeq + 1).padStart(3, '0') + '-' + Date.now();

                rawAccounts.push({
                    email:       email,
                    password:    pwd,
                    name:        name,
                    phone:       phone,
                    role:        role,
                    memberId:    newId,
                    memberSince: joined || new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
                    createdAt:   new Date().toISOString(),
                    avatar:      ''
                });
                saveAccounts(rawAccounts);
                adminToast(name + ' added successfully.', 'success');
            }

            bootstrap.Modal.getInstance(document.getElementById('memberModal')).hide();
            buildMemberList();
            renderSummary();
            renderMembers(_allMembers);
        });
    }

    // Table row actions (event delegation)
    document.addEventListener('click', function (e) {
        var viewBtn   = e.target.closest('.viewMemberBtn');
        var editBtn   = e.target.closest('.editMemberBtn');
        var deleteBtn = e.target.closest('.deleteMemberBtn');

        if (viewBtn)   openViewModal(viewBtn.dataset.email);

        if (editBtn)   openEditModal(editBtn.dataset.email);

        if (deleteBtn) {
            var email = deleteBtn.dataset.email;
            var m     = _allMembers.find(function (x) { return x.email === email; });
            adminConfirm(
                'Delete member <strong>' + (m ? m.name : email) + '</strong>? ' +
                'This removes their account from the members list. Their savings data is preserved.',
                function () {
                    var raw = getRawAccounts().filter(function (a) { return a.email !== email; });
                    saveAccounts(raw);
                    buildMemberList();
                    renderSummary();
                    applyFilters();
                    adminToast('Member removed.', 'success');
                }
            );
        }
    });

});
