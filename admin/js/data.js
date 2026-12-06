/* ============================================================
   AJO SAVE — ADMIN DATA LAYER  (admin/js/data.js)
   All admin pages include this file first.
   Provides a single source of truth by fetching from
   the REST API (db.json via server.js) and exposing
   helper functions used by every admin page.
   ============================================================ */

// ── Admin auth guard ─────────────────────────────────────────
(function () {
    var page = window.location.pathname.split('/').pop();
    if (page !== 'adminlogin.html' && page !== 'adminregister.html' && page !== '') {
        if (localStorage.getItem('isLoggedIn') !== 'true') {
            window.location.replace('adminlogin.html');
        }
    }
})();

var __adminApiBase  = 'http://localhost:3000';
var __adminApiCache = { members: [], contributions: [], payments: [] };
// Single in-flight promise — prevents duplicate concurrent fetches.
// Set to null only when we explicitly want a full re-fetch.
var __adminApiLoading = null;

function getApiBase() {
    return window.__ADMIN_API_BASE || __adminApiBase;
}

function getLocalAccounts() {
    try {
        var all = JSON.parse(localStorage.getItem('accounts')) || [];
        // Strip dummy placeholder accounts
        return all.filter(function (a) {
            var email = (a.email || '').toLowerCase().trim();
            return email && !email.endsWith('@example.com');
        });
    } catch (e) { return []; }
}

// ── Normalizers ──────────────────────────────────────────────
// These run AFTER all three API responses have been received so
// that findMemberByRef can resolve names correctly.

function normalizeMembers(raw) {
    var items = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.data) ? raw.data : []);
    // Strip dummy/placeholder members that were seeded with @example.com emails
    items = items.filter(function (item) {
        var email = (item.email || '').toLowerCase().trim();
        return email && !email.endsWith('@example.com');
    });
    return items.map(function (item, index) {
        var idValue = item.id || item.memberId || ('member-' + (index + 1));
        var email   = item.email ||
                      (item.username ? item.username + '@example.com'
                                     : 'member' + (index + 1) + '@example.com');
        return {
            id:          idValue,
            email:       email,
            name:        item.name        || 'Unnamed Member',
            phone:       item.phone       || '',
            role:        item.role        || 'Savings Member',
            memberId:    item.memberId    || idValue,
            memberSince: item.memberSince || item.joined || item.createdAt || '',
            createdAt:   item.createdAt   || item.joined || new Date().toISOString(),
            avatar:      item.avatar      || '',
            status:      item.status      || 'active',
            password:    item.password    || ''
        };
    });
}

/**
 * Resolve a memberId or email reference to a cached member.
 * Called ONLY after __adminApiCache.members has been populated.
 */
function findMemberByRef(ref) {
    if (!ref) return null;
    var id = String(ref).trim().toLowerCase();
    return (__adminApiCache.members || []).find(function (m) {
        return String(m.memberId || '').toLowerCase() === id ||
               String(m.id       || '').toLowerCase() === id ||
               String(m.email    || '').toLowerCase() === id;
    }) || null;
}

function normalizeContributions(raw) {
    var items = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.data) ? raw.data : []);
    return items.map(function (entry) {
        // Prefer email stored directly on entry, fall back to member lookup
        var email = (entry.email || '').toLowerCase().trim();
        var memberName = entry.memberName || '';

        if (!email || !memberName) {
            var member = findMemberByRef(entry.memberId || entry.email);
            if (member) {
                email      = email      || member.email;
                memberName = memberName || member.name;
            }
        }

        // Accept 'contribute', 'savings', anything non-withdraw as a contribution
        var rawType = String(entry.type || '').toLowerCase();
        var type = rawType === 'withdraw' ? 'withdraw' : 'contribute';

        return {
            id:          String(entry.id || ('C-' + Math.random().toString(36).slice(2))),
            type:        type,
            amount:      Number(entry.amount || 0),
            note:        entry.note || entry.description || '',
            date:        entry.date || entry.createdAt || new Date().toISOString(),
            balanceAfter:Number(entry.balanceAfter || 0),
            email:       email,
            memberName:  memberName || email || 'Unknown Member',
            memberId:    String(entry.memberId || '')
        };
    });
}

