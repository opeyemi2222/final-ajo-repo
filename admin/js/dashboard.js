/* ============================================================
   AJO SAVE — ADMIN DASHBOARD  (admin/js/dashboard.js)
   ============================================================ */

// ── Sidebar toggle ───────────────────────────────────────────
var menuBtn = document.getElementById('menuBtn');
var sidebar = document.getElementById('sidebar');

if (menuBtn && sidebar) {
    menuBtn.addEventListener('click', function () {
        if (window.innerWidth <= 992) {
            sidebar.classList.toggle('show');
        } else {
            sidebar.classList.toggle('hide');
        }
    });
    document.addEventListener('click', function (e) {
        if (window.innerWidth <= 992 &&
            sidebar.classList.contains('show') &&
            !sidebar.contains(e.target) &&
            !menuBtn.contains(e.target)) {
            sidebar.classList.remove('show');
        }
    });
}

// ── Logout ───────────────────────────────────────────────────
document.querySelectorAll('[data-logout]').forEach(function (btn) {
    btn.addEventListener('click', function () {
        localStorage.removeItem('isLoggedIn');
        window.location.replace('index.html');
    });
});

// ── Dark mode ────────────────────────────────────────────────
var themeBtn = document.querySelector('[data-theme-toggle]');

function setTheme(dark) {
    document.body.classList.toggle('dark-mode', dark);
    localStorage.setItem('ajoTheme', dark ? 'dark' : 'light');
    if (themeBtn) {
        themeBtn.querySelector('i').className = dark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    }
}

setTheme(localStorage.getItem('ajoTheme') === 'dark');

if (themeBtn) {
    themeBtn.addEventListener('click', function () {
        setTheme(!document.body.classList.contains('dark-mode'));
    });
}

// ── Stat cards ───────────────────────────────────────────────
function loadStats() {
    var stats    = getMemberStats();
    var savings  = getTotalSavings();
    var contribs = getTotalContributions();
    var pending  = getPendingWithdrawals().length;

    document.getElementById('statMembers').textContent  = stats.total;
    document.getElementById('statSavings').textContent  = fmtMoney(savings);
    document.getElementById('statContribs').textContent = fmtMoney(contribs);
    document.getElementById('statPending').textContent  = pending;

    // Animate cards
    document.querySelectorAll('.stat-card').forEach(function (card, i) {
        card.style.opacity   = '0';
        card.style.transform = 'translateY(20px)';
        setTimeout(function () {
            card.style.transition = '0.4s ease';
            card.style.opacity    = '1';
            card.style.transform  = 'translateY(0)';
        }, i * 120);
    });
}

// ── Recent contributions ─────────────────────────────────────
function loadRecentContribs() {
    var tbody = document.getElementById('recentContribsBody');
    if (!tbody) return;

    var all     = getAllContributions();
    var recent  = all.slice(0, 6);

    if (!recent.length) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">No contributions yet.</td></tr>';
        return;
    }

    tbody.innerHTML = recent.map(function (e) {
        var isContrib = e.type === 'contribute';
        var badge     = isContrib
            ? '<span class="badge" style="background:#d1fae5;color:#065f46;">Contribution</span>'
            : '<span class="badge" style="background:#fee2e2;color:#991b1b;">Withdrawal</span>';
        var amtColor  = isContrib ? '#059669' : '#dc2626';
        var sign      = isContrib ? '+' : '−';
        return '<tr>' +
            '<td><strong>' + (e.memberName || e.email) + '</strong></td>' +
            '<td style="color:' + amtColor + ';font-weight:700;">' + sign + fmtMoney(e.amount) + '</td>' +
            '<td>' + badge + '</td>' +
            '<td style="font-size:12px;color:#64748b;">' + fmtDate(e.date) + '</td>' +
        '</tr>';
    }).join('');
}

// ── Pending payments ─────────────────────────────────────────
function loadPendingPayments() {
    var el = document.getElementById('pendingList');
    if (!el) return;

    var all     = getAllPayments();
    var pending = all.filter(function (p) { return p.status === 'Pending'; }).slice(0, 5);

    if (!pending.length) {
        el.innerHTML = '<p class="text-muted text-center py-3" style="font-size:13px;">No pending payments.</p>';
        return;
    }

    el.innerHTML = pending.map(function (p) {
        return '<div class="contributor" style="flex-direction:column;align-items:flex-start;gap:2px;">' +
            '<div style="display:flex;justify-content:space-between;width:100%;">' +
                '<strong style="font-size:14px;">' + (p.memberName || p.email) + '</strong>' +
                '<span style="font-size:13px;font-weight:700;color:#d97706;">' + fmtMoney(p.amount) + '</span>' +
            '</div>' +
            '<div style="font-size:12px;color:#64748b;">' +
                (p.payment || 'Scheduled Payment') + ' &middot; Due ' + fmtDate(p.date) +
            '</div>' +
        '</div>';
    }).join('');
}

