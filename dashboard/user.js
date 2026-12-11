// =========================================
// UTILITY HELPERS
// =========================================

function getStoredUser() {
    try { return JSON.parse(localStorage.getItem("user")) || {}; } catch (e) { return {}; }
}

// Returns a localStorage key scoped to the current user's email.
// e.g. userKey("contribData") → "contribData_john@example.com"
// Falls back to the plain key so the page still works if somehow
// no user session exists (edge case / dev testing).
function userKey(base) {
    var u = getStoredUser();
    var email = (u.email || "").toLowerCase().trim();
    return email ? base + "_" + email : base;
}

// =========================================
// SERVER SYNC
// Pushes the current user's contribData and
// scheduledPayments to the server (db.json)
// so the admin dashboard always has live data.
// Fire-and-forget — never blocks the UI.
// =========================================

var _syncTimer = null;
function syncToServer() {
    clearTimeout(_syncTimer);
    _syncTimer = setTimeout(function () {
        var u = getStoredUser();
        var email = (u.email || "").toLowerCase().trim();
        if (!email) return;

        var contribData, payments;
        try { contribData = JSON.parse(localStorage.getItem(userKey("contribData"))) || { goal: 0, history: [] }; } catch (e) { contribData = { goal: 0, history: [] }; }
        try { payments    = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) { payments = []; }

        fetch("http://localhost:3000/sync-user-data", {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ email: email, contribData: contribData, payments: payments })
        }).catch(function () { /* server offline — data is safe in localStorage */ });
    }, 400); // debounce: batch rapid consecutive writes into one request
}

// =========================================
// SEQUENTIAL PAYMENT VISIBILITY
// Only show: all Paid + the single
// next unpaid payment. Upcoming ones stay
// hidden until the current one is marked
// Paid by the admin.
// =========================================