function normalizePayments(raw) {
    var items = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.data) ? raw.data : []);
    return items.map(function (entry) {
        var email = (entry.email || '').toLowerCase().trim();
        var memberName = entry.memberName || '';

        if (!email || !memberName) {
            var member = findMemberByRef(entry.memberId || entry.email);
            if (member) {
                email      = email      || member.email;
                memberName = memberName || member.name;
            }
        }

        var status = String(entry.status || '').toLowerCase();
        var uiStatus = 'Upcoming';
        if (status === 'paid' || status === 'completed' || status === 'complete') uiStatus = 'Paid';
        else if (status === 'pending') uiStatus = 'Pending';
        else if (status === 'expired') uiStatus = 'Expired';

        return {
            id:             String(entry.id || ('P-' + Math.random().toString(36).slice(2))),
            email:          email,
            memberName:     memberName || email || 'Unknown Member',
            memberId:       String(entry.memberId || ''),
            payment:        entry.payment || entry.description || 'Scheduled payment',
            amount:         Number(entry.amount || 0),
            date:           entry.date || entry.dueDate || entry.createdAt || new Date().toISOString(),
            status:         uiStatus,
            frequency:      entry.frequency     || '',
            note:           entry.note          || '',
            paymentMethod:  entry.paymentMethod || '',
            cardType:       entry.cardType      || '',
            cardLast:       entry.cardLast      || '',
            paidAt:         entry.paidAt        || '',
            // Deadline management fields — always pass through
            deadline:       entry.deadline      || '',
            planId:         entry.planId        || '',
            planName:       entry.planName      || '',
            expiredAt:      entry.expiredAt     || '',
            _planGenerated: entry._planGenerated || false
        };
    });
}

// ── Main data loader ─────────────────────────────────────────
/**
 * Fetches members, users, contributions, and payments from the API.
 * Uses a single shared promise so concurrent callers all wait on the
 * same in-flight request instead of each spawning a new one.
 *
 * Pass force=true to bypass the shared promise and always re-fetch
 * (used by manual refresh actions and the focus/pageshow handlers).
 */