// ── Recently joined members ───────────────────────────────────
function loadRecentMembers() {
    var tbody = document.getElementById('recentMembersBody');
    if (!tbody) return;

    var accounts = getAccounts();

    // Sort by createdAt descending, take latest 5
    var recent = accounts
        .slice()
        .sort(function (a, b) { return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); })
        .slice(0, 5);

    if (!recent.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-3">No members registered yet.</td></tr>';
        return;
    }

    tbody.innerHTML = recent.map(function (acc) {
        var data    = getMemberContribData(acc.email);
        var balance = Math.max(0, calcBalance(data));
        var isActive = data.history && data.history.length > 0;
        var badge    = isActive
            ? '<span class="badge bg-success">Active</span>'
            : '<span class="badge bg-secondary">No activity</span>';

        return '<tr>' +
            '<td><strong>' + (acc.name || '—') + '</strong></td>' +
            '<td style="font-size:12px;color:#64748b;font-family:monospace;">' + fmtMemberId(acc.memberId) + '</td>' +
            '<td style="font-size:13px;">' + (acc.email || '—') + '</td>' +
            '<td style="font-size:12px;color:#64748b;">' + (acc.memberSince || fmtDate(acc.createdAt)) + '</td>' +
            '<td style="font-weight:700;">' + fmtMoney(balance) + '</td>' +
            '<td>' + badge + '</td>' +
        '</tr>';
    }).join('');
}

// ── Global search (navigates to member page with query) ───────
var searchEl = document.getElementById('globalSearch');
if (searchEl) {
    searchEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && this.value.trim()) {
            window.location.href = 'member.html?search=' + encodeURIComponent(this.value.trim());
        }
    });
}

// ── Inline notification panel ─────────────────────────────────
var notifBtn = document.getElementById('notifBtn');
if (notifBtn) {
    var panel = document.createElement('section');
    panel.className = 'notification-panel';

    var pending    = getPendingWithdrawals();
    var items      = pending.slice(0, 4).map(function (p) {
        return '<article class="notification-item">' +
            '<i class="fa-solid fa-clock"></i>' +
            '<div>' +
                '<strong>Pending payment</strong>' +
                '<p>' + (p.memberName || p.email) + ' — ' + fmtMoney(p.amount) + '</p>' +
                '<small>' + fmtDate(p.date) + '</small>' +
            '</div>' +
        '</article>';
    });

    if (!items.length) {
        items = ['<p style="padding:12px 0;color:#64748b;font-size:13px;">No pending notifications.</p>'];
    }

    panel.innerHTML =
        '<div class="notification-header">' +
            '<strong>Notifications</strong>' +
            '<button type="button" class="mark-read" id="markAllRead">Mark all read</button>' +
        '</div>' +
        '<div class="notification-list">' + items.join('') + '</div>';

    document.body.appendChild(panel);

    notifBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        panel.classList.toggle('show');
    });

    document.addEventListener('click', function (e) {
        if (!panel.contains(e.target) && e.target !== notifBtn) {
            panel.classList.remove('show');
        }
    });

    document.getElementById('markAllRead').addEventListener('click', function () {
        panel.classList.remove('show');
    });

    if (pending.length) {
        notifBtn.insertAdjacentHTML('beforeend',
            '<span class="notification-badge">' + Math.min(pending.length, 9) + '</span>');
    }
}

// ── Boot ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
    loadStats();
    loadRecentContribs();
    loadPendingPayments();
    loadRecentMembers();

    // Update admin avatar from ajoUser if available
    var adminUser = JSON.parse(localStorage.getItem('ajoUser') || '{}');
    var avatarEl  = document.getElementById('adminAvatar');
    if (avatarEl && adminUser.avatar) avatarEl.src = adminUser.avatar;

    var welcomeEl = document.getElementById('welcomeMsg');
    if (welcomeEl && adminUser.firstName) {
        welcomeEl.textContent = 'Welcome back, ' + adminUser.firstName + ' 👋';
    }
});
