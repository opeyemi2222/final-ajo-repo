/* ============================================================
   AJO SAVE — CONTRIBUTIONS PAGE  (admin/js/contributions.js)

   Layout:
   - LEFT  : All entries table (contributions + withdrawals)
   - RIGHT : Member activity panel — member list → drill-down
   ============================================================ */

var _allContribs = [];   // full enriched list
var _contribMap  = {};   // email → { name, email, entries[], totalIn, totalOut }

// ── Helpers ──────────────────────────────────────────────────
function getInitials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function escHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Build lists ───────────────────────────────────────────────
function buildContribList() {
    _allContribs = getAllContributions(); // newest first, from data.js

    // Build per-member map
    _contribMap = {};
    _allContribs.forEach(function (e) {
        var key = (e.email || '').toLowerCase();
        if (!key) return;
        if (!_contribMap[key]) {
            _contribMap[key] = {
                email:    e.email,
                name:     e.memberName || e.email,
                entries:  [],
                totalIn:  0,
                totalOut: 0
            };
        }
        _contribMap[key].entries.push(e);
        if (e.type === 'contribute') _contribMap[key].totalIn  += Number(e.amount || 0);
        else                         _contribMap[key].totalOut += Number(e.amount || 0);
    });
}

// ── Summary cards ─────────────────────────────────────────────
function renderContribSummary(list) {
    var totalIn  = list.filter(function (e) { return e.type === 'contribute'; })
                       .reduce(function (s, e) { return s + Number(e.amount || 0); }, 0);
    var totalOut = list.filter(function (e) { return e.type === 'withdraw'; })
                       .reduce(function (s, e) { return s + Number(e.amount || 0); }, 0);

    var elIn      = document.getElementById('sumTotalContrib');
    var elOut     = document.getElementById('sumTotalWd');
    var elNet     = document.getElementById('sumNet');
    var elEntries = document.getElementById('sumEntries');
    if (elIn)      elIn.textContent      = fmtMoney(totalIn);
    if (elOut)     elOut.textContent     = fmtMoney(totalOut);
    if (elNet)     elNet.textContent     = fmtMoney(Math.max(0, totalIn - totalOut));
    if (elEntries) elEntries.textContent = list.length;
}

