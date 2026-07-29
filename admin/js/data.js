/* ============================================================
   AJO SAVE — ADMIN DATA LAYER  (admin/js/data.js)
   All admin pages include this file first.
   It provides a single source of truth for reading
   member-app data and the admin's own records.
   ============================================================ */

// ── Admin auth guard ─────────────────────────────────────────
(function () {
    var page = window.location.pathname.split('/').pop();
    if (page !== 'index.html' && page !== 'register.html' && page !== '') {
        if (localStorage.getItem('isLoggedIn') !== 'true') {
            window.location.replace('index.html');
        }
    }
})();


// ── Key helpers ──────────────────────────────────────────────

/**
 * Build the per-user localStorage key used by the member app.
 * e.g. userKey('contribData', 'john@example.com') → 'contribData_john@example.com'
 */
function userKey(base, email) {
    var e = (email || '').toLowerCase().trim();
    return e ? base + '_' + e : base;
}


// ── Read all registered member accounts ──────────────────────

/**
 * Returns the accounts[] array written by register.html.
 * Each account: { email, name, phone, memberId, memberSince, role, avatar, createdAt }
 * (password is present but stripped before returning)
 */
function getAccounts() {
    try {
        var raw = JSON.parse(localStorage.getItem('accounts')) || [];
        // Strip passwords before handing to admin pages
        return raw.map(function (a) {
            var copy = Object.assign({}, a);
            delete copy.password;
            return copy;
        });
    } catch (e) { return []; }
}

/** Save accounts[] back (used by member CRUD). Does NOT strip passwords. */
function saveAccounts(arr) {
    localStorage.setItem('accounts', JSON.stringify(arr));
}

/** Get raw accounts (with password) — only used internally for edits. */
function getRawAccounts() {
    try { return JSON.parse(localStorage.getItem('accounts')) || []; } catch (e) { return []; }
}

/** Strip the timestamp suffix from a raw memberId for display. */
function fmtMemberId(raw) {
    if (!raw) return '—';
    var parts = raw.split('-');
    return parts.slice(0, 2).join('-');
}


// ── Read contribution data for every member ───────────────────

/**
 * Returns an array of contribution history entries across ALL members,
 * each enriched with the member's name and email.
 * Entry shape: { id, type, amount, note, date, balanceAfter, email, memberName }
 */
function getAllContributions() {
    var accounts = getAccounts();
    var result   = [];

    accounts.forEach(function (acc) {
        var data = { goal: 0, history: [] };
        try {
            data = JSON.parse(localStorage.getItem(userKey('contribData', acc.email))) || data;
        } catch (e) {}

        (data.history || []).forEach(function (entry) {
            result.push(Object.assign({}, entry, {
                email:      acc.email,
                memberName: acc.name || acc.email
            }));
        });
    });

    // Sort newest first
    result.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    return result;
}

/**
 * Returns contribData (goal + history) for one member.
 */
function getMemberContribData(email) {
    try {
        return JSON.parse(localStorage.getItem(userKey('contribData', email))) ||
               { goal: 0, history: [] };
    } catch (e) { return { goal: 0, history: [] }; }
}

/** Save contribData for one member. */
function saveMemberContribData(email, data) {
    localStorage.setItem(userKey('contribData', email), JSON.stringify(data));
}

/** Calculate current balance from a contribData object. */
function calcBalance(data) {
    return (data.history || []).reduce(function (bal, e) {
        return e.type === 'contribute' ? bal + e.amount : bal - e.amount;
    }, 0);
}


// ── Read scheduled payments for every member ─────────────────

/**
 * Returns all scheduledPayments across ALL members,
 * each enriched with the member's name and email.
 */
function getAllPayments() {
    var accounts = getAccounts();
    var result   = [];

    accounts.forEach(function (acc) {
        var payments = [];
        try {
            payments = JSON.parse(localStorage.getItem(userKey('scheduledPayments', acc.email))) || [];
        } catch (e) {}

        payments.forEach(function (p) {
            result.push(Object.assign({}, p, {
                email:      acc.email,
                memberName: acc.name || acc.email
            }));
        });
    });

    // Sort newest due date first
    result.sort(function (a, b) {
        return new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt);
    });
    return result;
}

/**
 * Save updated scheduledPayments for one member.
 * Pass the FULL array for that member (not a single entry).
 */
