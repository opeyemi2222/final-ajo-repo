/* ============================================================
   AJO SAVE — MEMBERS PAGE  (admin/js/member.js)
   ============================================================ */

var _allMembers  = [];   // enriched list built on load
var _editingEmail = null; // null = adding, string = editing

async function refreshMemberPageFromApi() {
    await ensureAdminDataLoaded();
    buildMemberList();
    renderSummary();
    renderMembers(_allMembers);
}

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
            ? '<span class="badge-active">Active</span>'
            : '<span class="badge-inactive">Inactive</span>';

        var kyc = m.kycStatus === 'verified'
            ? '<span class="kyc-badge kyc-verified"><i class="fa-solid fa-shield-check"></i> Verified</span>'
            : m.kycStatus === 'pending_review'
            ? '<span class="kyc-badge kyc-pending"><i class="fa-solid fa-clock"></i> Pending</span>'
            : '<span class="kyc-badge kyc-unverified"><i class="fa-regular fa-circle"></i> —</span>';

        var initials = (m.name || m.email || '?').split(' ').slice(0,2).map(function(w){return w[0]||'';}).join('').toUpperCase();

        return '<tr>' +
            '<td style="color:var(--muted);font-size:13px;">' + (i + 1) + '</td>' +
            '<td>' +
                '<div class="member-avatar-cell">' +
                    '<div class="m-initials">' + initials + '</div>' +
                    '<div>' +
                        '<span class="m-name">' + (m.name || '—') + '</span>' +
                        '<span class="m-email">' + (m.email || '') + '</span>' +
                    '</div>' +
                '</div>' +
            '</td>' +
            '<td><span class="m-id">' + fmtMemberId(m.memberId) + '</span></td>' +
            '<td style="font-size:13px;">' + (m.phone || '—') + '</td>' +
            '<td style="font-size:12.5px;color:var(--muted);">' + (m.memberSince || fmtDate(m.createdAt) || '—') + '</td>' +
            '<td style="font-weight:700;">' + fmtMoney(m.balance) + '</td>' +
            '<td>' + kyc + '</td>' +
            '<td>' + badge + '</td>' +
            '<td>' +
                '<div class="action-btns">' +
                    '<button class="btn btn-primary btn-sm viewMemberBtn" data-email="' + m.email + '" title="View"><i class="fa fa-eye"></i></button>' +
                    '<button class="btn btn-warning btn-sm editMemberBtn" data-email="' + m.email + '" title="Edit"><i class="fa fa-edit"></i></button>' +
                    '<button class="btn btn-danger btn-sm deleteMemberBtn" data-email="' + m.email + '" title="Delete"><i class="fa fa-trash"></i></button>' +
                '</div>' +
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
document.addEventListener('DOMContentLoaded', async function () {

    await ensureAdminDataLoaded();
    buildMemberList();
    renderSummary();
    renderMembers(_allMembers);

    window.addEventListener('adminDataChanged', function () {
        refreshMemberPageFromApi();
    });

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

    // Export members CSV
    var exportMembersBtn = document.getElementById('exportMembersBtn');
    if (exportMembersBtn) {
        exportMembersBtn.addEventListener('click', function () {
            var rows = [['#','Name','Email','Member ID','Phone','Date Joined','Balance','Status']];
            _allMembers.forEach(function (m, i) {
                rows.push([
                    i + 1,
                    m.name    || '',
                    m.email   || '',
                    fmtMemberId(m.memberId),
                    m.phone   || '',
                    m.memberSince || fmtDate(m.createdAt) || '',
                    m.balance,
                    m.active ? 'Active' : 'Inactive'
                ]);
            });
            var csv  = rows.map(function (r) { return r.join(','); }).join('\n');
            var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            var url  = URL.createObjectURL(blob);
            var a    = document.createElement('a');
            a.href     = url;
            a.download = 'ajo_members_' + new Date().toISOString().slice(0,10) + '.csv';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            adminToast('Members exported as CSV.', 'success');
        });
    }

    // Save button inside modal
    var saveBtn = document.getElementById('memberFormSave');
    if (saveBtn) {
        saveBtn.addEventListener('click', async function () {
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
                try {
                    var updateId = rawAccounts[idx].memberId || rawAccounts[idx].id || rawAccounts[idx].email;
                    await fetch(getApiBase() + '/members/' + encodeURIComponent(updateId), {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            id: updateId,
                            name: rawAccounts[idx].name,
                            email: rawAccounts[idx].email,
                            phone: rawAccounts[idx].phone,
                            role: rawAccounts[idx].role,
                            joined: rawAccounts[idx].memberSince,
                            createdAt: rawAccounts[idx].createdAt || new Date().toISOString(),
                            status: rawAccounts[idx].status || 'active',
                            password: rawAccounts[idx].password || ''
                        })
                    });
                } catch (err) {
                    // sync failure — changes already saved locally
                }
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

                var newMember = {
                    email:       email,
                    password:    pwd,
                    name:        name,
                    phone:       phone,
                    role:        role,
                    memberId:    newId,
                    memberSince: joined || new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
                    createdAt:   new Date().toISOString(),
                    avatar:      '',
                    status:      'active'
                };
                rawAccounts.push(newMember);
                saveAccounts(rawAccounts);
                try {
                    await fetch(getApiBase() + '/members', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            id: newId,
                            name: newMember.name,
                            email: newMember.email,
                            phone: newMember.phone,
                            role: newMember.role,
                            joined: newMember.memberSince,
                            createdAt: newMember.createdAt,
                            status: newMember.status,
                            password: newMember.password
                        })
                    });
                } catch (err) {
                    // sync failure — changes already saved locally
                }
                adminToast(name + ' added successfully.', 'success');
            }

            bootstrap.Modal.getInstance(document.getElementById('memberModal')).hide();
            await ensureAdminDataLoaded();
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
                    (async function () {
                        var raw = getRawAccounts().filter(function (a) { return a.email !== email; });
                        saveAccounts(raw);
                        var member = _allMembers.find(function (x) { return x.email === email; });
                        var memberId = member && (member.memberId || member.id) ? (member.memberId || member.id) : email;
                        try {
                            await fetch(getApiBase() + '/members/' + encodeURIComponent(memberId), { method: 'DELETE' });
                        } catch (err) {
                            // sync failure — removed locally
                        }
                        await ensureAdminDataLoaded();
                        buildMemberList();
                        renderSummary();
                        applyFilters();
                        adminToast('Member removed.', 'success');
                    })();
                }
            );
        }
    });

});