async function ensureAdminDataLoaded(force) {
    if (!force && __adminApiLoading) return __adminApiLoading;

    __adminApiLoading = (async function () {
        try {
            // Fetch all four collections in parallel
            var [membersResp, usersResp, contributionsResp, paymentsResp] = await Promise.all([
                fetch(getApiBase() + '/members?_per_page=1000')
                    .then(function (r) { return r.ok ? r.json() : Promise.reject('members'); }),
                fetch(getApiBase() + '/users')
                    .then(function (r) { return r.ok ? r.json() : Promise.reject('users'); }),
                fetch(getApiBase() + '/contributions?_per_page=10000')
                    .then(function (r) { return r.ok ? r.json() : Promise.reject('contributions'); }),
                fetch(getApiBase() + '/payments?_per_page=10000')
                    .then(function (r) { return r.ok ? r.json() : Promise.reject('payments'); })
            ]);

            var usersArr   = Array.isArray(usersResp)   ? usersResp   : (usersResp   && Array.isArray(usersResp.data)   ? usersResp.data   : []);
            var membersArr = Array.isArray(membersResp) ? membersResp : (membersResp && Array.isArray(membersResp.data) ? membersResp.data : []);

            // Build email → user map for O(1) enrichment
            var userByEmail = {};
            usersArr.forEach(function (u) {
                if (u.email && u.role !== 'admin') {
                    userByEmail[u.email.toLowerCase()] = u;
                }
            });

            // Enrich each member row with rich user-profile fields
            var enrichedMembers = membersArr.map(function (m) {
                var user = userByEmail[(m.email || '').toLowerCase()] || {};
                return Object.assign({}, m, {
                    phone:       user.phone       || m.phone       || '',
                    avatar:      user.avatar      || m.avatar      || '',
                    memberId:    user.memberId    || m.memberId    || m.id || '',
                    memberSince: user.memberSince || m.memberSince || m.joined || '',
                    role:        user.role        || m.role        || 'Savings Member',
                    group:       user.group       || m.group       || 'AJO Savings Group',
                    createdAt:   user.createdAt   || m.createdAt   || m.joined || '',
                    joined:      m.joined         || user.memberSince || ''
                });
            });

            // Add users that have no matching members row yet
            usersArr.forEach(function (u) {
                if (!u.email || u.role === 'admin') return;
                var emailKey = u.email.toLowerCase();
                var alreadyIn = enrichedMembers.some(function (m) {
                    return (m.email || '').toLowerCase() === emailKey;
                });
                if (!alreadyIn) {
                    enrichedMembers.push({
                        id:          u.id,
                        email:       u.email,
                        name:        u.name || '',
                        phone:       u.phone        || '',
                        avatar:      u.avatar       || '',
                        memberId:    u.memberId     || u.id || '',
                        memberSince: u.memberSince  || '',
                        role:        u.role         || 'Savings Member',
                        group:       u.group        || 'AJO Savings Group',
                        createdAt:   u.createdAt    || '',
                        joined:      u.memberSince  || u.createdAt || '',
                        status:      'active'
                    });
                }
            });

            // Populate members cache FIRST so normalizers can resolve names
            __adminApiCache.members = normalizeMembers(enrichedMembers);

            // NOW normalize contributions and payments (findMemberByRef works now)
            __adminApiCache.contributions = normalizeContributions(contributionsResp);
            __adminApiCache.payments      = normalizePayments(paymentsResp);

            // Mirror into localStorage so offline fallbacks and getRawAccounts() work
            localStorage.setItem('accounts', JSON.stringify(__adminApiCache.members));

            window.dispatchEvent(new CustomEvent('adminApiDataLoaded'));
        } catch (err) {
            console.warn('[admin] API fetch failed, using localStorage fallback.', err);
            __adminApiCache.members       = normalizeMembers(getLocalAccounts());
            __adminApiCache.contributions = [];
            __adminApiCache.payments      = [];
            window.dispatchEvent(new CustomEvent('adminApiDataLoaded'));
        }

        // Clear the shared promise so the NEXT explicit force-reload works
        __adminApiLoading = null;
    })();

    return __adminApiLoading;
}

window.ensureAdminDataLoaded = ensureAdminDataLoaded;

// ── Change notification helpers ───────────────────────────────
function notifyAdminDataChanged() {
    try { localStorage.setItem('adminContributionUpdated', String(Date.now())); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('adminDataChanged')); } catch (e) {}
}
window.notifyAdminDataChanged = notifyAdminDataChanged;

// Re-fetch on data-changed event (triggered by admin actions like approve payment)
window.addEventListener('adminDataChanged', function () {
    ensureAdminDataLoaded(true).catch(function () {});
});

// Re-fetch when window regains focus or the page is shown (e.g. navigating back)
window.addEventListener('focus',    function () { ensureAdminDataLoaded(true).catch(function () {}); });
window.addEventListener('pageshow', function () { ensureAdminDataLoaded(true).catch(function () {}); });

// Re-fetch when another tab updates shared localStorage keys
window.addEventListener('storage', function (event) {
    var watched = ['accounts', 'user', 'adminContributionUpdated'];
    var isContrib = event.key && event.key.indexOf('contribData') === 0;
    if (!event.key || watched.indexOf(event.key) !== -1 || isContrib) {
        ensureAdminDataLoaded(true).catch(function () {});
    }
});

// ── Key helpers ──────────────────────────────────────────────
/**
 * Build the per-user localStorage key used by the member app.
 * e.g. userKey('contribData', 'john@example.com') → 'contribData_john@example.com'
 */