function saveMemberPayments(email, paymentsArr) {
    localStorage.setItem(userKey('scheduledPayments', email), JSON.stringify(paymentsArr));
}

/**
 * Get scheduledPayments for a single member.
 */
function getMemberPayments(email) {
    try {
        return JSON.parse(localStorage.getItem(userKey('scheduledPayments', email))) || [];
    } catch (e) { return []; }
}


// ── Aggregate stat helpers ────────────────────────────────────

/** Total savings balance across all members. */
function getTotalSavings() {
    return getAccounts().reduce(function (sum, acc) {
        return sum + Math.max(0, calcBalance(getMemberContribData(acc.email)));
    }, 0);
}

/** Total contributions (all contribute entries) across all members. */
function getTotalContributions() {
    return getAllContributions()
        .filter(function (e) { return e.type === 'contribute'; })
        .reduce(function (s, e) { return s + e.amount; }, 0);
}

/** Total pending withdrawal requests (withdraw-type entries) across all members. */
function getPendingWithdrawals() {
    return getAllPayments().filter(function (p) { return p.status === 'Pending'; });
}

/** Count of members per status based on their balance vs goal. */
function getMemberStats() {
    var accounts = getAccounts();
    var active   = 0;
    var inactive = 0;
    accounts.forEach(function (acc) {
        var data = getMemberContribData(acc.email);
        if (data.history && data.history.length > 0) active++;
        else inactive++;
    });
    return { total: accounts.length, active: active, inactive: inactive };
}


// ── Admin-own records (withdrawal approvals, notes) ──────────

function getAdminRecords() {
    try { return JSON.parse(localStorage.getItem('adminRecords')) || []; } catch (e) { return []; }
}

function saveAdminRecords(arr) {
    localStorage.setItem('adminRecords', JSON.stringify(arr));
}


// ── Date formatters ───────────────────────────────────────────

function fmtDate(isoOrStr) {
    if (!isoOrStr) return '—';
    var d = new Date(isoOrStr);
    if (isNaN(d)) return isoOrStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
           ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function fmtMoney(n) {
    return '₦' + Number(n || 0).toLocaleString('en-NG');
}


// ── Toast helper ─────────────────────────────────────────────

function adminToast(message, type) {
    type = type || 'success'; // success | error | warning
    var colours = {
        success: '#059669',
        error:   '#dc2626',
        warning: '#d97706'
    };
    var el = document.createElement('div');
    el.textContent = message;
    el.style.cssText =
        'position:fixed;bottom:24px;right:24px;z-index:9999;' +
        'background:' + (colours[type] || colours.success) + ';' +
        'color:#fff;padding:12px 20px;border-radius:10px;' +
        'font-size:14px;font-weight:600;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.18);' +
        'animation:fadeUp .25s ease;';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 3000);
}

// Inject keyframe once
(function () {
    if (document.getElementById('adminToastStyle')) return;
    var s = document.createElement('style');
    s.id = 'adminToastStyle';
    s.textContent = '@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}';
    document.head.appendChild(s);
})();


// ── Confirm modal helper ──────────────────────────────────────

function adminConfirm(message, onYes) {
    var overlay = document.createElement('div');
    overlay.style.cssText =
        'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9998;' +
        'display:flex;align-items:center;justify-content:center;';

    var box = document.createElement('div');
    box.style.cssText =
        'background:#fff;border-radius:14px;padding:28px 28px 20px;' +
        'max-width:360px;width:90%;box-shadow:0 16px 40px rgba(0,0,0,.18);';

    box.innerHTML =
        '<p style="font-size:15px;font-weight:600;color:#172033;margin:0 0 18px;">' +
            message + '</p>' +
        '<div style="display:flex;gap:10px;justify-content:flex-end;">' +
            '<button id="adminConfirmNo"  style="padding:8px 18px;border:1.5px solid #e1e6ef;border-radius:7px;background:#fff;cursor:pointer;font-weight:600;">Cancel</button>' +
            '<button id="adminConfirmYes" style="padding:8px 18px;border:none;border-radius:7px;background:#dc2626;color:#fff;cursor:pointer;font-weight:600;">Confirm</button>' +
        '</div>';

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    box.querySelector('#adminConfirmYes').onclick = function () {
        overlay.remove();
        onYes();
    };
    box.querySelector('#adminConfirmNo').onclick = function () { overlay.remove(); };
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
}