function getNextVisiblePayments() {
    var all = [];
    try { all = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

    var sorted = all.slice().sort(function (a, b) {
        return new Date(a.date + "T00:00:00") - new Date(b.date + "T00:00:00");
    });

    var paid   = sorted.filter(function (p) {
        return p.status === "Paid" || p.status === "Completed" || p.status === "completed";
    });
    var expired = sorted.filter(function (p) {
        return p.status === "Expired" || p.status === "expired";
    });
    var unpaid = sorted.filter(function (p) {
        var s = p.status || "";
        return s !== "Paid" && s !== "Completed" && s !== "completed" &&
               s !== "Expired" && s !== "expired";
    });

    var current = unpaid.length ? [unpaid[0]] : [];
    // Return: next unpaid first, then paid (newest-first), then expired (dimmed)
    return current.concat(paid.slice().reverse()).concat(expired.slice().reverse());
}

function getInitials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "AO";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatUserDate(value) {
    if (!value) return "Not selected";
    return new Date(value + "T00:00:00").toLocaleDateString("en-GB", {
        day: "2-digit", month: "long", year: "numeric"
    });
}

function formatShortDate(value) {
    if (!value) return "Not specified";
    return new Date(value + "T00:00:00").toLocaleDateString("en-GB", {
        day: "2-digit", month: "short", year: "numeric"
    });
}

// =========================================
// OPEN TAB
// Used by inline onclick and hash routing.
// Also closes the mobile sidebar if open,
// and scrolls the content area to the top.
// =========================================

function openTab(tabId) {
    // Find the sidebar pill button for this tab
    const tabButton = document.querySelector('[data-bs-target="#' + tabId + '"]');
    if (!tabButton) return;

    // Activate the Bootstrap pill tab
    new bootstrap.Tab(tabButton).show();

    // Sync bottom navbar active state
    document.querySelectorAll(".bottom-nav-item").forEach(function (btn) {
        btn.classList.toggle("active", btn.dataset.tab === tabId);
    });

    // Scroll main content back to top smoothly
    const main = document.querySelector(".dashboard-main");
    if (main) main.scrollTo({ top: 0, behavior: "smooth" });
    window.scrollTo({ top: 0, behavior: "smooth" });
}

// =========================================
// TABLE SEARCH
// =========================================

function setupTableSearch(searchInputId, tableId) {
    const searchInput = document.getElementById(searchInputId);
    const table       = document.getElementById(tableId);
    if (!searchInput || !table) return;

    const tbody = table.querySelector("tbody");

    searchInput.addEventListener("input", function () {
        const term = this.value.toLowerCase().trim();
        let visible = 0;

        tbody.querySelectorAll("tr:not(.no-search-results)").forEach(function (row) {
            const match = row.textContent.toLowerCase().includes(term);
            row.style.display = match ? "" : "none";
            if (match) visible++;
        });

        const existing = tbody.querySelector(".no-search-results");
        if (existing) existing.remove();

        if (visible === 0) {
            const colCount = table.querySelectorAll("thead th").length || 4;
            const noRow = document.createElement("tr");
            noRow.className = "no-search-results";
            noRow.innerHTML = `<td colspan="${colCount}" class="text-center py-4">
                <i class="bi bi-search fs-4 d-block mb-2"></i>
                No matching records found.
            </td>`;
            tbody.appendChild(noRow);
        }
    });
}

// =========================================
// LOAD USER INTO DASHBOARD
// =========================================

function loadDashboardUser() {
    const user      = getStoredUser();
    const name      = user.name || user.fullName || "Akin John Ojo";
    const initials  = getInitials(name);
    const nameParts = name.trim().split(/\s+/);
    const firstName = nameParts[0] || name;

    // Name display
    const dashboardUserName = document.getElementById("dashboardUserName");
    if (dashboardUserName) dashboardUserName.textContent = name;

    // Welcome message
    const welcomeMessage = document.getElementById("welcomeMessage");
    if (welcomeMessage) {
        welcomeMessage.textContent = `Welcome back, ${firstName}! Here's an overview of your savings.`;
    }

    // Avatars — show image if stored, otherwise initials
    ["mobileUserAvatar", "mobileHeaderAvatar"].forEach(function (id) {
        const el = document.getElementById(id);
        if (!el) return;
        if (user.avatar || user.image) {
            el.innerHTML = `<img src="${user.avatar || user.image}" alt="${name}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
        } else {
            el.textContent = initials;
        }
    });

    // Mobile header name
    const mobileHeaderName = document.getElementById("mobileHeaderName");
    if (mobileHeaderName) mobileHeaderName.textContent = firstName;

    // Header profile strong tag
    const profileStrong = document.querySelector(".user-profile strong");
    if (profileStrong) profileStrong.textContent = name;
}

// =========================================
// LOAD PAYMENT SCHEDULE TABLE
// =========================================

function loadPaymentScheduleTable() {
    const tbody = document.getElementById("paymentScheduleTableBody");
    if (!tbody) return;

    // Show completed + next unpaid + all expired (so user can see what was cleared)
    let payments = getNextVisiblePayments();

    tbody.innerHTML = "";

    // ---- Dynamic column header based on frequency of first payment ----
    const thead = document.querySelector("#schedule table thead tr");
    if (thead) {
        // Detect dominant frequency across all payments
        const freqCounts = {};
        payments.forEach(function (p) {
            var f = p.frequency || "";
            freqCounts[f] = (freqCounts[f] || 0) + 1;
        });
        var dominantFreq = "";
        var maxCount = 0;
        Object.keys(freqCounts).forEach(function (f) {
            if (freqCounts[f] > maxCount) { maxCount = freqCounts[f]; dominantFreq = f; }
        });

        var periodLabel = "Period";
        if (dominantFreq === "Daily")            periodLabel = "Day";
        else if (dominantFreq === "Weekly")      periodLabel = "Week";
        else if (dominantFreq === "Fortnightly") periodLabel = "Fortnight";
        else if (dominantFreq === "Monthly")     periodLabel = "Month";
        else if (dominantFreq)                   periodLabel = dominantFreq;

        // Find the 3rd th (index 2 = due date/period column)
        const ths = thead.querySelectorAll("th");
        if (ths[2]) ths[2].textContent = periodLabel;
    }

    if (!payments.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">
            <i class="bi bi-calendar-x fs-3 d-block mb-2"></i>
            No scheduled payments yet.
        </td></tr>`;
        return;
    }

    payments.forEach(function (payment) {
        const status = payment.status || "Upcoming";
        const isExpired  = status === "Expired"  || status === "expired";
        const isCompleted = status === "Completed" || status === "completed" || status === "Paid" || status === "paid";
        const displayStatus = isCompleted ? "Paid" : isExpired ? "Expired" : status;
        const statusClass   = isCompleted ? "completed" : isExpired ? "expired" : status.toLowerCase();

        // Show deadline badge if payment has one
        var deadlineBadge = "";
        if (payment.deadline) {
            var dlDate   = new Date(payment.deadline + "T00:00:00");
            var dlStr    = dlDate.toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" });
            var today    = new Date(); today.setHours(0,0,0,0);
            var daysLeft = Math.round((dlDate - today) / 86400000);
            var dlColor  = daysLeft < 0 ? "#dc3545" : daysLeft <= 3 ? "#d97706" : "#6b7280";
            deadlineBadge = `<small class="d-block" style="color:${dlColor};font-size:11px;">` +
                `<i class="bi bi-clock-history me-1"></i>Closes ${dlStr}` +
                (daysLeft >= 0 ? ` (${daysLeft}d left)` : " — Closed") +
                `</small>`;
        }

        const note = payment.note
            ? `<small class="d-block text-muted">${payment.note}</small>`
            : "";

        // Show frequency label + date value
        var periodVal = formatUserDate(payment.date);
        if (payment.frequency === "Daily") {
            periodVal = new Date(payment.date + "T00:00:00")
                .toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
        } else if (payment.frequency === "Weekly" || payment.frequency === "Fortnightly") {
            periodVal = new Date(payment.date + "T00:00:00")
                .toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "short", year: "numeric" });
        }

        const tr = document.createElement("tr");
        if (isExpired) tr.style.opacity = "0.55";
        tr.innerHTML = `
            <td><strong>${payment.payment || "Scheduled Contribution"}</strong>${note}${deadlineBadge}</td>
            <td>₦${Number(payment.amount || 0).toLocaleString("en-NG")}</td>
            <td style="font-size:13px;">${periodVal}</td>
            <td><span class="status ${statusClass}">${displayStatus}</span></td>
            <td>
                <button class="pmt-view-btn" onclick="openPaymentReceipt('${payment.id}')">
                    <i class="bi bi-eye"></i> View
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// =========================================
// LOAD MY PAYMENTS TABLE
// Only shows Pending and Completed entries
// =========================================

function loadMyPaymentsTable() {
    const tbody      = document.getElementById("myPaymentsTableBody");
    const emptyState = document.getElementById("myPaymentsEmpty");
    if (!tbody) return;

    // Only show completed + the single next unpaid payment
    const visible = getNextVisiblePayments();

    tbody.innerHTML = "";

    if (!visible.length) {
        if (emptyState) emptyState.classList.remove("d-none");
        return;
    }

    if (emptyState) emptyState.classList.add("d-none");

    visible.forEach(function (payment) {
        const status      = payment.status;
        const statusClass = (status === "Paid" || status === "Completed" || status === "completed") ? "active" : "pending";
        const displayStatus = (status === "Completed" || status === "completed") ? "Paid" : status;
        const date        = payment.paidAt
            ? formatUserDate(payment.paidAt.slice(0, 10))
            : formatUserDate(payment.date);

        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td><strong>${payment.payment || "Scheduled Contribution"}</strong></td>
            <td><small class="text-muted">${payment.id || "—"}</small></td>
            <td><strong>₦${Number(payment.amount || 0).toLocaleString("en-NG")}</strong></td>
            <td>${date}</td>
            <td><span class="status ${statusClass}">${displayStatus}</span></td>
            <td>
                <button class="pmt-view-btn" onclick="openPaymentReceipt('${payment.id}')">
                    <i class="bi bi-eye"></i> View
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// =========================================
// MAIN DOMContentLoaded
// =========================================

document.addEventListener("DOMContentLoaded", function () {

    // Populate user data
    loadDashboardUser();

    // Populate dashboard overview (stat cards, chart, recent contribs, upcoming payment)
    loadDashboardOverview();

    // Populate payment schedule tab
    loadPaymentScheduleTable();

    // Populate my payments tab
    loadMyPaymentsTable();

    // Wire up table search (payments tab only — contributions tab no longer uses a search table)
    setupTableSearch("paymentSearch", "paymentTable");

    // ===== CONTRIBUTIONS =====
    initContributions();

    // ===== REFRESH TABLES WHEN TAB IS SHOWN =====
    // Ensures data is always current when navigating back to these tabs
    document.querySelectorAll('[data-bs-toggle="pill"]').forEach(function (tabBtn) {
        tabBtn.addEventListener("shown.bs.tab", function (e) {
            const target = e.target.getAttribute("data-bs-target");
            if (target === "#schedule")      loadPaymentScheduleTable();
            if (target === "#payments")      loadMyPaymentsTable();
            if (target === "#contributions") renderContribTab();
            if (target === "#savings")       { loadMySavingsTab(); renderWalletCards(); }
            if (target === "#dashboard")     loadDashboardOverview();
        });
    });

    // ===== SIDEBAR DESKTOP TOGGLE =====
    // Collapses the sidebar to icon-only mode on desktop.
    // State is persisted in localStorage so it survives page reloads.
    const sidebar       = document.getElementById("dashboardSidebar");
    const toggleBtn     = document.getElementById("sidebarToggleBtn");
    const menuButton    = document.getElementById("dashboardMenuBtn");
    const overlay       = document.getElementById("sidebarOverlay");

    // Restore collapsed state from last session
    if (sidebar && localStorage.getItem("sidebarCollapsed") === "true") {
        sidebar.classList.add("collapsed");
    }

    if (toggleBtn && sidebar) {
        toggleBtn.addEventListener("click", function () {
            const isCollapsed = sidebar.classList.toggle("collapsed");
            localStorage.setItem("sidebarCollapsed", isCollapsed);
        });
    }

    // ===== SIDEBAR NAV LINK CLICKS =====
    // Each pill button already has data-bs-toggle="pill" so Bootstrap
    // handles the tab switch — we just need to keep the bottom navbar
    // in sync and scroll the page to the top.
    document.querySelectorAll(".dashboard-tabs .nav-link[data-bs-target]").forEach(function (link) {
        link.addEventListener("click", function () {
            const tabId = (link.getAttribute("data-bs-target") || "").replace("#", "");

            // Sync bottom navbar
            if (tabId) {
                document.querySelectorAll(".bottom-nav-item").forEach(function (btn) {
                    btn.classList.toggle("active", btn.dataset.tab === tabId);
                });
            }

            // Scroll to top
            const main = document.querySelector(".dashboard-main");
            if (main) main.scrollTo({ top: 0, behavior: "smooth" });
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    });

    // ===== BOTTOM NAVBAR =====
    // Wires every bottom-nav-item to the matching Bootstrap pill tab.
    // On mobile the sidebar is display:none, so we cannot call .show() on
    // a hidden button. Instead we activate the tab-pane directly via its ID.
    document.querySelectorAll(".bottom-nav-item").forEach(function (btn) {
        btn.addEventListener("click", function () {
            const tabId = btn.dataset.tab;
            if (!tabId) return;

            // Activate the tab pane — works even when the pill button is hidden
            const tabPane = document.getElementById(tabId);
            if (tabPane) {
                // Hide all sibling tab panes first
                document.querySelectorAll(".tab-pane").forEach(function (pane) {
                    pane.classList.remove("show", "active");
                });
                // Show the target pane with a small fade-in
                tabPane.classList.add("active");
                requestAnimationFrame(function () {
                    tabPane.classList.add("show");
                });

                // Also keep Bootstrap's pill state in sync (for the shown.bs.tab events)
                const tabButton = document.querySelector('[data-bs-target="#' + tabId + '"]');
                if (tabButton) {
                    document.querySelectorAll(".dashboard-tabs .nav-link").forEach(function (l) {
                        l.classList.remove("active");
                        l.setAttribute("aria-selected", "false");
                    });
                    tabButton.classList.add("active");
                    tabButton.setAttribute("aria-selected", "true");
                }

                // Fire the data-refresh callbacks manually
                if (tabId === "schedule")      loadPaymentScheduleTable();
                if (tabId === "payments")      loadMyPaymentsTable();
                if (tabId === "contributions") renderContribTab();
                if (tabId === "savings")       { loadMySavingsTab(); renderWalletCards(); }
                if (tabId === "dashboard")     loadDashboardOverview();
            }

            // Update active state across all bottom nav items
            document.querySelectorAll(".bottom-nav-item").forEach(function (b) {
                b.classList.toggle("active", b.dataset.tab === tabId);
            });

            // Scroll to top
            const main = document.querySelector(".dashboard-main");
            if (main) main.scrollTo({ top: 0, behavior: "smooth" });
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    });

    // ===== LOGOUT =====
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", function () {
            showConfirmModal(
                "Are you sure you want to log out?",
                function () {
                    localStorage.removeItem("user");
                    window.location.href = "../login.html";
                }
            );
        });
    }

    // ===== HASH-BASED TAB ROUTING =====
    const hash = window.location.hash.replace("#", "");
    if (hash) {
        setTimeout(function () {
            openTab(hash);
            // Sync bottom navbar to the hash tab
            document.querySelectorAll(".bottom-nav-item").forEach(function (btn) {
                btn.classList.toggle("active", btn.dataset.tab === hash);
            });
        }, 100);
    }

    // ===== LIVE SYNC FROM ADMIN =====
    // When the admin marks a payment as Completed/Pending from their panel,
    // they write to localStorage and set 'adminPaymentUpdated'.
    // We listen here so the user's dashboard refreshes automatically
    // without the user needing to reload the page.
    window.addEventListener("storage", function (e) {        // Admin marked a payment — refresh payment tables + dashboard overview
        if (e.key === "adminPaymentUpdated" || e.key === "adminContributionUpdated") {
            loadPaymentScheduleTable();
            loadMyPaymentsTable();
            loadDashboardOverview();
            renderContribTab();
            checkPaymentNotifications();
            renderNotifPanel();
        }
        // Admin updated the user's contribData (e.g. recorded a contribution)
        if (e.key && e.key.startsWith("contribData")) {
            // Check for new interest before re-rendering
            var d = getContribData();
            var newInt = applyInterestMilestones(d);
            if (newInt.length > 0) {
                saveContribData(d);
                var totalAwarded = newInt.reduce(function (s, entry) { return s + entry.amount; }, 0);
                showInterestToast(totalAwarded, newInt[0] ? (newInt[0].bandsAwarded || 1) : 1);
            }
            renderContribTab();
            loadDashboardOverview();
            loadMySavingsTab();
        }
        // Admin updated the user's scheduledPayments directly
        if (e.key && e.key.startsWith("scheduledPayments")) {
            checkDeadlineExpiration();
            loadPaymentScheduleTable();
            loadMyPaymentsTable();
            loadDashboardOverview();
        }
    });

    // ===== PERIODIC DEADLINE CHECKER =====
    // Runs every 60 seconds while the dashboard is open.
    // Catches deadlines that pass while the user is on the page.
    setInterval(function () {
        var expired = checkDeadlineExpiration();
        if (expired > 0) {
            checkDeadlineReminders();
            renderNotifPanel();
        }
    }, 60 * 1000);

});


// =========================================
// CONTRIBUTIONS — STORAGE HELPERS
// =========================================

function getContribData() {
    try {
        var data = JSON.parse(localStorage.getItem(userKey("contribData"))) || {
            goal: 0,
            history: []
        };
        // Always recompute walletBalance from history to stay accurate
        // (handles cases where walletBalance got out of sync due to old bugs)
        // Interest entries are credits just like contributions
        var computed = data.history.reduce(function (b, e) {
            return e.type === 'withdraw' ? b - e.amount : b + e.amount;
        }, 0);
        data.walletBalance = computed;

        if (typeof data.cycleStartBalance !== 'number') {
            data.cycleStartBalance = 0;
        }
        return data;
    } catch (e) {
        return { goal: 0, history: [], walletBalance: 0, cycleStartBalance: 0 };
    }
}

function saveContribData(data) {
    localStorage.setItem(userKey("contribData"), JSON.stringify(data));
    syncToServer();
}

// Returns the TOTAL net wallet balance (across all cycles)
// Interest entries count as credits
function getContribBalance(data) {
    return typeof data.walletBalance === 'number'
        ? data.walletBalance
        : data.history.reduce(function (bal, entry) {
            return entry.type === "withdraw"
                ? bal - entry.amount
                : bal + entry.amount;
        }, 0);
}

// Returns how much has been saved IN THE CURRENT CYCLE only
function getCycleProgress(data) {
    var wallet = getContribBalance(data);
    var start  = data.cycleStartBalance || 0;
    return Math.max(0, wallet - start);
}


// =========================================
// SAVINGS PLAN — CALCULATOR & SCHEDULER
// =========================================

// ---- Frequency → interval in days ----
function freqToDays(freq) {
    if (freq === "Daily")       return 1;
    if (freq === "Weekly")      return 7;
    if (freq === "Fortnightly") return 14;
    if (freq === "Monthly")     return null; // special: add 1 month
    return null;
}

// ---- Count total payments in a plan ----
function countPayments(durationNum, durationUnit, freq) {
    var totalDays = 0;
    if (durationUnit === "days")   totalDays = durationNum;
    if (durationUnit === "weeks")  totalDays = durationNum * 7;
    if (durationUnit === "months") totalDays = durationNum * 30.4375; // avg

    var intervalDays = freqToDays(freq);
    if (freq === "Monthly") {
        // Use actual month count
        if (durationUnit === "months") return durationNum;
        if (durationUnit === "weeks")  return Math.floor(durationNum / 4);
        if (durationUnit === "days")   return Math.floor(durationNum / 30);
        return 1;
    }
    if (!intervalDays) return 0;
    return Math.max(1, Math.floor(totalDays / intervalDays));
}

// ---- Add interval to a Date object ----
function addInterval(date, freq, n) {
    var d = new Date(date);
    if (freq === "Daily")       d.setDate(d.getDate() + n);
    else if (freq === "Weekly")      d.setDate(d.getDate() + n * 7);
    else if (freq === "Fortnightly") d.setDate(d.getDate() + n * 14);
    else if (freq === "Monthly")     d.setMonth(d.getMonth() + n);
    return d;
}

// ---- Format a Date → YYYY-MM-DD string ----
function toDateStr(d) {
    return d.getFullYear() + "-" +
        String(d.getMonth() + 1).padStart(2, "0") + "-" +
        String(d.getDate()).padStart(2, "0");
}

// =========================================
// DEADLINE CALCULATION — pure helper
// =========================================
// calculateDeadline(startYMD, durNum, unit)
//   startYMD : "YYYY-MM-DD"
//   durNum   : positive integer
//   unit     : "days" | "weeks" | "months" | "years"
// Returns    : "YYYY-MM-DD"  (never shifts timezone)
//
// Month / year arithmetic uses calendar months (handles month-end clamping):
//   Jan 31 + 1 month  = Feb 28 (not Mar 3)
//   Feb 29 2028 + 1yr = Feb 28 2029
// =========================================

function calculateDeadline(startYMD, durNum, unit) {
    if (!startYMD || !durNum || durNum <= 0) return "";

    // Parse without timezone shift
    var parts = startYMD.split("-");
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10) - 1; // 0-indexed
    var d = parseInt(parts[2], 10);

    switch (unit) {
        case "days":
            // Build a UTC midnight Date, add days, convert back
            var dt = new Date(Date.UTC(y, m, d + durNum));
            return _ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());

        case "weeks":
            var dt = new Date(Date.UTC(y, m, d + durNum * 7));
            return _ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());

        case "months": {
            var newM = m + durNum;
            var newY = y + Math.floor(newM / 12);
            newM     = newM % 12;
            // Clamp to last day of target month
            var maxDay = _daysInMonth(newY, newM);
            var newD   = Math.min(d, maxDay);
            return _ymd(newY, newM + 1, newD);
        }

        case "years": {
            var newY = y + durNum;
            var maxDay = _daysInMonth(newY, m);
            var newD   = Math.min(d, maxDay);
            return _ymd(newY, m + 1, newD);
        }

        default:
            return "";
    }
}

// Zero-pad and format as YYYY-MM-DD
function _ymd(y, m, d) {
    return y + "-" +
        String(m).padStart(2, "0") + "-" +
        String(d).padStart(2, "0");
}

// Number of days in a calendar month (m = 0-indexed)
function _daysInMonth(y, m) {
    return new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
}

// ---- Self-tests (run once at startup, log failures only) ----
(function _deadlineTests() {
    var cases = [
        { start: "2026-12-11", n: 1,  u: "months", want: "2027-01-11" },
        { start: "2026-01-31", n: 1,  u: "months", want: "2026-02-28" },
        { start: "2026-12-11", n: 30, u: "days",   want: "2027-01-10" },
        { start: "2028-02-29", n: 1,  u: "years",  want: "2029-02-28" }
    ];
    cases.forEach(function (tc) {
        var got = calculateDeadline(tc.start, tc.n, tc.u);
        if (got !== tc.want) {
            console.error("[calculateDeadline] FAIL: " + tc.start +
                " + " + tc.n + " " + tc.u +
                "  →  got " + got + ", want " + tc.want);
        }
    });
})();


// ---- Calculate plan from current inputs ----
function calculatePlan() {
    var goal      = parseFloat(document.getElementById("goalAmountInput").value);
    var durNum    = parseInt(document.getElementById("planDurationNum").value, 10);
    var durUnit   = document.getElementById("planDurationUnit").value;
    var freq      = document.getElementById("planFrequency").value;
    var startRaw  = document.getElementById("planStartDate").value;

    if (!goal || goal <= 0 || !durNum || durNum <= 0 || !freq || !startRaw) {
        return null;
    }

    var totalPmts   = countPayments(durNum, durUnit, freq);
    if (totalPmts < 1) return null;

    var perPayment  = Math.ceil(goal / totalPmts); // ceil so total >= goal
    var startDate   = new Date(startRaw + "T00:00:00");
    var lastDate    = addInterval(startDate, freq, totalPmts - 1);

    return {
        goal:        goal,
        durationNum: durNum,
        durationUnit: durUnit,
        frequency:   freq,
        startDate:   startRaw,
        totalPayments: totalPmts,
        perPayment:  perPayment,
        firstDate:   startRaw,
        lastDate:    toDateStr(lastDate)
    };
}

// ---- Render live preview panel ----
function renderPlanPreview() {
    var plan    = calculatePlan();
    var preview = document.getElementById("planPreview");
    if (!preview) return;

    // ── Auto-calculate and populate the deadline field ──────────
    updateDeadlineField();

    if (!plan) {
        preview.classList.add("d-none");
        return;
    }

    preview.classList.remove("d-none");

    var fmtDate = function (s) {
        return new Date(s + "T00:00:00").toLocaleDateString("en-GB", {
            day: "2-digit", month: "short", year: "numeric"
        });
    };

    document.getElementById("planPerPayment").textContent =
        "₦" + plan.perPayment.toLocaleString("en-NG");
    document.getElementById("planTotalPayments").textContent =
        plan.totalPayments + " payment" + (plan.totalPayments !== 1 ? "s" : "");
    document.getElementById("planFirstDate").textContent = fmtDate(plan.firstDate);
    document.getElementById("planLastDate").textContent  = fmtDate(plan.lastDate);

    // Show deadline in preview if set
    var dlEl = document.getElementById("planPreviewDeadline");
    if (dlEl) {
        var dlRaw = ((document.getElementById("planDeadline") || {}).value || "").trim();
        dlEl.textContent = dlRaw ? fmtDate(dlRaw) : "Not set";
        dlEl.style.color = dlRaw ? "#dc3545" : "#9ca3af";
    }
}


// =========================================
// AUTO-CALCULATE DEADLINE FIELD
// Reads startDate + duration inputs, calls
// calculateDeadline(), and writes the result
// into the read-only #planDeadline input.
// =========================================

function updateDeadlineField() {
    var startRaw = ((document.getElementById("planStartDate")    || {}).value || "").trim();
    var durNum   = parseInt(((document.getElementById("planDurationNum")  || {}).value || "0"), 10);
    var durUnit  = ((document.getElementById("planDurationUnit") || {}).value || "months").toLowerCase();

    var dlInput  = document.getElementById("planDeadline");
    if (!dlInput) return;

    if (!startRaw || !durNum || durNum <= 0) {
        // Clear the field when inputs are incomplete
        dlInput.value = "";
        _refreshDeadlinePreview("");
        return;
    }

    var computed = calculateDeadline(startRaw, durNum, durUnit);
    dlInput.value = computed;   // native date input accepts YYYY-MM-DD
    _refreshDeadlinePreview(computed);
}

// Keep the preview row text in sync with the computed value
function _refreshDeadlinePreview(ymd) {
    var dlEl = document.getElementById("planPreviewDeadline");
    if (!dlEl) return;
    if (ymd) {
        var fmt = new Date(ymd + "T00:00:00").toLocaleDateString("en-GB", {
            day: "2-digit", month: "short", year: "numeric"
        });
        dlEl.textContent = fmt;
        dlEl.style.color = "#dc3545";
    } else {
        dlEl.textContent = "Not set";
        dlEl.style.color = "#9ca3af";
    }
}


// ---- Toggle between form and active summary ----

function showActivePlanSummary(plan) {
    var formCol    = document.getElementById("savingsPlanFormCol");
    var summaryCol = document.getElementById("activePlanSummaryCol");
    if (!formCol || !summaryCol) return;

    formCol.classList.add("d-none");
    summaryCol.classList.remove("d-none");

    // Subtitle
    var subtitle = document.getElementById("activePlanSubtitle");
    if (subtitle) {
        subtitle.textContent = plan.frequency + " · " +
            plan.totalPayments + " payments of ₦" + plan.perPayment.toLocaleString("en-NG");
    }

    // Render summary rows
    var rowsEl = document.getElementById("activePlanRows");
    if (rowsEl) {
        var fmtDate = function (s) {
            return new Date(s + "T00:00:00").toLocaleDateString("en-GB", {
                day: "2-digit", month: "short", year: "numeric"
            });
        };

        var freqLabel = {
            "Daily": "Daily", "Weekly": "Weekly",
            "Fortnightly": "Every 2 Weeks", "Monthly": "Monthly"
        }[plan.frequency] || plan.frequency;

        var unitLabel = plan.durationUnit.charAt(0).toUpperCase() + plan.durationUnit.slice(1);

        var rows = [
            { label: "Savings Goal",    value: "₦" + Number(plan.goal).toLocaleString("en-NG") },
            { label: "Duration",        value: plan.durationNum + " " + unitLabel },
            { label: "Frequency",       value: freqLabel },
            { label: "Per Payment",     value: "₦" + plan.perPayment.toLocaleString("en-NG"), highlight: true },
            { label: "Total Payments",  value: plan.totalPayments + " payments" },
            { label: "Start Date",      value: fmtDate(plan.firstDate) },
            { label: "End Date",        value: fmtDate(plan.lastDate) }
        ];

        rowsEl.innerHTML = rows.map(function (r) {
            return '<div class="active-plan-row' + (r.highlight ? " highlight" : "") + '">' +
                '<span>' + r.label + '</span>' +
                '<strong>' + r.value + '</strong>' +
            '</div>';
        }).join("");
    }

    // ── Deadline banner ──────────────────────────────────────────
    var bannerEl  = document.getElementById("activePlanDeadlineBanner");
    var bannerTxt = document.getElementById("activePlanDeadlineText");
    if (bannerEl && plan.deadline) {
        var dlDate   = new Date(plan.deadline + "T00:00:00");
        var dlStr    = dlDate.toLocaleDateString("en-GB", { day:"2-digit", month:"long", year:"numeric" });
        var today    = new Date(); today.setHours(0,0,0,0);
        var daysLeft = Math.round((dlDate - today) / 86400000);
        var dlStatus = daysLeft < 0
            ? "Closed " + Math.abs(daysLeft) + " day" + (Math.abs(daysLeft) !== 1 ? "s" : "") + " ago"
            : daysLeft === 0 ? "Closes today!"
            : daysLeft + " day" + (daysLeft !== 1 ? "s" : "") + " remaining";
        if (bannerTxt) bannerTxt.textContent = dlStr + " — " + dlStatus;
        bannerEl.classList.remove("d-none");
        bannerEl.style.display = "flex";
        // Turn red when expired or ≤3 days left
        if (daysLeft <= 3) {
            bannerEl.style.background    = daysLeft < 0 ? "#fef2f2" : "#fff7ed";
            bannerEl.style.borderColor   = daysLeft < 0 ? "#fca5a5" : "#fde68a";
            bannerEl.querySelector("i").style.color = daysLeft < 0 ? "#dc2626" : "#d97706";
            if (bannerTxt) bannerTxt.style.color = daysLeft < 0 ? "#b91c1c" : "#92620a";
        }
    } else if (bannerEl) {
        bannerEl.classList.add("d-none");
    }

    // Deactivate plan button (inside summary)
    var existing = document.getElementById("deactivatePlanBtn");
    if (existing) existing.remove();
    var deactivateBtn = document.createElement("button");
    deactivateBtn.type = "button";
    deactivateBtn.id   = "deactivatePlanBtn";
    deactivateBtn.className = "plan-deactivate-btn";
    deactivateBtn.innerHTML = '<i class="bi bi-x-circle me-2"></i>Deactivate Plan';
    deactivateBtn.addEventListener("click", function () {
        showConfirmModal(
            "Deactivate your savings plan? All upcoming plan-generated payments will be removed. Pending and completed payments are kept.",
            function () {
                var payments = [];
                try { payments = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}
                var kept = payments.filter(function (p) {
                    return p.status !== "Upcoming" || p._planGenerated !== true;
                });
                localStorage.setItem(userKey("scheduledPayments"), JSON.stringify(kept));
                syncToServer();
                localStorage.removeItem(userKey("savingsPlan"));
                showPlanForm();
                loadPaymentScheduleTable();
                loadDashboardOverview();
                renderNotifPanel();
            }
        );
    });
    summaryCol.querySelector(".dashboard-card").appendChild(deactivateBtn);
}

function showPlanForm() {
    var formCol    = document.getElementById("savingsPlanFormCol");
    var summaryCol = document.getElementById("activePlanSummaryCol");
    if (!formCol || !summaryCol) return;
    formCol.classList.remove("d-none");
    summaryCol.classList.add("d-none");
}
function getSavedPlan() {
    try {
        return JSON.parse(localStorage.getItem(userKey("savingsPlan"))) || null;
    } catch (e) { return null; }
}

function savePlanConfig(plan) {
    localStorage.setItem(userKey("savingsPlan"), JSON.stringify(plan));
}

// ---- Load saved plan back into form inputs ----
function loadSavedPlan() {
    var plan = getSavedPlan();
    if (!plan) return;

    var goalEl  = document.getElementById("goalAmountInput");
    var durNum  = document.getElementById("planDurationNum");
    var durUnit = document.getElementById("planDurationUnit");
    var freqEl  = document.getElementById("planFrequency");
    var startEl = document.getElementById("planStartDate");

    if (goalEl  && plan.goal)         goalEl.value  = plan.goal;
    if (durNum  && plan.durationNum)  durNum.value  = plan.durationNum;
    if (durUnit && plan.durationUnit) durUnit.value = plan.durationUnit;
    if (freqEl  && plan.frequency)    freqEl.value  = plan.frequency;
    if (startEl && plan.startDate)    startEl.value = plan.startDate;

    // Restore saved bank account details into the plan form
    var accNumEl  = document.getElementById("planAccountNumber");
    var bankNameEl = document.getElementById("planBankName");
    if (accNumEl  && plan.accountNumber) accNumEl.value  = plan.accountNumber;
    if (bankNameEl && plan.bankName)     bankNameEl.value = plan.bankName;

    // Recalculate the deadline from the restored start + duration values
    updateDeadlineField();
    renderPlanPreview();
}

// ---- Show plan alert ----
function showPlanAlert(msg, type) {
    var el = document.getElementById("planAlert");
    if (!el) return;
    var map = {
        success: { cls: "alert-success", icon: "bi-check-circle-fill" },
        danger:  { cls: "alert-danger",  icon: "bi-exclamation-circle-fill" },
        warning: { cls: "alert-warning", icon: "bi-exclamation-triangle-fill" }
    };
    var cfg = map[type] || map.danger;
    el.className = "alert " + cfg.cls + " d-flex align-items-center gap-2 mb-3";
    el.innerHTML = '<i class="bi ' + cfg.icon + ' flex-shrink-0"></i><span>' + msg + '</span>';
    el.classList.remove("d-none");
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.add("d-none"); }, 5000);
}

// ---- Activate Plan — generate all scheduled payments ----
function activatePlan() {
    var plan = calculatePlan();
    if (!plan) {
        showPlanAlert("Please fill in all fields — goal, duration, frequency and start date.", "danger");
        return;
    }

    // Read and validate bank account details
    var accountNumber = ((document.getElementById("planAccountNumber") || {}).value || "").trim();
    var bankName      = ((document.getElementById("planBankName")      || {}).value || "").trim();

    if (accountNumber.length < 10) {
        showPlanAlert("Please enter a valid 10-digit account number for withdrawals.", "danger");
        document.getElementById("planAccountNumber") && document.getElementById("planAccountNumber").focus();
        return;
    }
    if (!bankName) {
        showPlanAlert("Please enter your bank name for withdrawals.", "danger");
        document.getElementById("planBankName") && document.getElementById("planBankName").focus();
        return;
    }

    // Attach account details to the plan object so they persist
    plan.accountNumber = accountNumber;
    plan.bankName      = bankName;

    // ── Read contribution deadline (auto-calculated from start + duration) ──
    // Ensure it's up to date before activating
    updateDeadlineField();
    var deadlineRaw = ((document.getElementById("planDeadline") || {}).value || "").trim();
    if (!deadlineRaw) {
        showPlanAlert("Could not calculate the contribution deadline. Please check your start date and duration.", "danger");
        return;
    }
    // Deadline must be on or after the plan's last payment date
    var deadlineDate = new Date(deadlineRaw + "T23:59:59");
    var lastPayDate  = new Date(plan.lastDate  + "T00:00:00");
    if (deadlineDate < lastPayDate) {
        showPlanAlert("The contribution deadline (" +
            new Date(deadlineRaw + "T00:00:00").toLocaleDateString("en-GB",
                { day:"2-digit", month:"short", year:"numeric" }) +
            ") is before the last payment date (" +
            new Date(plan.lastDate + "T00:00:00").toLocaleDateString("en-GB",
                { day:"2-digit", month:"short", year:"numeric" }) +
            "). Please increase your duration.", "danger");
        return;
    }
    plan.deadline = deadlineRaw;  // "YYYY-MM-DD"

    // Stable plan ID so all payments from this plan share the same reference
    plan.planId   = plan.planId   || ("PLAN-" + Date.now());
    plan.planName = plan.planName || ("Savings Plan — " +
        new Date(plan.startDate + "T00:00:00").toLocaleDateString("en-GB",
            { day:"2-digit", month:"short", year:"numeric" }));

    // Confirm if payments already exist
    var existing = [];
    try { existing = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

    var upcomingCount = existing.filter(function (p) { return p.status === "Upcoming"; }).length;

    var doActivate = function () {
        // Remove existing Upcoming payments generated by a previous plan
        // (keep Pending and Completed — those are real payments already submitted)
        var kept = existing.filter(function (p) {
            return p.status !== "Upcoming" || p._planGenerated !== true;
        });

        // Generate new payments
        var startDate  = new Date(plan.startDate + "T00:00:00");
        var newPayments = [];

        var fmtShort = function (d) {
            return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
        };

        for (var i = 0; i < plan.totalPayments; i++) {
            var payDate = addInterval(startDate, plan.frequency, i);
            newPayments.push({
                id:             "PAY-" + (Date.now() + i),
                payment:        "Due " + fmtShort(payDate),
                amount:         plan.perPayment,
                frequency:      plan.frequency,
                date:           toDateStr(payDate),
                note:           plan.frequency + " payment — plan started " +
                                new Date(plan.startDate + "T00:00:00")
                                    .toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" }),
                status:         "Upcoming",
                createdAt:      new Date().toISOString(),
                _planGenerated: true,
                // Deadline management fields
                deadline:       plan.deadline,
                planId:         plan.planId,
                planName:       plan.planName
            });
        }

        // Newest first: plan payments at the top
        var allPayments = newPayments.concat(kept);
        localStorage.setItem(userKey("scheduledPayments"), JSON.stringify(allPayments));
        syncToServer();

        // Save goal + plan config to contribData
        // Snapshot current walletBalance as cycleStartBalance
        // so goal progress counts only NEW contributions from this point forward
        var data = getContribData();
        data.goal              = plan.goal;
        data.cycleStartBalance = data.walletBalance;  // snapshot current wallet
        saveContribData(data);
        savePlanConfig(plan);

        // Refresh UI
        renderContribTab();
        loadPaymentScheduleTable();
        loadDashboardOverview();
        checkPaymentNotifications();
        renderNotifPanel();

        showPlanAlert(
            "Plan activated! " + plan.totalPayments + " payments of ₦" +
            plan.perPayment.toLocaleString("en-NG") + " scheduled from " +
            new Date(plan.firstDate + "T00:00:00").toLocaleDateString("en-GB", {
                day: "2-digit", month: "short", year: "numeric"
            }) + ".",
            "success"
        );

        // Switch to summary view
        showActivePlanSummary(plan);
    };

    if (upcomingCount > 0) {
        showConfirmModal(
            "This will replace " + upcomingCount + " existing upcoming payment" +
            (upcomingCount !== 1 ? "s" : "") + " with your new plan. Pending and completed payments are kept. Continue?",
            doActivate
        );
    } else {
        doActivate();
    }
}

// ---- Init plan — wire up inputs and button ----
function initSavingsPlan() {
    // Set default start date to today
    var startEl = document.getElementById("planStartDate");
    if (startEl && !startEl.value) {
        startEl.value = toDateStr(new Date());
    }

    // Load saved plan into form
    loadSavedPlan();

    // If a plan is already saved, show the summary view immediately
    var savedPlan = getSavedPlan();
    if (savedPlan) {
        showActivePlanSummary(savedPlan);
    }

    // Live preview on any input change
    // Note: planDeadline is read-only (auto-calculated) so it is NOT in this list
    ["goalAmountInput", "planDurationNum", "planDurationUnit",
     "planFrequency", "planStartDate"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) {
            el.addEventListener("input",  renderPlanPreview);
            el.addEventListener("change", renderPlanPreview);
        }
    });

    // Wire deadline-specific recalculation directly on the three source fields
    ["planStartDate", "planDurationNum", "planDurationUnit"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) {
            el.addEventListener("input",  updateDeadlineField);
            el.addEventListener("change", updateDeadlineField);
        }
    });

    // Activate button
    var btn = document.getElementById("activatePlanBtn");
    if (btn) btn.addEventListener("click", activatePlan);

    // Edit button — goes back to form
    var editBtn = document.getElementById("editPlanBtn");
    if (editBtn) {
        editBtn.addEventListener("click", function () {
            showPlanForm();
            renderPlanPreview();
        });
    }
}


// =========================================
// WALLET CARD — renders on dashboard + contributions tabs
// =========================================

function renderWalletCards() {
    var data    = getContribData();
    var wallet  = getContribBalance(data);
    var cycle   = getCycleProgress(data);
    var goal    = data.goal || 0;

    var totalIn  = (data.history || [])
        .filter(function (e) { return e.type === 'contribute'; })
        .reduce(function (s, e) { return s + e.amount; }, 0);
    var totalOut = (data.history || [])
        .filter(function (e) { return e.type === 'withdraw'; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    // Dashboard wallet
    var el = document.getElementById('walletBalanceDashboard');
    if (el) el.textContent = '₦' + Math.max(0, wallet).toLocaleString('en-NG');
    var elIn  = document.getElementById('walletTotalIn');
    var elOut = document.getElementById('walletTotalOut');
    if (elIn)  elIn.textContent  = '₦' + totalIn.toLocaleString('en-NG');
    if (elOut) elOut.textContent = '₦' + totalOut.toLocaleString('en-NG');

    // Contributions tab wallet
    var elC = document.getElementById('walletBalanceContribs');
    if (elC) elC.textContent = '₦' + Math.max(0, wallet).toLocaleString('en-NG');
    var elCycle = document.getElementById('walletCycleSaved');
    var elGoal  = document.getElementById('walletGoalAmt');
    if (elCycle) elCycle.textContent = '₦' + cycle.toLocaleString('en-NG');
    if (elGoal)  elGoal.textContent  = goal > 0 ? '₦' + goal.toLocaleString('en-NG') : 'Not set';
}

function renderContribProgress(data) {
    const goal         = data.goal || 0;
    const walletBal    = Math.max(0, getContribBalance(data));   // total net balance (wallet)
    const cycleSaved   = getCycleProgress(data);                 // saved in THIS cycle only
    const pct          = goal > 0 ? Math.min(100, Math.round((cycleSaved / goal) * 100)) : 0;

    const fill    = document.getElementById("contribProgressFill");
    const pctEl   = document.getElementById("contribProgressPct");
    const label   = document.getElementById("contribProgressLabel");
    const saved   = document.getElementById("contribSavedAmt");
    const goalEl  = document.getElementById("contribGoalAmt");
    const section = document.getElementById("contribProgressSection");

    if (!fill) return;

    // Colour level
    fill.className = "contrib-progress-fill";
    if (pct >= 100)     fill.classList.add("done");
    else if (pct >= 75) fill.classList.add("great");
    else if (pct >= 50) fill.classList.add("good");
    else if (pct >= 25) fill.classList.add("fair");

    fill.style.width = pct + "%";
    if (pctEl)  pctEl.textContent  = pct + "%";
    if (saved)  saved.textContent  = "₦" + cycleSaved.toLocaleString("en-NG");
    if (goalEl) goalEl.textContent = "₦" + goal.toLocaleString("en-NG");

    if (label) {
        label.textContent = pct >= 100
            ? "🎉 Goal reached!"
            : "Progress toward goal";
    }

    // ---- Goal Reached — smart banner ----
    // Always remove and re-render so content stays accurate on every render call
    const existingBanner = document.getElementById("goalReachedBanner");
    if (existingBanner) existingBanner.remove();

    if (pct >= 100 && goal > 0 && section) {

        const fullyWithdrawn = walletBal === 0;

        const banner = document.createElement("div");
        banner.id = "goalReachedBanner";

        if (fullyWithdrawn) {
            // Balance is zero — all money has been withdrawn, clean slate ready
            banner.className = "alert alert-success d-flex align-items-start justify-content-between gap-3 mt-3 mb-0 flex-wrap";
            banner.innerHTML =
                '<div class="d-flex align-items-start gap-2">' +
                    '<i class="bi bi-trophy-fill flex-shrink-0 mt-1"></i>' +
                    '<div>' +
                        '<strong>Goal reached & funds withdrawn!</strong>' +
                        '<div style="font-size:13px;margin-top:3px;">' +
                            'Your ₦' + goal.toLocaleString("en-NG") + ' goal is complete and your balance is clear. ' +
                            'Start a new savings cycle by setting a new goal.' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<button type="button" id="resetGoalBtn" class="btn btn-success btn-sm flex-shrink-0">' +
                    '<i class="bi bi-arrow-clockwise me-1"></i>Start New Cycle' +
                '</button>';
        } else {
            // Balance still has money — prompt to withdraw first or skip
            banner.className = "alert alert-warning d-flex align-items-start justify-content-between gap-3 mt-3 mb-0 flex-wrap";
            banner.innerHTML =
                '<div class="d-flex align-items-start gap-2">' +
                    '<i class="bi bi-trophy-fill flex-shrink-0 mt-1"></i>' +
                    '<div>' +
                        '<strong>🎉 Goal of ₦' + goal.toLocaleString("en-NG") + ' reached!</strong>' +
                        '<div style="font-size:13px;margin-top:3px;">' +
                            'You still have <strong>₦' + walletBal.toLocaleString("en-NG") + '</strong> in your wallet. ' +
                            'You can withdraw it first, or start a new cycle now — ' +
                            'your existing balance will carry over.' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="d-flex flex-column gap-2 flex-shrink-0">' +
                    '<button type="button" id="resetGoalBtn" class="btn btn-warning btn-sm">' +
                        '<i class="bi bi-arrow-clockwise me-1"></i>Start New Cycle' +
                    '</button>' +
                    '<small class="text-muted text-center" style="font-size:11px;">Balance carries over</small>' +
                '</div>';
        }

        section.appendChild(banner);

        // Wire up reset — only clears the goal, history is NEVER deleted
        document.getElementById("resetGoalBtn").addEventListener("click", function () {
            const confirmMsg = fullyWithdrawn
                ? "Start a new savings cycle? Your activity history will be kept."
                : "Start a new savings cycle? Your current wallet balance of ₦" +
                  walletBal.toLocaleString("en-NG") + " will carry over and your history will be kept.";

            showConfirmModal(confirmMsg, function () {
                const d = getContribData();
                d.goal              = 0;          // clear goal
                d.cycleStartBalance = d.walletBalance; // new cycle starts from current wallet
                saveContribData(d);

                // Clear the saved plan so form is shown fresh
                localStorage.removeItem(userKey("savingsPlan"));

                // Clear goal input
                const goalInput = document.getElementById("goalAmountInput");
                if (goalInput) goalInput.value = "";

                // Show the plan form again
                showPlanForm();

                renderContribTab();
                loadMySavingsTab();
                loadDashboardOverview();

                const msg = fullyWithdrawn
                    ? "New cycle started! Set a new goal to begin saving."
                    : "New cycle started! Your ₦" + walletBal.toLocaleString("en-NG") +
                      " wallet balance has carried over. Set a new goal to continue.";
                showContribAlert(msg, "success");
            });
        });
    }

    // Sync goal input field to current saved goal (only if not already typed)
    const goalInput = document.getElementById("goalAmountInput");
    if (goalInput && goal > 0 && !goalInput.value) {
        goalInput.value = goal;
    }
}


// =========================================
// CONTRIBUTIONS — STATS ROW
// =========================================

function renderContribStats(data) {
    const totalContrib   = data.history
        .filter(function (e) { return e.type === "contribute"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    const totalWithdrawn = data.history
        .filter(function (e) { return e.type === "withdraw"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    const net = totalContrib - totalWithdrawn;

    const elC = document.getElementById("statTotalContrib");
    const elW = document.getElementById("statTotalWithdrawn");
    const elN = document.getElementById("statNetBalance");

    if (elC) elC.textContent = "₦" + totalContrib.toLocaleString("en-NG");
    if (elW) elW.textContent = "₦" + totalWithdrawn.toLocaleString("en-NG");

    if (elN) {
        elN.textContent = "₦" + Math.abs(net).toLocaleString("en-NG");
        elN.style.color = net >= 0 ? "#198754" : "#dc3545";
        if (net < 0) elN.textContent = "-₦" + Math.abs(net).toLocaleString("en-NG");
    }
}


// =========================================
// CONTRIBUTIONS — HISTORY TABLE
// =========================================

function renderContribHistory(data) {
    const tbody    = document.getElementById("contribHistoryBody");
    const emptyEl  = document.getElementById("contribHistoryEmpty");
    const tableEl  = document.getElementById("contribHistoryTable");

    if (!tbody) return;

    tbody.innerHTML = "";

    if (!data.history.length) {
        if (emptyEl)  emptyEl.classList.remove("d-none");
        if (tableEl)  tableEl.style.display = "none";
        return;
    }

    if (emptyEl)  emptyEl.classList.add("d-none");
    if (tableEl)  tableEl.style.display = "";

    // Show newest first
    const sorted = data.history.slice().reverse();

    sorted.forEach(function (entry) {
        const isContrib   = entry.type === "contribute";
        const isInterest  = entry.type === "interest";
        const isWithdraw  = entry.type === "withdraw";

        const badgeClass  = isContrib ? "contribute" : isInterest ? "interest" : "withdraw";
        const badgeIcon   = isContrib
            ? "bi-arrow-up-circle-fill"
            : isInterest
                ? "bi-star-fill"
                : "bi-arrow-down-circle-fill";
        const badgeLabel  = isContrib ? "Contribute" : isInterest ? "Interest" : "Withdraw";

        const amountText  = isWithdraw
            ? "−₦" + entry.amount.toLocaleString("en-NG")
            : "+₦" + entry.amount.toLocaleString("en-NG");
        const amountColor = isWithdraw ? "#dc3545" : isInterest ? "#d97706" : "#198754";

        const dateObj = new Date(entry.date);
        const dateStr = dateObj.toLocaleDateString("en-GB", {
            day: "2-digit", month: "short", year: "numeric"
        });
        const timeStr = dateObj.toLocaleTimeString("en-GB", {
            hour: "2-digit", minute: "2-digit"
        });

        const balanceStr = "₦" + entry.balanceAfter.toLocaleString("en-NG");

        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>
                <span class="contrib-type-badge ${badgeClass}">
                    <i class="bi ${badgeIcon}"></i>
                    ${badgeLabel}
                </span>
            </td>
            <td>
                <strong style="color:${amountColor};">${amountText}</strong>
            </td>
            <td>
                <span class="text-muted" style="font-size:13px;">
                    ${entry.note || "—"}
                </span>
            </td>
            <td style="font-size:13px; white-space:nowrap;">
                ${dateStr}
                <small class="d-block text-muted">${timeStr}</small>
            </td>
            <td style="font-size:13px;">
                <strong>₦${entry.balanceAfter.toLocaleString("en-NG")}</strong>
            </td>
        `;
        tbody.appendChild(tr);
    });
}


// =========================================
// CONTRIBUTIONS — ALERT
// Uses Bootstrap alert classes
// =========================================

function showContribAlert(message, type) {
    const el = document.getElementById("contribAlert");
    if (!el) return;

    // Map internal type names to Bootstrap alert variants + icons
    const map = {
        success: { cls: "alert-success", icon: "bi-check-circle-fill" },
        error:   { cls: "alert-danger",  icon: "bi-exclamation-circle-fill" },
        warning: { cls: "alert-warning", icon: "bi-exclamation-triangle-fill" }
    };
    const cfg = map[type] || map.error;

    el.className = "alert " + cfg.cls + " d-flex align-items-center gap-2";
    el.innerHTML =
        '<i class="bi ' + cfg.icon + ' flex-shrink-0"></i>' +
        '<span>' + message + '</span>';
    el.classList.remove("d-none");

    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(function () {
        el.classList.add("d-none");
    }, 3500);
}


// =========================================
// APP TOAST — global slide-in notification
// Used for interest milestones and any
// event-level alerts outside a tab.
// =========================================

function showAppToast(message, type, duration) {
    var toastEl  = document.getElementById("appToast");
    var iconEl   = document.getElementById("appToastIcon");
    var msgEl    = document.getElementById("appToastMessage");
    var bodyEl   = document.getElementById("appToastBody");
    if (!toastEl || !msgEl) return;

    // Type → colour + icon
    var configs = {
        success:  { bg: "#198754", icon: "bi-check-circle-fill" },
        error:    { bg: "#dc3545", icon: "bi-exclamation-circle-fill" },
        warning:  { bg: "#f59e0b", icon: "bi-exclamation-triangle-fill" },
        interest: { bg: "#d97706", icon: "bi-star-fill" },
        info:     { bg: "#0b2d89", icon: "bi-info-circle-fill" }
    };
    var cfg = configs[type] || configs.info;

    toastEl.style.background = cfg.bg;
    toastEl.style.color      = "#fff";
    if (iconEl) {
        iconEl.className = "bi " + cfg.icon;
        iconEl.style.color = "#fff";
    }
    if (bodyEl) bodyEl.style.color = "#fff";
    msgEl.textContent = message;

    // Update close button to white
    var closeBtn = toastEl.querySelector(".btn-close");
    if (closeBtn) closeBtn.className = "btn-close btn-close-white me-2 m-auto";

    var bsToast = bootstrap.Toast.getOrCreateInstance(toastEl, {
        delay: duration || 5000,
        autohide: true
    });
    bsToast.show();
}

// Specialised wrapper for interest milestone events
function showInterestToast(totalAmount, bandCount) {
    var milestone = bandCount === 1
        ? "every ₦5,000 saved"
        : bandCount + " × ₦5,000 milestones";
    showAppToast(
        "🌟 Interest credited! +₦" + totalAmount.toLocaleString("en-NG") +
        " (0.1% on your total savings — " + milestone + ").",
        "interest",
        6000
    );
}


// =========================================
// CONTRIBUTIONS — FULL RENDER
// =========================================

function renderContribTab() {
    // ── One-time migration: remove old per-band interest entries ──────────
    // Old logic created one ₦5 entry per ₦5,000 band.
    // New logic uses a single consolidated entry. Migrate on first render.
    (function migrateOldInterestEntries() {
        var raw = getContribData();
        var oldEntries = (raw.history || []).filter(function (e) {
            // Old entries had bandNumber field and amount of exactly ₦5
            return e.type === 'interest' && (e.bandNumber !== undefined || e.amount <= 5);
        });
        if (!oldEntries.length) return; // nothing to migrate

        // Strip all old interest entries and reset the counter
        raw.history = (raw.history || []).filter(function (e) {
            return !(e.type === 'interest' && (e.bandNumber !== undefined || e.amount <= 5));
        });
        raw.interestBandsAwarded = 0;

        // Recompute walletBalance without old interest
        raw.walletBalance = raw.history.reduce(function (b, e) {
            return e.type === 'withdraw' ? b - e.amount : b + e.amount;
        }, 0);

        saveContribData(raw);
    })();

    // Check + award any pending interest milestones first
    var data        = getContribData();
    var newInterest = applyInterestMilestones(data);
    if (newInterest.length > 0) {
        saveContribData(data);
        var totalAwarded = newInterest.reduce(function (s, e) { return s + e.amount; }, 0);
        showInterestToast(totalAwarded, newInterest[0].bandsAwarded || 1);
    }

    var refreshed = getContribData();
    renderContribProgress(refreshed);
    renderContribStats(refreshed);
    renderContribHistory(refreshed);
    renderWalletCards();
}


// =========================================
// CONTRIBUTIONS — INIT (called on DOMContentLoaded)
// =========================================

function initContributions() {

    renderContribTab();

    // ---- Savings Plan Calculator ----
    initSavingsPlan();

    // ---- Set Goal (kept for backward compat — plan also sets goal) ----
    const setGoalBtn   = document.getElementById("setGoalBtn");
    const goalInput    = document.getElementById("goalAmountInput");

    if (setGoalBtn && goalInput) {
        const stored = getContribData();
        if (stored.goal > 0) goalInput.value = stored.goal;

        setGoalBtn.addEventListener("click", function () {
            const val = parseFloat(goalInput.value);
            if (!val || val <= 0) {
                showContribAlert("Please enter a valid goal amount.", "error");
                goalInput.focus();
                return;
            }
            const data = getContribData();
            data.goal = val;
            saveContribData(data);
            renderContribProgress(data);
            showContribAlert("Goal set to ₦" + val.toLocaleString("en-NG") + ".", "success");
        });

        goalInput.addEventListener("keydown", function (e) {
            if (e.key === "Enter") setGoalBtn.click();
        });
    }


    // ---- Withdraw ----
    const withdrawBtn = document.getElementById("withdrawBtn");
    if (withdrawBtn) {
        withdrawBtn.addEventListener("click", function () {
            handleContribAction("withdraw");
        });
    }


    // ---- Clear History ----
    const clearBtn = document.getElementById("clearHistoryBtn");
    if (clearBtn) {
        clearBtn.addEventListener("click", function () {
            showConfirmModal(
                "Clear all contribution history? This cannot be undone.",
                function () {
                    const data = getContribData();
                    data.history = [];
                    saveContribData(data);
                    renderContribTab();
                    showContribAlert("History cleared.", "warning");
                }
            );
        });
    }
}


// =========================================
// CONTRIBUTIONS — HANDLE ACTION
// Validates amount then opens the withdrawal
// modal. Bank details are read from saved plan.
// =========================================

function handleContribAction(type) {
    if (type !== "withdraw") return;

    var amountInput = document.getElementById("contribAmountInput");
    var noteInput   = document.getElementById("contribNoteInput");
    if (!amountInput) return;

    var amount = parseFloat(amountInput.value);

    if (!amount || amount <= 0) {
        showContribAlert("Please enter a valid withdrawal amount.", "error");
        amountInput.focus();
        return;
    }

    var data    = getContribData();
    var balance = getContribBalance(data);

    if (amount > balance) {
        showContribAlert(
            "Cannot withdraw ₦" + amount.toLocaleString("en-NG") +
            ". Your current balance is ₦" + balance.toLocaleString("en-NG") + ".",
            "error"
        );
        return;
    }

    openWithdrawMethodModal(amount, noteInput ? noteInput.value.trim() : "");
}


// =========================================
// BANK ACCOUNT HELPERS
// Reads / writes account details from the
// saved savings plan config.
// =========================================

function getSavedBankAccount() {
    var plan = getSavedPlan();
    if (plan && plan.accountNumber && plan.bankName) {
        return { accountNumber: plan.accountNumber, bankName: plan.bankName };
    }
    return null;
}

function saveBankAccount(accountNumber, bankName) {
    var plan = getSavedPlan() || {};
    plan.accountNumber = accountNumber;
    plan.bankName      = bankName;
    savePlanConfig(plan);

    // Also update the form fields so they reflect the new values
    var accNumEl  = document.getElementById("planAccountNumber");
    var bankNameEl = document.getElementById("planBankName");
    if (accNumEl)  accNumEl.value  = accountNumber;
    if (bankNameEl) bankNameEl.value = bankName;
}


// =========================================
// WITHDRAWAL MODAL
// No method selection — always bank transfer
// to the account saved in the savings plan.
// =========================================

function openWithdrawMethodModal(amount, note) {
    var user    = getStoredUser();
    var name    = user.name || "Member";
    var account = getSavedBankAccount();

    // Update header label
    var amtLabel = document.getElementById("wdAmountLabel");
    if (amtLabel) amtLabel.textContent = "₦" + amount.toLocaleString("en-NG") + " — " + name;

    if (account) {
        // Account already saved — go straight to confirmation step
        _showWdConfirm(amount, note, account);
    } else {
        // No saved account — show details form first
        _showWdDetails(amount, note);
    }

    var modalEl = document.getElementById("withdrawMethodModal");
    if (modalEl) bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

// ---- Show the bank details entry step ----
function _showWdDetails(amount, note) {
    _wdShowStep("details");

    // Clear previous values
    var accNumEl  = document.getElementById("wdAccountNumber");
    var bankNameEl = document.getElementById("wdBankName");
    if (accNumEl)  accNumEl.value  = "";
    if (bankNameEl) bankNameEl.value = "";

    var saveBtn = document.getElementById("wdSaveDetailsBtn");
    if (saveBtn) {
        // Clone to remove any previous listener
        var newBtn = saveBtn.cloneNode(true);
        saveBtn.parentNode.replaceChild(newBtn, saveBtn);
        newBtn.addEventListener("click", function () {
            var accNum = ((document.getElementById("wdAccountNumber") || {}).value || "").trim();
            var bank   = ((document.getElementById("wdBankName")      || {}).value || "").trim();
            if (accNum.length < 10) {
                showContribAlert("Please enter a valid 10-digit account number.", "error");
                return;
            }
            if (!bank) {
                showContribAlert("Please enter your bank name.", "error");
                return;
            }
            saveBankAccount(accNum, bank);
            _showWdConfirm(amount, note, { accountNumber: accNum, bankName: bank });
        });
    }
}

// ---- Show the confirmation step ----
function _showWdConfirm(amount, note, account) {
    _wdShowStep("confirm");

    var card = document.getElementById("wdConfirmCard");
    if (card) {
        card.innerHTML =
            '<div class="wd-confirm-row">' +
                '<span><i class="bi bi-bank2 me-2 text-primary"></i>Bank</span>' +
                '<strong>' + escapeHtml(account.bankName) + '</strong>' +
            '</div>' +
            '<div class="wd-confirm-row">' +
                '<span><i class="bi bi-credit-card me-2 text-primary"></i>Account</span>' +
                '<strong style="font-family:monospace;">' + escapeHtml(account.accountNumber) + '</strong>' +
            '</div>' +
            '<div class="wd-confirm-row" style="border-bottom:none;">' +
                '<span><i class="bi bi-cash-coin me-2 text-primary"></i>Amount</span>' +
                '<strong style="color:#198754;font-size:16px;">₦' + amount.toLocaleString("en-NG") + '</strong>' +
            '</div>';
    }

    // Change Account button
    var changeBtn = document.getElementById("wdChangeAccountBtn");
    if (changeBtn) {
        var newChange = changeBtn.cloneNode(true);
        changeBtn.parentNode.replaceChild(newChange, changeBtn);
        newChange.addEventListener("click", function () {
            _showWdDetails(amount, note);
        });
    }

    // Confirm button
    var confirmBtn = document.getElementById("wdConfirmWithdrawBtn");
    if (confirmBtn) {
        var newConfirm = confirmBtn.cloneNode(true);
        confirmBtn.parentNode.replaceChild(newConfirm, confirmBtn);
        newConfirm.addEventListener("click", function () {
            var transferNote = (note ? note + " | " : "") +
                "Bank transfer to: " + account.bankName + " — " + account.accountNumber;
            recordWithdrawal(amount, transferNote, "Bank Transfer");
            _showWdSuccess(
                "Withdrawal Request Submitted",
                "Your withdrawal of ₦" + amount.toLocaleString("en-NG") +
                " to " + account.bankName + " (" + account.accountNumber +
                ") has been submitted. The AJO administrator will process it shortly."
            );
        });
    }
}

// ---- Show success step ----
function _showWdSuccess(title, msg) {
    _wdShowStep("success");
    var titleEl = document.getElementById("wdSuccessTitle");
    var msgEl   = document.getElementById("wdSuccessMsg");
    if (titleEl) titleEl.textContent = title;
    if (msgEl)   msgEl.textContent   = msg;

    // Clear amount + note inputs
    var amountInput = document.getElementById("contribAmountInput");
    var noteInput   = document.getElementById("contribNoteInput");
    if (amountInput) amountInput.value = "";
    if (noteInput)   noteInput.value   = "";

    // Auto-close after 4 seconds
    setTimeout(function () {
        var modalEl = document.getElementById("withdrawMethodModal");
        if (modalEl) {
            var m = bootstrap.Modal.getInstance(modalEl);
            if (m) m.hide();
        }
    }, 4000);
}

// ---- Step switcher ----
function _wdShowStep(step) {
    var map = {
        details: "wdStepDetails",
        confirm: "wdStepConfirm",
        success: "wdStepSuccess"
    };
    Object.keys(map).forEach(function (k) {
        var el = document.getElementById(map[k]);
        if (el) el.classList.toggle("d-none", k !== step);
    });
}

// =========================================
// INTEREST MILESTONE SYSTEM
// Rule: for every ₦5,000 band of TOTAL gross
// contributions crossed, award 0.1% × ₦5,000
// = ₦5 as an "interest" entry.
// data.interestBandsAwarded tracks how many
// bands have already been rewarded so we
// never double-credit on re-renders.
// Returns an array of interest entries added
// (empty array if none were due).
// =========================================

var INTEREST_BAND = 5000;   // ₦5,000 per band
var INTEREST_RATE = 0.001;  // 0.1% per band

function applyInterestMilestones(data) {
    var awarded = [];

    // Gross contributions only — interest entries don't compound
    var grossContrib = (data.history || [])
        .filter(function (e) { return e.type === "contribute"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    var bandsEarned         = Math.floor(grossContrib / INTEREST_BAND);
    var bandsAlreadyAwarded = data.interestBandsAwarded || 0;
    var newBands            = bandsEarned - bandsAlreadyAwarded;

    if (newBands <= 0) return awarded;

    // ONE consolidated entry for all new bands at once
    // Interest = 0.1% of the TOTAL gross contribution amount reached
    var totalInterest = Math.round(grossContrib * INTEREST_RATE);
    // Subtract already-awarded interest to avoid double counting
    var alreadyPaidInterest = Math.round((bandsAlreadyAwarded * INTEREST_BAND) * INTEREST_RATE);
    var newInterestAmount   = totalInterest - alreadyPaidInterest;

    if (newInterestAmount <= 0) {
        data.interestBandsAwarded = bandsEarned;
        return awarded;
    }

    // Current running balance before this interest entry
    var runningBal = (data.history || []).reduce(function (b, e) {
        return e.type === "withdraw" ? b - e.amount : b + e.amount;
    }, 0);

    var interestEntry = {
        id:           "INT-" + Date.now(),
        type:         "interest",
        amount:       newInterestAmount,
        note:         "0.1% interest on ₦" + grossContrib.toLocaleString("en-NG") + " saved",
        date:         new Date().toISOString(),
        balanceAfter: runningBal + newInterestAmount,
        bandsAwarded: newBands
    };

    data.history.push(interestEntry);
    data.walletBalance        = runningBal + newInterestAmount;
    data.interestBandsAwarded = bandsEarned;
    awarded.push(interestEntry);

    return awarded;
}

function recordWithdrawal(amount, note, method) {
    var data    = getContribData();
    var balance = getContribBalance(data);
    var newBal  = balance - amount;

    var entry = {
        id:           "C-" + Date.now(),
        type:         "withdraw",
        amount:       amount,
        note:         note || ("Withdrawal via " + method),
        date:         new Date().toISOString(),
        balanceAfter: newBal,
        method:       method
    };

    data.history.push(entry);
    data.walletBalance = newBal;
    saveContribData(data);
    renderContribTab();
    loadDashboardOverview();
    showContribAlert("Withdrawal of ₦" + amount.toLocaleString("en-NG") + " recorded.", "warning");
}


// =========================================
// DASHBOARD OVERVIEW
// Reads from contribData + scheduledPayments
// and populates all stat cards, the chart,
// the recent contributions list, and the
// upcoming payment block.
// =========================================

function loadDashboardOverview() {

    var data = getContribData();

    // ---- Totals ----
    var totalContrib = data.history
        .filter(function (e) { return e.type === "contribute"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    var totalWithdrawn = data.history
        .filter(function (e) { return e.type === "withdraw"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    var balance = Math.max(0, totalContrib - totalWithdrawn);
    var goal    = data.goal || 0;

    // ---- Stat Cards ----
    var elBal  = document.getElementById("overviewBalance");
    var elCont = document.getElementById("overviewContributions");
    var elWith = document.getElementById("overviewWithdrawn");
    var elGoal = document.getElementById("overviewGoal");

    if (elBal)  elBal.textContent  = "₦" + balance.toLocaleString("en-NG");
    if (elCont) elCont.textContent = "₦" + totalContrib.toLocaleString("en-NG");
    if (elWith) elWith.textContent = "₦" + totalWithdrawn.toLocaleString("en-NG");
    if (elGoal) elGoal.textContent = goal > 0 ? "₦" + goal.toLocaleString("en-NG") : "Not set";

    // ---- Wallet cards ----
    renderWalletCards();
    var chartEl = document.getElementById("overviewChartBars");
    if (chartEl) {

        // Build a map: "YYYY-MM" → { contrib, withdraw }
        var monthMap = {};
        var now      = new Date();

        // Initialise the last 6 calendar months (oldest → newest)
        for (var i = 5; i >= 0; i--) {
            var d   = new Date(now.getFullYear(), now.getMonth() - i, 1);
            var key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
            monthMap[key] = { contrib: 0, withdraw: 0 };
        }

        // Accumulate history entries into the map
        data.history.forEach(function (entry) {
            var entryDate = new Date(entry.date);
            var entryKey  = entryDate.getFullYear() + "-" +
                            String(entryDate.getMonth() + 1).padStart(2, "0");
            if (monthMap[entryKey] !== undefined) {
                if (entry.type === "contribute") {
                    monthMap[entryKey].contrib += entry.amount;
                } else {
                    monthMap[entryKey].withdraw += entry.amount;
                }
            }
        });

        // Find the max value across all months for scaling
        var maxVal = 0;
        Object.keys(monthMap).forEach(function (k) {
            var v = Math.max(monthMap[k].contrib, monthMap[k].withdraw);
            if (v > maxVal) maxVal = v;
        });

        // Short month names
        var monthNames = ["Jan","Feb","Mar","Apr","May","Jun",
                          "Jul","Aug","Sep","Oct","Nov","Dec"];

        chartEl.innerHTML = "";

        Object.keys(monthMap).forEach(function (key) {
            var parts      = key.split("-");
            var monthIndex = parseInt(parts[1], 10) - 1;
            var label      = monthNames[monthIndex];

            var contribH  = maxVal > 0
                ? Math.round((monthMap[key].contrib  / maxVal) * 90) + 5
                : 5;
            var withdrawH = maxVal > 0
                ? Math.round((monthMap[key].withdraw / maxVal) * 90) + 5
                : 5;

            var contribTitle  = "Contributed: ₦" + monthMap[key].contrib.toLocaleString("en-NG");
            var withdrawTitle = "Withdrawn: ₦"   + monthMap[key].withdraw.toLocaleString("en-NG");

            var group = document.createElement("div");
            group.className = "bar-group";
            group.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:3px;flex:1;";

            group.innerHTML =
                '<div style="display:flex;align-items:flex-end;gap:3px;height:100%;">' +
                    '<div class="bar contribution-bar" title="' + contribTitle + '" ' +
                         'style="height:' + contribH + '%;flex:1;"></div>' +
                    (monthMap[key].withdraw > 0
                        ? '<div class="bar" title="' + withdrawTitle + '" ' +
                               'style="height:' + withdrawH + '%;flex:1;background:var(--purple,#7c3aed);opacity:.7;border-radius:4px 4px 0 0;"></div>'
                        : '') +
                '</div>' +
                '<span style="font-size:11px;color:var(--muted,#6b7280);margin-top:4px;">' + label + '</span>';

            chartEl.appendChild(group);
        });

        // Empty chart placeholder when no data exists
        if (maxVal === 0) {
            chartEl.innerHTML =
                '<div style="width:100%;text-align:center;color:var(--muted,#6b7280);font-size:13px;padding:40px 0;">' +
                    '<i class="bi bi-bar-chart" style="font-size:2rem;display:block;margin-bottom:8px;"></i>' +
                    'No contribution data yet.' +
                '</div>';
        }
    }

    // ---- Recent Contributions (last 4 entries) ----
    var listEl   = document.getElementById("recentContribList");
    var emptyEl  = document.getElementById("recentContribEmpty");

    if (listEl) {
        listEl.innerHTML = "";

        var contribs = data.history
            .filter(function (e) { return e.type === "contribute"; })
            .slice()
            .reverse()
            .slice(0, 4);

        if (!contribs.length) {
            if (emptyEl) emptyEl.classList.remove("d-none");
        } else {
            if (emptyEl) emptyEl.classList.add("d-none");

            contribs.forEach(function (entry) {
                var dateStr = new Date(entry.date).toLocaleDateString("en-GB", {
                    day: "2-digit", month: "short", year: "numeric"
                });

                var item = document.createElement("div");
                item.className = "contribution-item";
                item.innerHTML =
                    '<div class="member-avatar" style="background:var(--primary-light,#eaf2ff);color:var(--primary,#0b2d89);">' +
                        '<i class="bi bi-arrow-up-circle-fill"></i>' +
                    '</div>' +
                    '<div class="member-info">' +
                        '<strong>' + (entry.note || "Contribution") + '</strong>' +
                        '<small>' + dateStr + '</small>' +
                    '</div>' +
                    '<strong class="amount" style="color:#198754;">+₦' +
                        entry.amount.toLocaleString("en-NG") +
                    '</strong>';

                listEl.appendChild(item);
            });
        }
    }

    // ---- Upcoming Payment (nearest non-Completed scheduled payment) ----
    // Uses getNextVisiblePayments() so only the current payment shows,
    // not the full future schedule.
    var visiblePmts = getNextVisiblePayments();
    var nextUnpaid  = visiblePmts.find(function (p) { return p.status !== "Completed" && p.status !== "Paid" && p.status !== "completed"; });

    var blockEl   = document.getElementById("upcomingPaymentBlock");
    var emptyUpEl = document.getElementById("upcomingPaymentEmpty");

    if (nextUnpaid) {
        var next    = nextUnpaid;
        var dueDate = new Date(next.date + "T00:00:00");

        var monthAbbr = dueDate.toLocaleDateString("en-GB", { month: "short" }).toUpperCase();
        var dayNum    = dueDate.getDate();
        var fullDate  = dueDate.toLocaleDateString("en-GB", {
            weekday: "long", day: "numeric", month: "long", year: "numeric"
        });

        var elMonth  = document.getElementById("upcomingPaymentMonth");
        var elDay    = document.getElementById("upcomingPaymentDay");
        var elName   = document.getElementById("upcomingPaymentName");
        var elFull   = document.getElementById("upcomingPaymentFullDate");
        var elAmt    = document.getElementById("upcomingPaymentAmount");

        if (elMonth) elMonth.textContent = monthAbbr;
        if (elDay)   elDay.textContent   = dayNum;
        if (elName)  elName.textContent  = next.payment || "Next Contribution";
        if (elFull)  elFull.textContent  = fullDate;
        if (elAmt)   elAmt.textContent   = "₦" + Number(next.amount || 0).toLocaleString("en-NG");

        if (blockEl)   blockEl.classList.remove("d-none");
        if (emptyUpEl) emptyUpEl.classList.add("d-none");

    } else {
        if (blockEl)   blockEl.classList.add("d-none");
        if (emptyUpEl) emptyUpEl.classList.remove("d-none");
    }
}


// =========================================
// MY SAVINGS TAB
// Reads from contribData (goal + history)
// and renders stats, progress bar, and
// the full contribution/withdrawal history.
// =========================================

function loadMySavingsTab() {

    const data = getContribData();

    // ---- Use the unified wallet helpers ----
    const wallet       = getContribBalance(data);        // total net (walletBalance)
    const cycleSaved   = getCycleProgress(data);         // saved in current cycle only
    const goal         = data.goal || 0;

    const totalContrib = (data.history || [])
        .filter(function (e) { return e.type === "contribute"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    const totalInterest = (data.history || [])
        .filter(function (e) { return e.type === "interest"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    const totalWithdrawn = (data.history || [])
        .filter(function (e) { return e.type === "withdraw"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    // ---- Stat Cards ----
    var elC = document.getElementById("savingsTotalContrib");
    var elW = document.getElementById("savingsTotalWithdrawn");
    var elB = document.getElementById("savingsNetBalance");
    var elG = document.getElementById("savingsGoalStat");
    var elI = document.getElementById("savingsTotalInterest");

    if (elC) elC.textContent = "₦" + totalContrib.toLocaleString("en-NG");
    if (elW) elW.textContent = "₦" + totalWithdrawn.toLocaleString("en-NG");
    if (elI) elI.textContent = totalInterest > 0 ? "₦" + totalInterest.toLocaleString("en-NG") : "₦0";
    if (elB) {
        elB.textContent = "₦" + Math.max(0, wallet).toLocaleString("en-NG");
        elB.style.color = wallet >= 0 ? "" : "#dc3545";
    }
    if (elG) elG.textContent = goal > 0 ? "₦" + goal.toLocaleString("en-NG") : "Not set";

    // ---- Progress Bar — uses cycle progress, not total wallet ----
    var fill        = document.getElementById("savingsProgressFill");
    var pctBadge    = document.getElementById("savingsGoalPctBadge");
    var savedEl     = document.getElementById("savingsProgressSaved");
    var goalEl      = document.getElementById("savingsProgressGoal");
    var msgEl       = document.getElementById("savingsProgressMsg");
    var noGoalEl    = document.getElementById("savingsNoGoalNotice");

    // Progress = how much saved in THIS cycle vs the goal
    var pct = goal > 0 ? Math.min(100, Math.round((cycleSaved / goal) * 100)) : 0;

    if (fill) {
        fill.className = "contrib-progress-fill";
        if      (pct >= 100) fill.classList.add("done");
        else if (pct >= 75)  fill.classList.add("great");
        else if (pct >= 50)  fill.classList.add("good");
        else if (pct >= 25)  fill.classList.add("fair");
        fill.style.width = pct + "%";
    }

    if (pctBadge) {
        pctBadge.textContent = pct + "%";
        pctBadge.className = "status";
        if      (pct >= 100) pctBadge.classList.add("active");
        else if (pct >= 50)  { pctBadge.style.background = "#eaf2ff"; pctBadge.style.color = "#0b2d89"; }
        else                 pctBadge.classList.add("pending");
        pctBadge.style.fontSize  = "13px";
        pctBadge.style.padding   = "6px 14px";
    }

    // Show cycle saved (not total wallet) on the progress bar labels
    if (savedEl) savedEl.textContent = "₦" + cycleSaved.toLocaleString("en-NG");
    if (goalEl)  goalEl.textContent  = goal > 0 ? "₦" + goal.toLocaleString("en-NG") : "—";

    if (msgEl) {
        if (pct >= 100)      msgEl.textContent = "🎉 Goal reached!";
        else if (goal <= 0)  msgEl.textContent = "";
        else {
            var remaining = Math.max(0, goal - cycleSaved);
            msgEl.textContent = "₦" + remaining.toLocaleString("en-NG") + " to go";
        }
    }

    if (noGoalEl) {
        if (goal <= 0) noGoalEl.classList.remove("d-none");
        else           noGoalEl.classList.add("d-none");
    }

    // ---- Full History Table ----
    var tbody    = document.getElementById("savingsHistoryBody");
    var emptyEl  = document.getElementById("savingsHistoryEmpty");
    var tableEl  = document.getElementById("savingsHistoryTable");

    if (!tbody) return;

    tbody.innerHTML = "";

    if (!data.history.length) {
        if (emptyEl) emptyEl.classList.remove("d-none");
        if (tableEl) tableEl.style.display = "none";
        return;
    }

    if (emptyEl) emptyEl.classList.add("d-none");
    if (tableEl) tableEl.style.display = "";

    // Newest first
    data.history.slice().reverse().forEach(function (entry) {

        var isContrib   = entry.type === "contribute";
        var isInterest  = entry.type === "interest";
        var isWithdraw  = entry.type === "withdraw";

        var badgeClass  = isContrib ? "contribute" : isInterest ? "interest" : "withdraw";
        var badgeIcon   = isContrib ? "bi-arrow-up-circle-fill"
                        : isInterest ? "bi-star-fill"
                        : "bi-arrow-down-circle-fill";
        var badgeLabel  = isContrib ? "Contribution" : isInterest ? "Interest" : "Withdrawal";
        var amountSign  = isWithdraw ? "−" : "+";
        var amountColor = isWithdraw ? "#dc3545" : isInterest ? "#d97706" : "#198754";

        var dateObj = new Date(entry.date);
        var dateStr = dateObj.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
        var timeStr = dateObj.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

        var tr = document.createElement("tr");
        tr.innerHTML = `
            <td>
                <span class="contrib-type-badge ${badgeClass}">
                    <i class="bi ${badgeIcon}"></i>
                    ${badgeLabel}
                </span>
            </td>
            <td>
                <strong style="color:${amountColor};">
                    ${amountSign} ₦${entry.amount.toLocaleString("en-NG")}
                </strong>
            </td>
            <td style="font-size:13px; color:var(--muted);">${entry.note || "—"}</td>
            <td style="font-size:13px; white-space:nowrap;">
                ${dateStr}
                <small class="d-block text-muted">${timeStr}</small>
            </td>
            <td style="font-size:13px;">
                <strong>₦${entry.balanceAfter.toLocaleString("en-NG")}</strong>
            </td>
        `;
        tbody.appendChild(tr);
    });
}


// =========================================
// BOOTSTRAP CONFIRM MODAL HELPER
// Reuses the #confirmModal already in user.html
// =========================================

function showConfirmModal(message, onConfirm) {
    const modalEl  = document.getElementById("confirmModal");
    const msgEl    = document.getElementById("confirmModalMessage");
    const okBtn    = document.getElementById("confirmModalOk");
    if (!modalEl || !msgEl || !okBtn) {
        // Fallback if modal is somehow missing
        if (window.confirm(message)) onConfirm();
        return;
    }

    msgEl.textContent = message;

    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

    // Remove any previous listener to prevent stacking
    const newOk = okBtn.cloneNode(true);
    okBtn.parentNode.replaceChild(newOk, okBtn);

    newOk.addEventListener("click", function () {
        modal.hide();
        onConfirm();
    });

    modal.show();
}


// =========================================
// PAYMENT RECEIPT MODAL
// =========================================

function openPaymentReceipt(paymentId) {
    // Find payment from localStorage
    var payments = [];
    try { payments = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

    var payment = payments.find(function (p) { return p.id === paymentId; });
    if (!payment) return;

    var status = payment.status || "Upcoming";
    var displayStatus = (status === "Completed" || status === "completed") ? "Paid" : status;

    // ---- Status banner ----
    var banner   = document.getElementById("pmtStatusBanner");
    var iconEl   = document.getElementById("pmtStatusIcon");
    var textEl   = document.getElementById("pmtStatusText");

    if (banner && iconEl && textEl) {
        banner.className = "pmt-receipt-status-banner";
        if (status === "Paid" || status === "Completed" || status === "completed") {
            banner.classList.add("completed");
            iconEl.className = "bi bi-check-circle-fill";
            textEl.textContent = "Payment Paid";
        } else if (status === "Pending") {
            banner.classList.add("pending");
            iconEl.className = "bi bi-clock-fill";
            textEl.textContent = "Pending Verification";
        } else {
            banner.classList.add("upcoming");
            iconEl.className = "bi bi-calendar-event-fill";
            textEl.textContent = "Upcoming Payment";
        }
    }

    // ---- Reference (header + detail) ----
    var refEl       = document.getElementById("pmt-receipt-ref");
    var refDetailEl = document.getElementById("pmt-ref-detail");
    if (refEl)       refEl.textContent       = payment.id || "—";
    if (refDetailEl) refDetailEl.textContent = payment.id || "—";

    // ---- Amount ----
    var amountEl = document.getElementById("pmtReceiptAmount");
    if (amountEl) {
        amountEl.textContent = "₦" + Number(payment.amount || 0).toLocaleString("en-NG");
    }

    // ---- Payment name ----
    var nameEl = document.getElementById("pmt-payment-name");
    if (nameEl) nameEl.textContent = payment.payment || "Scheduled Contribution";

    // ---- Due date ----
    var dueDateEl = document.getElementById("pmt-due-date");
    if (dueDateEl) dueDateEl.textContent = formatUserDate(payment.date);

    // ---- Paid On (only show if paid) ----
    var paidAtRow = document.getElementById("pmt-paid-at-row");
    var paidAtEl  = document.getElementById("pmt-paid-at");
    if (payment.paidAt) {
        var paidDate = new Date(payment.paidAt);
        var paidStr  = paidDate.toLocaleDateString("en-GB", {
            day: "2-digit", month: "long", year: "numeric"
        }) + " at " + paidDate.toLocaleTimeString("en-GB", {
            hour: "2-digit", minute: "2-digit"
        });
        if (paidAtEl)  paidAtEl.textContent = paidStr;
        if (paidAtRow) paidAtRow.style.display = "";
    } else {
        if (paidAtRow) paidAtRow.style.display = "none";
    }

    // ---- Payment Method (only show if set) ----
    var methodRow = document.getElementById("pmt-method-row");
    var methodEl  = document.getElementById("pmt-method");
    if (payment.paymentMethod) {
        if (methodEl)  methodEl.textContent = payment.paymentMethod;
        if (methodRow) methodRow.style.display = "";
    } else {
        if (methodRow) methodRow.style.display = "none";
    }

    // ---- Card details (only show for ATM Card with stored card info) ----
    var cardRow = document.getElementById("pmt-card-row");
    var cardEl  = document.getElementById("pmt-card-detail");
    if (payment.paymentMethod === "ATM Card" && (payment.cardType || payment.cardLast)) {
        var cardStr = (payment.cardType || "") +
            (payment.cardLast ? "  ••••  " + payment.cardLast : "");
        if (cardEl)  cardEl.textContent = cardStr.trim();
        if (cardRow) cardRow.style.display = "";
    } else {
        if (cardRow) cardRow.style.display = "none";
    }

    // ---- Note (only show if set) ----
    var noteRow = document.getElementById("pmt-note-row");
    var noteEl  = document.getElementById("pmt-note");
    if (payment.paymentNote || payment.note) {
        if (noteEl)  noteEl.textContent = payment.paymentNote || payment.note;
        if (noteRow) noteRow.style.display = "";
    } else {
        if (noteRow) noteRow.style.display = "none";
    }

    // ---- Status detail ----
    var statusDetailEl = document.getElementById("pmt-status-detail");
    if (statusDetailEl) statusDetailEl.textContent = status;

    // ---- Generated timestamp ----
    var generatedEl = document.getElementById("pmt-receipt-generated");
    if (generatedEl) {
        generatedEl.textContent = "Printed: " + new Date().toLocaleDateString("en-GB", {
            day: "2-digit", month: "short", year: "numeric"
        });
    }

    // ---- Wire print button ----
    var printBtn = document.getElementById("printPaymentReceiptBtn");
    if (printBtn) {
        // Remove any previous listener to avoid stacking
        var newBtn = printBtn.cloneNode(true);
        printBtn.parentNode.replaceChild(newBtn, printBtn);

        newBtn.addEventListener("click", function () {
            var payment = payments.find(function (p) { return p.id === paymentId; });
            if (!payment) return;

            var status    = payment.status || "Upcoming";
            var isDark    = document.body.classList.contains("dark");

            // Status colour map
            var statusColours = {
                "Paid":      { bg: "#f0fdf4", color: "#16a34a", border: "#bbf7d0", icon: "✓" },
                "Completed": { bg: "#f0fdf4", color: "#16a34a", border: "#bbf7d0", icon: "✓" },
                "Pending":   { bg: "#fff7ed", color: "#d97706", border: "#fed7aa", icon: "⏳" },
                "Upcoming":  { bg: "#eff6ff", color: "#2563eb", border: "#bfdbfe", icon: "📅" }
            };
            var displayStatus = (status === "Completed" || status === "completed") ? "Paid" : status;
            var sc = statusColours[status] || statusColours["Upcoming"];

            // Build optional rows
            function optRow(label, value) {
                if (!value) return "";
                return '<tr>' +
                    '<td style="padding:10px 0;color:#6b7280;font-size:13px;border-bottom:1px solid #f1f5f9;width:45%;">' + label + '</td>' +
                    '<td style="padding:10px 0;font-weight:600;font-size:13px;border-bottom:1px solid #f1f5f9;text-align:right;">' + value + '</td>' +
                '</tr>';
            }

            var paidAtStr = "";
            if (payment.paidAt) {
                var pd = new Date(payment.paidAt);
                paidAtStr = pd.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }) +
                    " at " + pd.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
            }

            var cardStr = "";
            if (payment.paymentMethod === "ATM Card" && (payment.cardType || payment.cardLast)) {
                cardStr = (payment.cardType || "") + (payment.cardLast ? "  ••••  " + payment.cardLast : "");
            }

            var generatedStr = new Date().toLocaleDateString("en-GB", {
                day: "2-digit", month: "short", year: "numeric"
            });

            var html = '<!DOCTYPE html><html lang="en"><head>' +
                '<meta charset="UTF-8">' +
                '<title>Payment Receipt — ' + (payment.id || "") + '</title>' +
                '<style>' +
                    '* { box-sizing: border-box; margin: 0; padding: 0; }' +
                    'body { font-family: Arial, sans-serif; background: #fff; color: #172033; }' +
                    '.receipt { max-width: 460px; margin: 30px auto; border: 1px solid #e1e6ef; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,.10); }' +
                    '.receipt-header { background: linear-gradient(135deg,#0b2d89,#1a4fc4); color:#fff; padding:18px 22px; display:flex; align-items:center; gap:12px; }' +
                    '.receipt-header-icon { width:40px; height:40px; border-radius:10px; background:rgba(255,255,255,.15); display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0; }' +
                    '.receipt-header h2 { font-size:15px; font-weight:700; margin:0; }' +
                    '.receipt-header small { font-size:11px; opacity:.7; font-family:monospace; }' +
                    '.status-banner { display:flex; align-items:center; justify-content:center; gap:8px; padding:11px 20px; font-size:13px; font-weight:700; background:' + sc.bg + '; color:' + sc.color + '; border-bottom:1px solid ' + sc.border + '; }' +
                    '.brand { text-align:center; padding:16px 20px 4px; font-size:13px; font-weight:700; color:#0b2d89; letter-spacing:.06em; text-transform:uppercase; }' +
                    '.amount-wrap { text-align:center; padding:8px 20px 16px; }' +
                    '.amount-label { font-size:11px; color:#9ca3af; text-transform:uppercase; letter-spacing:.06em; margin-bottom:4px; }' +
                    '.amount { font-size:34px; font-weight:900; color:#172033; }' +
                    '.tear { border:none; border-top:2px dashed #d1d9e6; margin:0 20px 14px; }' +
                    '.details { padding:0 20px; background:#fff; }' +
                    '.details table { width:100%; border-collapse:collapse; }' +
                    '.footer { display:flex; justify-content:space-between; padding:12px 20px 18px; font-size:11px; color:#9ca3af; background:#fff; margin-top:4px; }' +
                    '@media print { body { -webkit-print-color-adjust:exact; print-color-adjust:exact; } .receipt { box-shadow:none; border:1px solid #ccc; } }' +
                '</style>' +
                '</head><body>' +
                '<div class="receipt">' +
                    '<div class="receipt-header">' +
                        '<div class="receipt-header-icon">🧾</div>' +
                        '<div><h2>Payment Receipt</h2><small>' + (payment.id || "") + '</small></div>' +
                    '</div>' +
                    '<div class="status-banner">' + sc.icon + '&nbsp;' + displayStatus + '</div>' +
                    '<div class="brand">🐷 AJO Savings</div>' +
                    '<div class="amount-wrap">' +
                        '<div class="amount-label">Payment Amount</div>' +
                        '<div class="amount">₦' + Number(payment.amount || 0).toLocaleString("en-NG") + '</div>' +
                    '</div>' +
                    '<hr class="tear">' +
                    '<div class="details"><table>' +
                        optRow("Reference",      payment.id || "—") +
                        optRow("Payment",        payment.payment || "Scheduled Contribution") +
                        optRow("Due Date",       payment.date ? new Date(payment.date + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }) : "—") +
                        optRow("Paid On",        paidAtStr) +
                        optRow("Method",         payment.paymentMethod || "") +
                        optRow("Card",           cardStr) +
                        optRow("Note",           payment.paymentNote || payment.note || "") +
                        optRow("Status",         status) +
                    '</table></div>' +
                    '<hr class="tear" style="margin-top:14px;">' +
                    '<div class="footer"><span>Printed: ' + generatedStr + '</span><span>AJO Savings Group</span></div>' +
                '</div>' +
                '<script>window.onload=function(){window.print();window.onafterprint=function(){window.close();};};<\/script>' +
                '</body></html>';

            var win = window.open("", "_blank", "width=560,height=750");
            if (win) {
                win.document.write(html);
                win.document.close();
            }
        });
    }

    // ---- Open modal ----
    var modalEl = document.getElementById("paymentReceiptModal");
    if (modalEl) bootstrap.Modal.getOrCreateInstance(modalEl).show();
}


// =========================================
// ACTIVITY REPORT MODAL
// =========================================

function openActivityReport() {
    var data    = getContribData();
    var user    = getStoredUser();
    var history = data.history.slice().reverse(); // newest first

    // ---- Subtitle ----
    var subtitleEl = document.getElementById("reportSubtitle");
    if (subtitleEl) {
        subtitleEl.textContent = (user.name || "Member") + "  ·  " +
            history.length + " entr" + (history.length !== 1 ? "ies" : "y");
    }

    // ---- Hide stat cards, goal section, chart section ----
    var statsEl     = document.getElementById("reportStats");
    var goalSection = document.getElementById("reportGoalSection");
    var chartWrap   = document.getElementById("reportChartWrap");

    if (statsEl)     statsEl.style.display     = "none";
    if (goalSection) goalSection.style.display  = "none";

    // Hide the chart's parent section (the wrapping .report-section div)
    if (chartWrap) {
        var chartSection = chartWrap.closest(".report-section");
        if (chartSection) chartSection.style.display = "none";
    }

    // ---- Full activity table ----
    var tbody   = document.getElementById("reportTableBody");
    var emptyEl = document.getElementById("reportTableEmpty");
    var tableEl = document.getElementById("reportTable");

    if (tbody) {
        tbody.innerHTML = "";

        if (!history.length) {
            if (tableEl) tableEl.style.display = "none";
            if (emptyEl) emptyEl.classList.remove("d-none");
        } else {
            if (tableEl) tableEl.style.display = "";
            if (emptyEl) emptyEl.classList.add("d-none");

            history.forEach(function (entry, idx) {
                var isContrib   = entry.type === "contribute";
                var isInterest  = entry.type === "interest";
                var isWithdraw  = entry.type === "withdraw";
                var badgeClass  = isContrib ? "contribute" : isInterest ? "interest" : "withdraw";
                var badgeIcon   = isContrib ? "bi-arrow-down-circle-fill"
                                : isInterest ? "bi-star-fill"
                                : "bi-arrow-up-circle-fill";
                var badgeLabel  = isContrib ? "Contribution" : isInterest ? "Interest" : "Withdrawal";
                var amountSign  = isWithdraw ? "−" : "+";
                var amountColor = isWithdraw ? "#dc2626" : isInterest ? "#d97706" : "#16a34a";

                var dateObj = new Date(entry.date);
                var dateStr = dateObj.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
                var timeStr = dateObj.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

                var tr = document.createElement("tr");
                tr.innerHTML =
                    '<td style="color:#9ca3af;font-size:12px;">' + (idx + 1) + '</td>' +
                    '<td>' +
                        '<span class="contrib-type-badge ' + badgeClass + '">' +
                            '<i class="bi ' + badgeIcon + '"></i> ' + badgeLabel +
                        '</span>' +
                    '</td>' +
                    '<td><strong style="color:' + amountColor + ';">' +
                        amountSign + ' ₦' + entry.amount.toLocaleString("en-NG") +
                    '</strong></td>' +
                    '<td style="color:#6b7280;font-size:12px;">' + escapeHtml(entry.note || "—") + '</td>' +
                    '<td style="font-size:12px;white-space:nowrap;">' +
                        dateStr + '<br><small style="color:#9ca3af;">' + timeStr + '</small>' +
                    '</td>' +
                    '<td><strong>₦' + entry.balanceAfter.toLocaleString("en-NG") + '</strong></td>';
                tbody.appendChild(tr);
            });
        }
    }

    // ---- Footer timestamp ----
    var footerEl = document.getElementById("reportGeneratedAt");
    if (footerEl) {
        footerEl.textContent = "Generated: " + new Date().toLocaleString("en-GB", {
            day: "2-digit", month: "short", year: "numeric",
            hour: "2-digit", minute: "2-digit"
        });
    }

    // ---- Open modal ----
    var modalEl = document.getElementById("activityReportModal");
    if (modalEl) bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

// Helper — build a stat card HTML string
function buildReportStat(iconClass, icon, label, value, sub) {
    return '<div class="report-stat-card">' +
        '<div class="report-stat-icon ' + iconClass + '">' +
            '<i class="bi ' + icon + '"></i>' +
        '</div>' +
        '<div class="report-stat-label">' + label + '</div>' +
        '<div class="report-stat-value">' + value + '</div>' +
        (sub ? '<div class="report-stat-sub">' + sub + '</div>' : '') +
    '</div>';
}

// Helper — goal percentage (capped at 100)
function goalPct(balance, goal) {
    if (!goal || goal <= 0) return 0;
    return Math.min(100, Math.round((balance / goal) * 100));
}

// Wire up report button and print button
document.addEventListener("DOMContentLoaded", function () {
    var reportBtn = document.getElementById("activityReportBtn");
    if (reportBtn) {
        reportBtn.addEventListener("click", openActivityReport);
    }

    var printBtn = document.getElementById("printReportBtn");
    if (printBtn) {
        printBtn.addEventListener("click", function () { window.print(); });
    }
});


// =========================================
// CONTRIBUTION RECEIPT HISTORY MODAL
// =========================================

function openContribHistory() {
    var data    = getContribData();
    // Full history newest-first (contributions AND withdrawals)
    var history = data.history.slice().reverse();

    var countEl  = document.getElementById("contribReceiptCount");
    var tbody    = document.getElementById("activityLogBody");
    var emptyEl  = document.getElementById("activityLogEmpty");
    var countTag = document.getElementById("activityLogCount");
    var filterEl = document.getElementById("activityLogFilter");
    var searchEl = document.getElementById("activityLogSearch");
    var exportBtn = document.getElementById("activityLogExportBtn");

    if (!tbody) return;

    // Update subtitle
    if (countEl) {
        countEl.textContent = history.length + " entr" + (history.length !== 1 ? "ies" : "y") + " on record";
    }

    function renderRows() {
        var filterVal = filterEl ? filterEl.value : "all";
        var searchVal = searchEl ? searchEl.value.toLowerCase().trim() : "";

        var filtered = history.filter(function (e) {
            var typeMatch = filterVal === "all" || e.type === filterVal;
            var searchMatch = !searchVal || [
                e.note || "", e.type || "", String(e.amount || ""), String(e.balanceAfter || "")
            ].join(" ").toLowerCase().includes(searchVal);
            return typeMatch && searchMatch;
        });

        if (countTag) {
            countTag.textContent = filtered.length + " result" + (filtered.length !== 1 ? "s" : "");
        }

        if (!filtered.length) {
            tbody.innerHTML = "";
            if (emptyEl) emptyEl.classList.remove("d-none");
            return;
        }
        if (emptyEl) emptyEl.classList.add("d-none");

        tbody.innerHTML = filtered.map(function (e, i) {
            var isContrib  = e.type === "contribute";
            var isInterest = e.type === "interest";
            var isWithdraw = e.type === "withdraw";
            var dateObj    = new Date(e.date);
            var dateStr    = dateObj.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
            var timeStr    = dateObj.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
            var amtStr     = isWithdraw
                ? "−₦" + Number(e.amount || 0).toLocaleString("en-NG")
                : "+₦" + Number(e.amount || 0).toLocaleString("en-NG");
            var balStr     = "₦" + Number(e.balanceAfter || 0).toLocaleString("en-NG");
            var amtColor   = isWithdraw ? "#dc2626" : isInterest ? "#d97706" : "#16a34a";
            var badgeBg    = isWithdraw ? "#fee2e2" : isInterest ? "#fffbeb" : "#dcfce7";
            var badgeColor = isWithdraw ? "#b91c1c" : isInterest ? "#92620a" : "#15803d";
            var badgeBorder = isInterest ? "1px solid #fde68a" : "none";
            var badgeText  = isWithdraw ? "Withdrawal" : isInterest ? "Interest" : "Contribution";
            var badgeIcon  = isWithdraw ? "bi-arrow-up-circle-fill"
                           : isInterest ? "bi-star-fill"
                           : "bi-arrow-down-circle-fill";
            var rowBg      = i % 2 === 0 ? "#fff" : "#f9fafb";

            return '<tr style="background:' + rowBg + ';border-bottom:1px solid #f1f5f9;">' +
                '<td style="padding:10px 16px;color:#9ca3af;">' + (i + 1) + '</td>' +
                '<td style="padding:10px 16px;">' +
                    '<span style="background:' + badgeBg + ';color:' + badgeColor + ';border:' + badgeBorder + ';font-size:11px;font-weight:700;padding:3px 9px;border-radius:20px;white-space:nowrap;">' +
                        '<i class="bi ' + badgeIcon + ' me-1"></i>' + badgeText +
                    '</span>' +
                '</td>' +
                '<td style="padding:10px 16px;color:#374151;max-width:220px;">' +
                    '<span style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">' +
                        escapeHtml(e.note || "—") +
                    '</span>' +
                '</td>' +
                '<td style="padding:10px 16px;font-weight:700;color:' + amtColor + ';white-space:nowrap;">' + amtStr + '</td>' +
                '<td style="padding:10px 16px;color:#0b2d89;font-weight:600;white-space:nowrap;">' + balStr + '</td>' +
                '<td style="padding:10px 16px;color:#6b7280;white-space:nowrap;">' + dateStr + ' <span style="color:#9ca3af;">' + timeStr + '</span></td>' +
            '</tr>';
        }).join("");
    }

    // Wire up filter + search (clone to remove old listeners)
    // IMPORTANT: reassign the local variables to the new clones so the
    // renderRows closure reads the correct (live) DOM nodes.
    if (filterEl) {
        var newFilter = filterEl.cloneNode(true);
        filterEl.parentNode.replaceChild(newFilter, filterEl);
        newFilter.value = "all";
        filterEl = newFilter;                       // ← point closure at new node
        newFilter.addEventListener("input", renderRows);
        newFilter.addEventListener("change", renderRows);
    }
    if (searchEl) {
        var newSearch = searchEl.cloneNode(true);
        searchEl.parentNode.replaceChild(newSearch, searchEl);
        newSearch.value = "";
        searchEl = newSearch;                       // ← point closure at new node
        newSearch.addEventListener("input",  renderRows);
        newSearch.addEventListener("change", renderRows);
    }

    // Wire up CSV export
    if (exportBtn) {
        var newExport = exportBtn.cloneNode(true);
        exportBtn.parentNode.replaceChild(newExport, exportBtn);
        newExport.addEventListener("click", function () {
            var rows = [["#", "Type", "Note", "Amount", "Balance After", "Date", "Time"]];
            history.forEach(function (e, i) {
                var d = new Date(e.date);
                rows.push([
                    i + 1,
                    e.type === "contribute" ? "Contribution" : "Withdrawal",
                    '"' + (e.note || "").replace(/"/g, '""') + '"',
                    (e.type === "contribute" ? "+" : "-") + (e.amount || 0),
                    e.balanceAfter || 0,
                    d.toLocaleDateString("en-GB"),
                    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
                ]);
            });
            var csv = rows.map(function (r) { return r.join(","); }).join("\n");
            var blob = new Blob([csv], { type: "text/csv" });
            var a    = document.createElement("a");
            a.href   = URL.createObjectURL(blob);
            a.download = "activity-log-" + new Date().toISOString().slice(0, 10) + ".csv";
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(a.href);
        });
    }

    renderRows();

    // Open the modal
    var modalEl = document.getElementById("contribHistoryModal");
    if (modalEl) {
        bootstrap.Modal.getOrCreateInstance(modalEl).show();
    }
}

// Wire up the View All button once DOM is ready
document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("viewAllContribsBtn");
    if (btn) {
        btn.addEventListener("click", openContribHistory);
    }
});


// =========================================
// NOTIFICATION SYSTEM
// =========================================

// ---- Storage helpers ----

function getNotifPrefs() {
    var base = "notifPrefs";
    var key  = userKey(base);
    try {
        return JSON.parse(localStorage.getItem(key)) || {
            paymentDue:      true,
            contribution:    true,
            paymentRecorded: true,
            goalReached:     true,
            daysBefore:      7
        };
    } catch (e) {
        return { paymentDue: true, contribution: true, paymentRecorded: true, goalReached: true, daysBefore: 7 };
    }
}

function getStoredNotifs() {
    try {
        return JSON.parse(localStorage.getItem(userKey("notifList"))) || [];
    } catch (e) { return []; }
}

function saveNotifs(list) {
    localStorage.setItem(userKey("notifList"), JSON.stringify(list));
}

// ---- Add a notification (avoids exact duplicates on same day) ----

function addNotif(type, title, message) {
    var list  = getStoredNotifs();
    var today = new Date().toISOString().slice(0, 10);

    // Deduplicate: same type+title on the same calendar day = skip
    var duplicate = list.find(function (n) {
        return n.type === type &&
               n.title === title &&
               n.createdAt.slice(0, 10) === today;
    });
    if (duplicate) return;

    list.unshift({
        id:        "N-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        type:      type,       // "due" | "paid" | "contrib" | "goal" | "info"
        title:     title,
        message:   message,
        createdAt: new Date().toISOString(),
        read:      false
    });

    // Keep at most 50 notifications
    if (list.length > 50) list = list.slice(0, 50);

    saveNotifs(list);
}

// ---- Render the panel ----

function renderNotifPanel() {
    var list      = getStoredNotifs();
    var listEl    = document.getElementById("notifList");
    var emptyEl   = document.getElementById("notifEmpty");
    var badgeEl   = document.getElementById("notifBadge");

    if (!listEl) return;

    // Count unread
    var unread = list.filter(function (n) { return !n.read; }).length;

    // Sync both desktop and mobile badges
    ['notifBadge', 'notifBadgeMobile'].forEach(function (id) {
        var b = document.getElementById(id);
        if (b) {
            b.textContent   = unread > 9 ? '9+' : String(unread);
            b.style.display = unread > 0 ? 'block' : 'none';
        }
    });

    // Clear existing items (keep empty placeholder)
    Array.from(listEl.querySelectorAll(".notif-item")).forEach(function (el) {
        el.remove();
    });

    if (!list.length) {
        if (emptyEl) emptyEl.style.display = "flex";
        return;
    }

    if (emptyEl) emptyEl.style.display = "none";

    var iconMap = {
        due:    { cls: "due",    icon: "bi-calendar-event-fill" },
        paid:   { cls: "paid",   icon: "bi-check-circle-fill"   },
        contrib:{ cls: "contrib",icon: "bi-cash-stack"          },
        goal:   { cls: "goal",   icon: "bi-trophy-fill"         },
        info:   { cls: "info",   icon: "bi-info-circle-fill"    }
    };

    list.forEach(function (notif) {
        var cfg      = iconMap[notif.type] || iconMap.info;
        var timeAgo  = formatTimeAgo(notif.createdAt);

        var item = document.createElement("div");
        item.className = "notif-item" + (notif.read ? "" : " unread");
        item.dataset.id = notif.id;

        item.innerHTML =
            '<div class="notif-item-icon ' + cfg.cls + '">' +
                '<i class="bi ' + cfg.icon + '"></i>' +
            '</div>' +
            '<div class="notif-item-body">' +
                '<p class="notif-item-title">' + escapeHtml(notif.title) + '</p>' +
                '<p class="notif-item-msg">'   + escapeHtml(notif.message) + '</p>' +
            '</div>' +
            '<span class="notif-item-time">' + timeAgo + '</span>';

        // Mark as read on click
        item.addEventListener("click", function () {
            markNotifRead(notif.id);
        });

        listEl.appendChild(item);
    });
}

// ---- Mark one notification as read ----

function markNotifRead(id) {
    var list = getStoredNotifs();
    list.forEach(function (n) {
        if (n.id === id) n.read = true;
    });
    saveNotifs(list);
    renderNotifPanel();
}

// ---- Mark all as read ----

function markAllNotifsRead() {
    var list = getStoredNotifs();
    list.forEach(function (n) { n.read = true; });
    saveNotifs(list);
    renderNotifPanel();
}

// ---- Clear all ----

function clearAllNotifs() {
    saveNotifs([]);
    renderNotifPanel();
}

// ---- Time-ago helper ----

function formatTimeAgo(isoString) {
    var diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
    if (diff < 60)      return "Just now";
    if (diff < 3600)    return Math.floor(diff / 60) + "m ago";
    if (diff < 86400)   return Math.floor(diff / 3600) + "h ago";
    return Math.floor(diff / 86400) + "d ago";
}

// ---- HTML escape ----

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// ---- Check due payments and generate notifications ----

function checkPaymentNotifications() {
    var prefs = getNotifPrefs();
    if (!prefs.paymentDue) return;

    var payments = [];
    try { payments = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var threshold = prefs.daysBefore || 7;

    payments.forEach(function (p) {
        if (p.status === "Paid" || p.status === "Completed" || p.status === "completed") return;
        if (!p.date) return;

        var due  = new Date(p.date + "T00:00:00");
        due.setHours(0, 0, 0, 0);
        var daysLeft = Math.round((due - today) / 86400000);

        if (daysLeft < 0) {
            // Overdue
            addNotif(
                "due",
                "Payment Overdue",
                (p.payment || "A payment") + " was due " + Math.abs(daysLeft) +
                    " day" + (Math.abs(daysLeft) !== 1 ? "s" : "") + " ago — ₦" +
                    Number(p.amount || 0).toLocaleString("en-NG") + "."
            );
        } else if (daysLeft === 0) {
            addNotif(
                "due",
                "Payment Due Today",
                (p.payment || "A payment") + " of ₦" +
                    Number(p.amount || 0).toLocaleString("en-NG") + " is due today."
            );
        } else if (daysLeft <= threshold) {
            addNotif(
                "due",
                "Upcoming Payment",
                (p.payment || "A payment") + " of ₦" +
                    Number(p.amount || 0).toLocaleString("en-NG") +
                    " is due in " + daysLeft + " day" + (daysLeft !== 1 ? "s" : "") + "."
            );
        }
    });
}

// ---- Check goal and generate notification ----

function checkGoalNotification() {
    var prefs = getNotifPrefs();
    if (!prefs.goalReached) return;

    var data = getContribData();
    if (!data.goal || data.goal <= 0) return;

    var balance = getContribBalance(data);
    if (balance >= data.goal) {
        addNotif(
            "goal",
            "Savings Goal Reached! 🎉",
            "You have reached your savings goal of ₦" +
                data.goal.toLocaleString("en-NG") + ". Great work!"
        );
    }
}

// =========================================
// DEADLINE EXPIRATION
// =========================================
// Scans scheduledPayments for any payment
// whose deadline has PASSED (deadline < today)
// and whose status is NOT Paid/Completed.
// Marks those as 'Expired' locally and fires
// a background PATCH to the server.
// NEVER touches paid/completed entries.
// Returns count of newly expired payments.
// =========================================

function checkDeadlineExpiration() {
    var payments = [];
    try { payments = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

    var today = new Date();
    today.setHours(0, 0, 0, 0);

    var expiredIds  = [];
    var expiredAt   = new Date().toISOString();
    var changed     = false;

    var updated = payments.map(function (p) {
        // Skip if already paid, completed, or already expired
        var s = (p.status || "").toLowerCase();
        if (s === "paid" || s === "completed" || s === "expired") return p;

        // Skip if no deadline set
        if (!p.deadline) return p;

        var deadlineDate = new Date(p.deadline + "T23:59:59");
        if (deadlineDate < today) {
            expiredIds.push(p.id);
            changed = true;
            return Object.assign({}, p, { status: "Expired", expiredAt: expiredAt });
        }
        return p;
    });

    if (!changed) return 0;

    // Write updated payments back to localStorage
    localStorage.setItem(userKey("scheduledPayments"), JSON.stringify(updated));

    // Persist to server in the background — fire and forget
    fetch("http://localhost:3000/expire-payments", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ ids: expiredIds, expiredAt: expiredAt })
    }).catch(function () { /* server offline — localStorage is source of truth */ });

    // Also PATCH the user's server payment records via syncToServer
    syncToServer();

    // Refresh UI to remove expired payments from active views
    loadPaymentScheduleTable();
    loadMyPaymentsTable();
    loadDashboardOverview();

    // Add a one-time expiration notification per plan
    var plansSeen = {};
    updated.filter(function (p) {
        return p.status === "Expired" && expiredIds.indexOf(p.id) !== -1;
    }).forEach(function (p) {
        var planKey = p.planId || p.deadline || "default";
        if (plansSeen[planKey]) return;
        plansSeen[planKey] = true;

        addNotif(
            "info",
            "Contribution Closed",
            "The deadline for \"" + (p.planName || "your savings plan") +
            "\" has passed (" + new Date(p.deadline + "T00:00:00")
                .toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" }) +
            "). Outstanding unpaid payments have been cleared from your dashboard."
        );
    });

    renderNotifPanel();
    return expiredIds.length;
}


// =========================================
// DEADLINE REMINDER NOTIFICATIONS
// =========================================
// Fires a 'deadline' type notification when:
//   - A payment has a deadline
//   - The deadline is within the reminder window (default 7 days)
//   - The payment is still unpaid
//   - The same planId has NOT already been reminded today
// =========================================

function checkDeadlineReminders() {
    var payments = [];
    try { payments = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

    var today = new Date();
    today.setHours(0, 0, 0, 0);

    var prefs   = getNotifPrefs();
    var window_ = prefs.daysBefore || 7;    // reminder window in days

    // Group unpaid payments by planId so we send one reminder per plan
    var planMap = {};
    payments.forEach(function (p) {
        var s = (p.status || "").toLowerCase();
        if (s === "paid" || s === "completed" || s === "expired") return;
        if (!p.deadline) return;

        var deadlineDate = new Date(p.deadline + "T00:00:00");
        var daysLeft     = Math.round((deadlineDate - today) / 86400000);
        if (daysLeft < 0 || daysLeft > window_) return;   // outside reminder window

        var key = p.planId || p.deadline;
        if (!planMap[key]) {
            planMap[key] = {
                planName:  p.planName || "your savings plan",
                deadline:  p.deadline,
                daysLeft:  daysLeft,
                unpaidAmt: 0,
                count:     0
            };
        }
        planMap[key].unpaidAmt += Number(p.amount || 0);
        planMap[key].count++;
    });

    Object.keys(planMap).forEach(function (key) {
        var info     = planMap[key];
        var dlStr    = new Date(info.deadline + "T00:00:00")
            .toLocaleDateString("en-GB", { day:"2-digit", month:"long", year:"numeric" });
        var urgency  = info.daysLeft === 0 ? "today!" : "in " + info.daysLeft + " day" + (info.daysLeft !== 1 ? "s" : "") + ".";
        var title    = "Deadline Approaching: " + info.planName;
        var message  = "Reminder: The deadline for \"" + info.planName + "\" is " + urgency +
            " You have " + info.count + " outstanding payment" + (info.count !== 1 ? "s" : "") +
            " (₦" + info.unpaidAmt.toLocaleString("en-NG") + ") due before " + dlStr + ". Please complete your payment.";

        // addNotif already deduplicates same type+title per calendar day
        addNotif("due", title, message);
    });
}


// ---- Wire up bell button + panel toggle ----

function initNotifBell() {
    // Wire both desktop and mobile bells
    var bells = [
        { btnId: 'notifBellBtn',       badgeId: 'notifBadge',       panelId: 'notifPanel' },
        { btnId: 'notifBellBtnMobile', badgeId: 'notifBadgeMobile', panelId: 'notifPanel' }
    ];

    var panel   = document.getElementById('notifPanel');
    var clearBtn = document.getElementById('notifClearBtn');

    if (!panel) return;

    bells.forEach(function (b) {
        var btn   = document.getElementById(b.btnId);
        var badge = document.getElementById(b.badgeId);

        if (!btn) return;

        // Keep mobile badge in sync with desktop badge count
        if (badge) {
            var list   = getStoredNotifs();
            var unread = list.filter(function (n) { return !n.read; }).length;
            badge.textContent  = unread > 9 ? '9+' : String(unread);
            badge.style.display = unread > 0 ? 'block' : 'none';
        }

        btn.addEventListener('click', function (e) {
            e.stopPropagation();

            // Move panel next to whichever bell was clicked
            var wrap = btn.parentElement;
            if (wrap && !wrap.contains(panel)) {
                wrap.appendChild(panel);
            }

            var isOpen = panel.classList.contains('open');
            panel.classList.toggle('open', !isOpen);

            if (!isOpen) markAllNotifsRead();
        });
    });

    // Close panel when clicking outside
    document.addEventListener('click', function (e) {
        var bellBtns = document.querySelectorAll('#notifBellBtn, #notifBellBtnMobile');
        var clickedBell = false;
        bellBtns.forEach(function (b) { if (b.contains(e.target)) clickedBell = true; });

        if (!panel.contains(e.target) && !clickedBell) {
            panel.classList.remove('open');
        }
    });

    // Clear all button
    if (clearBtn) {
        clearBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            clearAllNotifs();
        });
    }
}

// ---- Bootstrap entry point ----
// Called from DOMContentLoaded in the existing code block.

document.addEventListener("DOMContentLoaded", function () {
    // Run deadline expiration FIRST (clears expired payments before anything renders)
    checkDeadlineExpiration();

    // Then check due-date notifications and deadline reminders
    checkPaymentNotifications();
    checkDeadlineReminders();
    checkGoalNotification();

    // Render the panel with whatever is stored
    renderNotifPanel();

    // Wire up the bell
    initNotifBell();
});