function userKey(base, email) {
    var e = (email || '').toLowerCase().trim();
    return e ? base + '_' + e : base;
}

// ── Member account helpers ───────────────────────────────────
/** Returns all member accounts (no passwords). Uses API cache, falls back to localStorage. */
function getAccounts() {
    var raw = (__adminApiCache.members && __adminApiCache.members.length)
        ? __adminApiCache.members
        : getLocalAccounts();
    return raw.map(function (a) {
        var copy = Object.assign({}, a);
        delete copy.password;
        return copy;
    });
}

/** Save accounts[] back (used by member CRUD). Does NOT strip passwords. */
function saveAccounts(arr) {
    localStorage.setItem('accounts', JSON.stringify(arr));
    __adminApiCache.members = normalizeMembers(arr);
    return arr;
}

/** Get raw accounts including password — only for internal CRUD edits. */
function getRawAccounts() {
    try { return JSON.parse(localStorage.getItem('accounts')) || []; } catch (e) { return []; }
}

/** Display a memberId without the timestamp suffix (e.g. AJO-001-1234 → AJO-001). */
function fmtMemberId(raw) {
    if (!raw) return '—';
    var parts = String(raw).split('-');
    // AJO-001 style (2 segments) or AJO-001-timestamp (3 segments) → keep first two
    if (parts.length >= 2 && parts[0].length <= 4) return parts.slice(0, 2).join('-');
    return parts[0]; // numeric id fallback
}

// ── Contribution helpers ─────────────────────────────────────
/**
 * Returns all contribution history entries across ALL members (newest first).
 * Primary source: API cache (__adminApiCache.contributions).
 * Secondary source: per-user localStorage keys (for offline / unsynced data).
 */
function getAllContributions() {
    var result  = [];
    var seen    = new Set();

    // 1. API entries (already normalized, have email + memberName)
    (__adminApiCache.contributions || []).forEach(function (entry) {
        result.push(entry);
        if (entry.id) seen.add(String(entry.id));
    });

    // 2. localStorage fallback — catches any entry not yet synced to server
    var accounts = getAccounts();
    accounts.forEach(function (acc) {
        var data = { goal: 0, history: [] };
        try {
            data = JSON.parse(localStorage.getItem(userKey('contribData', acc.email))) || data;
        } catch (e) {}

        (data.history || []).forEach(function (entry) {
            if (entry.id && seen.has(String(entry.id))) return; // already in list
            var entryType = String(entry.type || '').toLowerCase();
            // Preserve 'interest' type; everything else that isn't 'withdraw' is 'contribute'
            var normType = entryType === 'withdraw' ? 'withdraw'
                         : entryType === 'interest' ? 'interest'
                         : 'contribute';
            result.push(Object.assign({}, entry, {
                email:      acc.email,
                memberName: acc.name || acc.email,
                type:       normType
            }));
            if (entry.id) seen.add(String(entry.id));
        });
    });

    result.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    return result;
}

/**
 * Returns contribData (goal + history) for one member.
 * Reads from the admin-side localStorage (mirrors user data when on same browser)
 * and supplements with API contributions when localStorage is empty.
 */
function getMemberContribData(email) {
    var localData = { goal: 0, history: [] };
    try {
        localData = JSON.parse(localStorage.getItem(userKey('contribData', email))) || localData;
    } catch (e) {}

    // If admin has no localStorage data for this user (different browser / tab),
    // reconstruct a synthetic contribData from the API contributions cache.
    if (!localData.history || !localData.history.length) {
        var emailLower = (email || '').toLowerCase();
        var apiEntries = (__adminApiCache.contributions || []).filter(function (c) {
            return (c.email || '').toLowerCase() === emailLower;
        });
        if (apiEntries.length) {
            return { goal: 0, history: apiEntries };
        }
    }

    return localData;
}

