/* ============================================================
/* ============================================================
   AJO SAVE — ADMIN DASHBOARD  (admin/js/dashboard.js)
   ============================================================ */

// ── Admin avatar init ────────────────────────────────────────
function initAdminAvatar() {
    var adminUser = JSON.parse(localStorage.getItem('ajoUser') || '{}');
    var avatarEl  = document.getElementById('adminAvatar');
    if (!avatarEl) return;

    var initials = ((adminUser.firstName || '').charAt(0) +
                    (adminUser.lastName  || '').charAt(0)).toUpperCase() || 'A';
    avatarEl.textContent = initials;
}

// ── Sidebar toggle (with overlay support) ───────────────────
var menuBtn = document.getElementById('menuBtn');
var sidebar  = document.getElementById('sidebar');
var overlay  = document.getElementById('sidebarOverlay');

if (menuBtn && sidebar) {
    // Restore persisted collapsed state on desktop
    if (window.innerWidth > 992 && localStorage.getItem('ajoSidebarCollapsed') === 'true') {
        sidebar.classList.add('collapsed');
    }

    menuBtn.addEventListener('click', function () {
        if (window.innerWidth <= 992) {
            // Mobile: slide in / out with overlay
            var open = sidebar.classList.toggle('show');
            if (overlay) overlay.classList.toggle('show', open);
        } else {
            // Desktop: toggle icon-only collapsed mode
            var isCollapsed = sidebar.classList.toggle('collapsed');
            localStorage.setItem('ajoSidebarCollapsed', isCollapsed);
        }
    });
}

// ── Logout ───────────────────────────────────────────────────
document.querySelectorAll('[data-logout]').forEach(function (btn) {
    btn.addEventListener('click', function () {
        localStorage.removeItem('isLoggedIn');
        window.location.replace('adminlogin.html');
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
    var container = document.getElementById('recentContribsBody');
    if (!container) return;

    var all    = getAllContributions();
    var recent = all.slice(0, 6);

    if (!recent.length) {
        container.innerHTML = '<p class="text-center text-muted py-3" style="font-size:13px;">No contributions yet.</p>';
        return;
    }

    container.innerHTML = recent.map(function (e) {
        var isIn   = e.type === 'contribute';
        var cls    = isIn ? 'in' : 'out';
        var icon   = isIn ? 'fa-arrow-down' : 'fa-arrow-up';
        var sign   = isIn ? '+' : '−';
        var name   = e.memberName || e.email || '—';
        var initials = name.split(' ').slice(0,2).map(function(w){return w[0]||'';}).join('').toUpperCase() || '?';
        return '<div class="contrib-row">' +
            '<div class="contrib-avatar ' + cls + '"><i class="fa-solid ' + icon + '"></i></div>' +
            '<div class="contrib-info">' +
                '<strong>' + name + '</strong>' +
                '<small>' + fmtDate(e.date) + ' &nbsp;·&nbsp; ' + (isIn ? 'Contribution' : 'Withdrawal') + '</small>' +
            '</div>' +
            '<span class="contrib-amount ' + cls + '">' + sign + fmtMoney(e.amount) + '</span>' +
        '</div>';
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
        return '<div class="pending-item">' +
            '<div class="pending-dot"></div>' +
            '<div class="pending-info">' +
                '<strong>' + (p.memberName || p.email) + '</strong>' +
                '<span>' + (p.payment || 'Scheduled Payment') + ' &nbsp;·&nbsp; Due ' + fmtDate(p.date) + '</span>' +
            '</div>' +
            '<span class="pending-amt">' + fmtMoney(p.amount) + '</span>' +
        '</div>';
    }).join('');
}

// ── Recently joined members ───────────────────────────────────
function loadRecentMembers() {
    var tbody = document.getElementById('recentMembersBody');
    if (!tbody) return;

    var accounts = getAccounts();
    var recent = accounts
        .slice()
        .sort(function (a, b) { return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); })
        .slice(0, 5);

    if (!recent.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No members registered yet.</td></tr>';
        return;
    }

    tbody.innerHTML = recent.map(function (acc) {
        var data     = getMemberContribData(acc.email);
        var balance  = Math.max(0, calcBalance(data));
        var isActive = data.history && data.history.length > 0;
        var initials = (acc.name || acc.email || '?').split(' ').slice(0,2).map(function(w){return w[0]||'';}).join('').toUpperCase();
        var badge    = isActive
            ? '<span class="badge-active">Active</span>'
            : '<span class="badge-inactive">Inactive</span>';

        return '<tr>' +
            '<td>' +
                '<div style="display:flex;align-items:center;gap:10px;">' +
                    '<div class="member-initials">' + initials + '</div>' +
                    '<div>' +
                        '<strong style="font-size:13px;font-weight:600;display:block;">' + (acc.name || '—') + '</strong>' +
                        '<small style="font-size:11.5px;color:var(--muted);">' + (acc.email || '') + '</small>' +
                    '</div>' +
                '</div>' +
            '</td>' +
            '<td><span class="m-id">' + fmtMemberId(acc.memberId) + '</span></td>' +
            '<td style="font-size:12.5px;color:var(--muted);">' + (acc.memberSince || fmtDate(acc.createdAt) || '—') + '</td>' +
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
document.addEventListener('DOMContentLoaded', async function () {
    await ensureAdminDataLoaded();

    loadStats();
    loadRecentContribs();
    loadPendingPayments();
    loadRecentMembers();

    // Avatar + welcome (dashboard-specific)
    initAdminAvatar();

    window.addEventListener('adminDataChanged', function () {
        loadStats();
        loadRecentContribs();
        loadPendingPayments();
        loadRecentMembers();
    });

    var adminUser = JSON.parse(localStorage.getItem('ajoUser') || '{}');
    var welcomeEl = document.getElementById('welcomeMsg');
    if (welcomeEl && adminUser.firstName) {
        welcomeEl.textContent = 'Welcome back, ' + adminUser.firstName + ' 👋';
    }

    // ── Periodic deadline checker (every 60 seconds) ──────────
    // loadPendingPayments already filters Expired — the interval
    // triggers a re-fetch and re-render to catch newly expired items.
    setInterval(function () {
        ensureAdminDataLoaded(true).then(function () {
            loadStats();
            loadPendingPayments();
        }).catch(function () {});
    }, 60 * 1000);
});

// ── Generic DOMContentLoaded for non-dashboard pages ─────────
// Handles avatar + logout + dark mode on every page that
// includes dashboard.js but is NOT the dashboard itself.
document.addEventListener('DOMContentLoaded', function () {
    initAdminAvatar();
});