// ── Left table ────────────────────────────────────────────────
function applyContribFilters() {
    var memberVal = ((document.getElementById('filterMember')       || {}).value || '').trim();
    var typeVal   = ((document.getElementById('filterType')         || {}).value || '').trim();
    var dateVal   = ((document.getElementById('filterDate')         || {}).value || '').trim();
    var search    = ((document.getElementById('searchContribution') || {}).value || '').toLowerCase().trim();

    var result = _allContribs.filter(function (e) {
        var matchMember = !memberVal || (e.email || '') === memberVal;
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

function renderContribTable(list) {
    var tbody      = document.getElementById('contribTableBody');
    var emptyEl    = document.getElementById('contribEmpty');
    var countBadge = document.getElementById('entryCountBadge');
    if (!tbody) return;

    renderContribSummary(list);
    if (countBadge) countBadge.textContent = list.length;

    if (!list.length) {
        tbody.innerHTML = '';
        if (emptyEl) emptyEl.classList.remove('d-none');
        return;
    }
    if (emptyEl) emptyEl.classList.add('d-none');

    tbody.innerHTML = list.map(function (e, i) {
        var isIn     = e.type === 'contribute';
        var typeBadge = isIn
            ? '<span class="type-chip contribute"><i class="fa-solid fa-arrow-down me-1"></i>Contribution</span>'
            : '<span class="type-chip withdraw"><i class="fa-solid fa-arrow-up me-1"></i>Withdrawal</span>';
        var amtCls = isIn ? 'amount-in' : 'amount-out';
        var sign   = isIn ? '+' : '−';

        return '<tr>' +
            '<td style="color:var(--muted);font-size:13px;">' + (i + 1) + '</td>' +
            '<td><strong style="font-size:13.5px;">' + escHtml(e.memberName || e.email) + '</strong>' +
                '<div style="font-size:11.5px;color:var(--muted);">' + escHtml(e.email || '') + '</div></td>' +
            '<td>' + typeBadge + '</td>' +
            '<td><span class="' + amtCls + '">' + sign + fmtMoney(e.amount) + '</span></td>' +
            '<td class="note-cell" title="' + escHtml(e.note || '') + '">' + escHtml(e.note || '—') + '</td>' +
            '<td style="font-size:12.5px;white-space:nowrap;color:var(--muted);">' + fmtDateTime(e.date) + '</td>' +
            '<td style="font-weight:700;">' + fmtMoney(e.balanceAfter) + '</td>' +
            '<td>' +
                '<button class="btn btn-primary btn-sm viewContribBtn" data-idx="' + i + '" title="View"><i class="fa fa-eye"></i></button>' +
            '</td>' +
        '</tr>';
    }).join('');
}

// ── Right panel — member list ─────────────────────────────────
function renderMemberPanel() {
    var listEl = document.getElementById('contribPanelMemberList');
    if (!listEl) return;

    var members = Object.values(_contribMap);

    // Sort by member with most recent activity first
    members.sort(function (a, b) {
        var aLast = a.entries.reduce(function (d, e) {
            return (e.date || '') > d ? (e.date || '') : d;
        }, '');
        var bLast = b.entries.reduce(function (d, e) {
            return (e.date || '') > d ? (e.date || '') : d;
        }, '');
        return bLast > aLast ? 1 : -1;
    });

    if (!members.length) {
        listEl.innerHTML =
            '<div class="panel-empty" id="contribPanelEmpty">' +
                '<i class="fa-solid fa-users"></i>No activity yet.' +
            '</div>';
        return;
    }

    listEl.innerHTML = members.map(function (m) {
        var initials = getInitials(m.name);
        var net      = Math.max(0, m.totalIn - m.totalOut);
        var count    = m.entries.length;
        return '<div class="panel-member-item" data-email="' + escHtml(m.email) + '">' +
            '<div class="panel-member-avatar">' + escHtml(initials) + '</div>' +
            '<div class="panel-member-info">' +
                '<div class="panel-member-name">' + escHtml(m.name) + '</div>' +
                '<div class="panel-member-email">' + escHtml(m.email) + '</div>' +
            '</div>' +
            '<div style="text-align:right;flex-shrink:0;">' +
                '<span class="panel-contrib-badge">' + count + ' entries</span>' +
                '<div style="font-size:11px;color:var(--muted);margin-top:2px;">Net ' + fmtMoney(net) + '</div>' +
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
            openContribDrillDown(item.dataset.email);
        });
    });
}

// ── Right panel — drill-down ──────────────────────────────────
function openContribDrillDown(email) {
    var drillEl    = document.getElementById('contribPanelDrill');
    var memberList = document.getElementById('contribPanelMemberList');
    var nameEl     = document.getElementById('contribPanelDrillName');
    var listEl     = document.getElementById('contribPanelDrillList');
    if (!drillEl || !listEl) return;

    var member = _contribMap[(email || '').toLowerCase()];
    if (!member) return;

    memberList.classList.add('d-none');
    drillEl.classList.remove('d-none');
    if (nameEl) nameEl.textContent = member.name;

    // Sort entries newest first
    var sorted = member.entries.slice().sort(function (a, b) {
        return new Date(b.date || 0) - new Date(a.date || 0);
    });

    if (!sorted.length) {
        listEl.innerHTML = '<div class="panel-empty"><i class="fa-solid fa-receipt"></i>No entries.</div>';
        return;
    }

    // Summary strip
    var net = Math.max(0, member.totalIn - member.totalOut);
    var summaryHtml =
        '<div style="padding:12px 16px;background:var(--primary-light,#eaf2ff);border-bottom:1.5px solid var(--border,#e1e6ef);">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
                '<span style="font-size:12px;color:var(--primary,#1e3a8a);font-weight:700;">' +
                    '<i class="fa-solid fa-list me-1"></i>' + sorted.length + ' entr' + (sorted.length !== 1 ? 'ies' : 'y') +
                '</span>' +
                '<strong style="color:#16a34a;font-size:13px;">Net ' + fmtMoney(net) + '</strong>' +
            '</div>' +
            '<div style="display:flex;gap:12px;">' +
                '<span style="font-size:11px;color:#16a34a;"><i class="fa-solid fa-arrow-down me-1"></i>In: ' + fmtMoney(member.totalIn) + '</span>' +
                '<span style="font-size:11px;color:#dc2626;"><i class="fa-solid fa-arrow-up me-1"></i>Out: ' + fmtMoney(member.totalOut) + '</span>' +
            '</div>' +
        '</div>';

    var rows = sorted.map(function (e) {
        var isIn       = e.type === 'contribute';
        var amtClass   = isIn ? 'panel-drill-amount-in' : 'panel-drill-amount-out';
        var sign       = isIn ? '+' : '−';
        var icon       = isIn ? 'fa-arrow-down' : 'fa-arrow-up';
        var iconColor  = isIn ? '#16a34a' : '#dc2626';
        var dateStr    = new Date(e.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        var timeStr    = new Date(e.date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

        return '<div class="panel-drill-item">' +
            '<div class="panel-drill-row">' +
                '<span class="panel-drill-desc">' +
                    '<i class="fa-solid ' + icon + ' me-1" style="color:' + iconColor + ';font-size:10px;"></i>' +
                    escHtml(e.note || (isIn ? 'Contribution' : 'Withdrawal')) +
                '</span>' +
                '<span class="' + amtClass + '">' + sign + fmtMoney(e.amount) + '</span>' +
            '</div>' +
            '<div class="panel-drill-meta" style="display:flex;justify-content:space-between;margin-top:3px;">' +
                '<span>' + dateStr + ' <span style="color:var(--border,#cbd5e1);">·</span> ' + timeStr + '</span>' +
                '<span style="color:var(--primary,#1e3a8a);font-weight:600;">Bal: ' + fmtMoney(e.balanceAfter) + '</span>' +
            '</div>' +
        '</div>';
    }).join('');

    listEl.innerHTML = summaryHtml + rows;
}

// ── Close drill-down ──────────────────────────────────────────
function closeContribDrillDown() {
    var drillEl    = document.getElementById('contribPanelDrill');
    var memberList = document.getElementById('contribPanelMemberList');
    if (drillEl)    drillEl.classList.add('d-none');
    if (memberList) {
        memberList.classList.remove('d-none');
        memberList.querySelectorAll('.panel-member-item').forEach(function (el) {
            el.classList.remove('active');
        });
    }
}

// ── Full refresh ──────────────────────────────────────────────
function fullContribRefresh() {
    buildContribList();
    populateMemberSelects();
    applyContribFilters();
    renderMemberPanel();
}

// ── Populate member select dropdowns ─────────────────────────
function populateMemberSelects() {
    var accounts  = getAccounts();
    var filterSel = document.getElementById('filterMember');
    var addSel    = document.getElementById('acMember');
    var opts      = accounts.map(function (a) {
        return '<option value="' + escHtml(a.email) + '">' + escHtml(a.name || a.email) + '</option>';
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
        '<hr style="border-color:var(--border,#e2e8f0);" />' +
        cRow('Member',        escHtml(e.memberName || e.email)) +
        cRow('Email',         escHtml(e.email || '—')) +
        cRow('Reference',     '<span style="font-family:monospace;font-size:12px;">' + escHtml(e.id || '—') + '</span>') +
        cRow('Note',          escHtml(e.note || '—')) +
        cRow('Date & Time',   fmtDateTime(e.date)) +
        cRow('Balance After', '<strong>' + fmtMoney(e.balanceAfter) + '</strong>') +
        (e.method ? cRow('Method', escHtml(e.method)) : '');

    new bootstrap.Modal(document.getElementById('viewContribModal')).show();
}

function cRow(label, val) {
    return '<div style="display:flex;justify-content:space-between;padding:9px 0;' +
           'border-bottom:1px solid var(--border-light,#f1f5f9);font-size:13px;">' +
           '<span style="color:var(--muted,#64748b);">' + label + '</span>' +
           '<span style="text-align:right;max-width:60%;">' + val + '</span></div>';
}

// ── Save new contribution (admin-recorded) ────────────────────
async function saveContrib() {
    var email   = ((document.getElementById('acMember') || {}).value || '').trim();
    var type    = ((document.getElementById('acType')   || {}).value || 'contribute');
    var amount  = parseFloat((document.getElementById('acAmount') || {}).value || '0');
    var note    = ((document.getElementById('acNote')   || {}).value || '').trim();
    var dateRaw = ((document.getElementById('acDate')   || {}).value || '');

    var alertEl = document.getElementById('addContribAlert');
    function showErr(msg) {
        if (alertEl) {
            alertEl.className = 'alert alert-danger mb-3';
            alertEl.textContent = msg;
            alertEl.classList.remove('d-none');
        }
    }

    if (!email)             { showErr('Please select a member.');         return; }
    if (!amount || amount < 1) { showErr('Please enter a valid amount.'); return; }

    var account  = getAccounts().find(function (a) { return a.email === email; });
    var memberId = account && (account.memberId || account.id) ? (account.memberId || account.id) : email;
    var isoDate  = dateRaw ? new Date(dateRaw).toISOString() : new Date().toISOString();

    try {
        var res = await fetch(getApiBase() + '/contributions', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                memberId:   memberId,
                email:      email,
                memberName: account ? (account.name || email) : email,
                amount:     amount,
                date:       isoDate,
                type:       type,
                note:       note || ('Admin recorded ' + type),
                createdAt:  new Date().toISOString()
            })
        });
        if (!res.ok) throw new Error('Server error');
        var saved = await res.json();
        if (!__adminApiCache.contributions) __adminApiCache.contributions = [];
        __adminApiCache.contributions.unshift(Object.assign({}, saved, {
            id:          saved.id || ('C-' + Date.now()),
            type:        saved.type || type,
            amount:      Number(saved.amount || amount),
            note:        saved.note || note || ('Admin recorded ' + type),
            date:        saved.date || isoDate,
            balanceAfter:Number(saved.balanceAfter || 0),
            email:       email,
            memberName:  account ? (account.name || email) : email,
            memberId:    memberId
        }));
    } catch (err) {
        // sync failure — continue with local cache only
    }

    bootstrap.Modal.getInstance(document.getElementById('addContribModal')).hide();
    document.getElementById('acAmount').value = '';
    document.getElementById('acNote').value   = '';
    if (alertEl) alertEl.classList.add('d-none');

    // ── Write to member's localStorage contribData & apply interest ──
    // This ensures the user sees the entry + any new interest milestone
    // immediately when they next open their dashboard (even before server sync).
    if (type === 'contribute') {
        var memberContribData = { goal: 0, history: [], walletBalance: 0, cycleStartBalance: 0 };
        try {
            var stored = JSON.parse(localStorage.getItem(userKey('contribData', email)));
            if (stored && Array.isArray(stored.history)) memberContribData = stored;
        } catch (_e) {}

        var isoNow = dateRaw ? new Date(dateRaw).toISOString() : new Date().toISOString();
        var currentBal = (memberContribData.history || []).reduce(function (b, e) {
            return e.type === 'withdraw' ? b - Number(e.amount || 0) : b + Number(e.amount || 0);
        }, 0);

        memberContribData.history.push({
            id:           'C-ADM-' + Date.now(),
            type:         'contribute',
            amount:       amount,
            note:         note || 'Admin recorded contribution',
            date:         isoNow,
            balanceAfter: currentBal + amount
        });

        // Apply interest milestones (helper lives in data.js, loaded first)
        applyMemberInterestMilestones(memberContribData);

        saveMemberContribData(email, memberContribData);

        // Signal the user dashboard to refresh if it's open in another tab
        localStorage.setItem('adminContributionUpdated', Date.now().toString());
    }

    fullContribRefresh();
    adminToast('Entry recorded successfully.', 'success');
}

// ── Boot ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async function () {

    await ensureAdminDataLoaded();
    fullContribRefresh();

    // Set default date on add form to now
    var acDate = document.getElementById('acDate');
    if (acDate) {
        var now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        acDate.value = now.toISOString().slice(0, 16);
    }

    // Re-render on server data refresh
    window.addEventListener('adminDataChanged', async function () {
        await ensureAdminDataLoaded(true);
        fullContribRefresh();
    });

    // Filter / search events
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
            ['filterMember', 'filterType', 'filterDate', 'searchContribution'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.value = '';
            });
            renderContribTable(_allContribs);
        });
    }

    // Back button in drill-down
    var backBtn = document.getElementById('contribPanelDrillBack');
    if (backBtn) backBtn.addEventListener('click', closeContribDrillDown);

    // Export CSV
    var exportBtn = document.getElementById('exportContribBtn');
    if (exportBtn) {
        exportBtn.addEventListener('click', function () {
            var rows = [['#', 'Member', 'Email', 'Type', 'Amount', 'Note', 'Date & Time', 'Balance After']];
            _allContribs.forEach(function (e, i) {
                rows.push([
                    i + 1,
                    e.memberName || e.email,
                    e.email,
                    e.type === 'contribute' ? 'Contribution' : 'Withdrawal',
                    e.amount,
                    '"' + (e.note || '').replace(/"/g, '""') + '"',
                    fmtDateTime(e.date),
                    e.balanceAfter
                ]);
            });
            var csv  = rows.map(function (r) { return r.join(','); }).join('\n');
            var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            var url  = URL.createObjectURL(blob);
            var a    = document.createElement('a');
            a.href     = url;
            a.download = 'ajo_contributions_' + new Date().toISOString().slice(0, 10) + '.csv';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            adminToast('Contributions exported as CSV.', 'success');
        });
    }

    // Table row view button (delegation)
    document.addEventListener('click', function (e) {
        var viewBtn = e.target.closest('.viewContribBtn');
        if (viewBtn) openViewContrib(parseInt(viewBtn.dataset.idx, 10));
    });

});