/** Save contribData for one member (used by admin contribution recorder). */
function saveMemberContribData(email, data) {
    localStorage.setItem(userKey('contribData', email), JSON.stringify(data));
}

// =========================================
// INTEREST MILESTONE HELPER (shared admin)
// Every ₦5,000 of gross contributions earns
// 0.1% (₦5) interest, tracked via
// data.interestBandsAwarded so it's never
// double-awarded. Used by payment.js and
// contributions.js.
// Returns count of new interest entries added.
// =========================================
var _ADMIN_INTEREST_BAND = 5000;
var _ADMIN_INTEREST_RATE = 0.001; // 0.1% per band

function applyMemberInterestMilestones(contribData) {
    var history = Array.isArray(contribData.history) ? contribData.history : [];

    // Gross contributions only
    var grossContrib = history
        .filter(function (e) { return e.type === 'contribute'; })
        .reduce(function (s, e) { return s + Number(e.amount || 0); }, 0);

    var bandsEarned         = Math.floor(grossContrib / _ADMIN_INTEREST_BAND);
    var bandsAlreadyAwarded = typeof contribData.interestBandsAwarded === 'number'
        ? contribData.interestBandsAwarded : 0;
    var newBands = bandsEarned - bandsAlreadyAwarded;

    if (newBands <= 0) return 0;

    // ONE consolidated entry for all new bands
    var totalInterest       = Math.round(grossContrib * _ADMIN_INTEREST_RATE);
    var alreadyPaidInterest = Math.round((bandsAlreadyAwarded * _ADMIN_INTEREST_BAND) * _ADMIN_INTEREST_RATE);
    var newInterestAmount   = totalInterest - alreadyPaidInterest;

    if (newInterestAmount <= 0) {
        contribData.interestBandsAwarded = bandsEarned;
        return 0;
    }

    var runningBal = history.reduce(function (b, e) {
        return e.type === 'withdraw'
            ? b - Number(e.amount || 0)
            : b + Number(e.amount || 0);
    }, 0);

    history.push({
        id:           'INT-ADM-' + Date.now(),
        type:         'interest',
        amount:       newInterestAmount,
        note:         '0.1% interest on ₦' + grossContrib.toLocaleString('en-NG') + ' saved',
        date:         new Date().toISOString(),
        balanceAfter: runningBal + newInterestAmount,
        bandsAwarded: newBands
    });

    contribData.interestBandsAwarded = bandsEarned;
    contribData.walletBalance = runningBal + newInterestAmount;
    return 1; // one entry added
}

/** Calculate current net balance from a contribData object. */
function calcBalance(data) {
    return (data.history || []).reduce(function (bal, e) {
        var type = String(e.type || '').toLowerCase();
        return type === 'withdraw' ? bal - Number(e.amount || 0)
                                   : bal + Number(e.amount || 0);
    }, 0);
}

// ── Payment helpers ──────────────────────────────────────────
/**
 * Returns all scheduled payments across ALL members (newest first).
 * Primary source: API cache. Secondary: per-user localStorage.
 */
function getAllPayments() {
    var result = [];
    var seen   = new Set();

    // 1. API entries
    (__adminApiCache.payments || []).forEach(function (entry) {
        result.push(entry);
        if (entry.id) seen.add(String(entry.id));
    });

    // 2. localStorage fallback
    var accounts = getAccounts();
    accounts.forEach(function (acc) {
        var payments = [];
        try {
            payments = JSON.parse(localStorage.getItem(userKey('scheduledPayments', acc.email))) || [];
        } catch (e) {}

        payments.forEach(function (p) {
            if (p.id && seen.has(String(p.id))) return;
            result.push(Object.assign({}, p, {
                email:      acc.email,
                memberName: acc.name || acc.email
                // Note: deadline/planId/planName/expiredAt/_planGenerated are preserved
                // by Object.assign — no need to list them explicitly
            }));
            if (p.id) seen.add(String(p.id));
        });
    });

    result.sort(function (a, b) {
        return new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0);
    });
    return result;
}

/** Save updated scheduledPayments for one member (admin side). */
function saveMemberPayments(email, paymentsArr) {
    localStorage.setItem(userKey('scheduledPayments', email), JSON.stringify(paymentsArr));
}

/** Get scheduledPayments for a single member. */
function getMemberPayments(email) {
    var emailLower = (email || '').toLowerCase();

    // Try localStorage first (same-browser scenario)
    var local = [];
    try {
        local = JSON.parse(localStorage.getItem(userKey('scheduledPayments', email))) || [];
    } catch (e) {}

    if (local.length) return local;

    // Fall back to API cache entries for this user
    return (__adminApiCache.payments || []).filter(function (p) {
        return (p.email || '').toLowerCase() === emailLower;
    });
}

// ── Aggregate stat helpers ────────────────────────────────────
/** Total savings balance across all members (sum of positive balances). */
function getTotalSavings() {
    return getAccounts().reduce(function (sum, acc) {
        return sum + Math.max(0, calcBalance(getMemberContribData(acc.email)));
    }, 0);
}

/** Total amount contributed (all 'contribute' type entries) across all members. */
function getTotalContributions() {
    return getAllContributions()
        .filter(function (e) { return e.type === 'contribute'; })
        .reduce(function (s, e) { return s + Number(e.amount || 0); }, 0);
}

/** All payments with status === 'Pending'. */
function getPendingWithdrawals() {
    return getAllPayments().filter(function (p) { return p.status === 'Pending'; });
}

/** Count members by activity (has at least one contribution history entry). */
function getMemberStats() {
    var accounts = getAccounts();
    var active   = 0;
    var inactive = 0;
    var emailLower;

    accounts.forEach(function (acc) {
        emailLower = (acc.email || '').toLowerCase();

        // Check localStorage first, then API cache
        var data = getMemberContribData(acc.email);
        var hasLocalHistory = data.history && data.history.length > 0;

        var hasApiHistory = !hasLocalHistory && (__adminApiCache.contributions || []).some(function (c) {
            return (c.email || '').toLowerCase() === emailLower;
        });

        if (hasLocalHistory || hasApiHistory) active++;
        else inactive++;
    });

    return { total: accounts.length, active: active, inactive: inactive };
}

// ── Admin records ─────────────────────────────────────────────
function getAdminRecords() {
    try { return JSON.parse(localStorage.getItem('adminRecords')) || []; } catch (e) { return []; }
}
function saveAdminRecords(arr) {
    localStorage.setItem('adminRecords', JSON.stringify(arr));
}

// ── Date / money formatters ───────────────────────────────────
function fmtDate(isoOrStr) {
    if (!isoOrStr) return '—';
    var d = new Date(isoOrStr);
    if (isNaN(d)) return String(isoOrStr);
    var dd   = String(d.getDate()).padStart(2, '0');
    var mm   = String(d.getMonth() + 1).padStart(2, '0');
    var yyyy = d.getFullYear();
    return dd + '/' + mm + '/' + yyyy;
}

function fmtDateTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d)) return String(iso);
    var dd   = String(d.getDate()).padStart(2, '0');
    var mm   = String(d.getMonth() + 1).padStart(2, '0');
    var yyyy = d.getFullYear();
    var hh   = String(d.getHours()).padStart(2, '0');
    var min  = String(d.getMinutes()).padStart(2, '0');
    return dd + '/' + mm + '/' + yyyy + ' ' + hh + ':' + min;
}

function fmtMoney(n) {
    return '₦' + Number(n || 0).toLocaleString('en-NG');
}

// ── Toast helper ─────────────────────────────────────────────
function adminToast(message, type) {
    type = type || 'success';
    var colours = { success: '#059669', error: '#dc2626', warning: '#d97706' };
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

    box.querySelector('#adminConfirmYes').onclick = function () { overlay.remove(); onYes(); };
    box.querySelector('#adminConfirmNo').onclick  = function () { overlay.remove(); };
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
}
