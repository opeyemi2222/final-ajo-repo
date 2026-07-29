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
    // Find the sidebar/nav button for this tab
    const tabButton = document.querySelector('[data-bs-target="#' + tabId + '"]');
    if (!tabButton) return;

    // Activate the Bootstrap pill tab
    new bootstrap.Tab(tabButton).show();

    // Close mobile sidebar if it's open
    const sidebar = document.getElementById("dashboardSidebar");
    const overlay = document.getElementById("sidebarOverlay");
    if (sidebar && overlay) {
        setTimeout(function () {
            sidebar.classList.remove("show");
            overlay.classList.remove("show");
        }, 150);
    }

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

    let payments = [];
    try { payments = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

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
        if (dominantFreq === "Daily")       periodLabel = "Day";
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
        const note   = payment.note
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
        tr.innerHTML = `
            <td><strong>${payment.payment || "Scheduled Contribution"}</strong>${note}</td>
            <td>₦${Number(payment.amount || 0).toLocaleString("en-NG")}</td>
            <td style="font-size:13px;">${periodVal}</td>
            <td><span class="status ${status.toLowerCase()}">${status}</span></td>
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

    let payments = [];
    try { payments = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

    // Only show Pending and Completed
    const visible = payments.filter(function (p) {
        return p.status === "Pending" || p.status === "Completed";
    });

    tbody.innerHTML = "";

    if (!visible.length) {
        if (emptyState) emptyState.classList.remove("d-none");
        return;
    }

    if (emptyState) emptyState.classList.add("d-none");

    visible.forEach(function (payment) {
        const status      = payment.status;
        const statusClass = status === "Completed" ? "active" : "pending";
        const date        = payment.paidAt
            ? formatUserDate(payment.paidAt.slice(0, 10))
            : formatUserDate(payment.date);

        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td><strong>${payment.payment || "Scheduled Contribution"}</strong></td>
            <td><small class="text-muted">${payment.id || "—"}</small></td>
            <td><strong>₦${Number(payment.amount || 0).toLocaleString("en-NG")}</strong></td>
            <td>${date}</td>
            <td><span class="status ${statusClass}">${status}</span></td>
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
            if (target === "#savings")       loadMySavingsTab();
            if (target === "#dashboard")     loadDashboardOverview();
        });
    });

    // ===== SIDEBAR =====
    const sidebar    = document.getElementById("dashboardSidebar");
    const menuButton = document.getElementById("dashboardMenuBtn");
    const overlay    = document.getElementById("sidebarOverlay");

    if (menuButton && sidebar && overlay) {
        menuButton.addEventListener("click", function () {
            sidebar.classList.add("show");
            overlay.classList.add("show");
        });

        overlay.addEventListener("click", function () {
            sidebar.classList.remove("show");
            overlay.classList.remove("show");
        });
    }

    // Close sidebar when a nav tab is clicked on mobile
    // Delay the close slightly so Bootstrap can activate the tab first
    document.querySelectorAll(".dashboard-tabs .nav-link").forEach(function (link) {
        link.addEventListener("click", function () {
            if (window.innerWidth <= 991 && sidebar && overlay) {
                setTimeout(function () {
                    sidebar.classList.remove("show");
                    overlay.classList.remove("show");
                }, 150);
            }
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
        setTimeout(function () { openTab(hash); }, 100);
    }

});


// =========================================
// CONTRIBUTIONS — STORAGE HELPERS
// =========================================

function getContribData() {
    try {
        return JSON.parse(localStorage.getItem(userKey("contribData"))) || {
            goal: 0,
            history: []   // { id, type:"contribute"|"withdraw", amount, note, date, balanceAfter }
        };
    } catch (e) {
        return { goal: 0, history: [] };
    }
}

function saveContribData(data) {
    localStorage.setItem(userKey("contribData"), JSON.stringify(data));
}

function getContribBalance(data) {
    return data.history.reduce(function (bal, entry) {
        return entry.type === "contribute"
            ? bal + entry.amount
            : bal - entry.amount;
    }, 0);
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
                id:            "PAY-" + (Date.now() + i),
                payment:       "Due " + fmtShort(payDate),
                amount:        plan.perPayment,
                frequency:     plan.frequency,
                date:          toDateStr(payDate),
                note:          plan.frequency + " payment — plan started " +
                                new Date(plan.startDate + "T00:00:00")
                                    .toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" }),
                status:        "Upcoming",
                createdAt:     new Date().toISOString(),
                _planGenerated: true   // flag so re-activating a plan can clean up old ones
            });
        }

        // Newest first: plan payments at the top
        var allPayments = newPayments.concat(kept);
        localStorage.setItem(userKey("scheduledPayments"), JSON.stringify(allPayments));

        // Save goal + plan config to contribData
        var data = getContribData();
        data.goal = plan.goal;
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
    ["goalAmountInput", "planDurationNum", "planDurationUnit",
     "planFrequency", "planStartDate"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) {
            el.addEventListener("input",  renderPlanPreview);
            el.addEventListener("change", renderPlanPreview);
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
// CONTRIBUTIONS — PROGRESS BAR
// =========================================

function renderContribProgress(data) {
    const goal    = data.goal || 0;
    const balance = Math.max(0, getContribBalance(data));
    const pct     = goal > 0 ? Math.min(100, Math.round((balance / goal) * 100)) : 0;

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
    if (saved)  saved.textContent  = "₦" + balance.toLocaleString("en-NG");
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

        const fullyWithdrawn = balance === 0;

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
                            'You still have <strong>₦' + balance.toLocaleString("en-NG") + '</strong> in your balance. ' +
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
                : "Start a new savings cycle? Your current balance of ₦" +
                  balance.toLocaleString("en-NG") + " will carry over and your history will be kept.";

            showConfirmModal(confirmMsg, function () {
                const d = getContribData();
                d.goal = 0;           // reset goal only — history stays intact
                saveContribData(d);

                // Clear goal input so user types a fresh amount
                const goalInput = document.getElementById("goalAmountInput");
                if (goalInput) goalInput.value = "";

                renderContribTab();

                const msg = fullyWithdrawn
                    ? "New cycle started! Set a new goal to begin saving."
                    : "New cycle started! Your ₦" + balance.toLocaleString("en-NG") +
                      " balance has carried over. Set a new goal to continue.";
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
        const isContrib = entry.type === "contribute";

        const badgeClass = isContrib ? "contribute" : "withdraw";
        const badgeIcon  = isContrib ? "bi-arrow-up-circle-fill" : "bi-arrow-down-circle-fill";
        const badgeLabel = isContrib ? "Contribute" : "Withdraw";

        const amountText = (isContrib ? "+" : "−") +
            " ₦" + entry.amount.toLocaleString("en-NG");
        const amountColor = isContrib ? "#198754" : "#dc3545";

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
// CONTRIBUTIONS — FULL RENDER
// =========================================

function renderContribTab() {
    const data = getContribData();
    renderContribProgress(data);
    renderContribStats(data);
    renderContribHistory(data);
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
// Opens the withdrawal method modal instead
// of processing inline. The actual record is
// written only after method is confirmed.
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

    // Open withdrawal method modal
    openWithdrawMethodModal(amount, noteInput ? noteInput.value.trim() : "");
}


// =========================================
// WITHDRAWAL METHOD MODAL
// =========================================

function openWithdrawMethodModal(amount, note) {
    var user = getStoredUser();
    var name = user.name || "Member";

    // Reset to step 1
    showWdStep("step1");

    // Populate header amount
    var amtLabel = document.getElementById("wdAmountLabel");
    if (amtLabel) amtLabel.textContent = "₦" + amount.toLocaleString("en-NG") + " — " + name;

    // Show/hide cash block for amounts over 50,000
    var cashBlockedAlert = document.getElementById("wdCashBlockedAlert");
    var cashTile         = document.getElementById("wdPickCash");
    var overLimit        = amount > 50000;

    if (cashBlockedAlert) cashBlockedAlert.classList.toggle("d-none", !overLimit);
    if (cashTile) {
        cashTile.disabled = overLimit;
        cashTile.style.opacity = overLimit ? "0.45" : "";
        cashTile.style.cursor  = overLimit ? "not-allowed" : "";
    }

    // ---- Cash tile ----
    var pickCash = document.getElementById("wdPickCash");
    if (pickCash) {
        pickCash.onclick = function () {
            if (overLimit) return;
            showWdStep("cash");

            // Processing time copy
            var days = amount <= 10000 ? "1 business day"
                     : amount <= 30000 ? "1–2 business days"
                     : "2–3 business days";

            var cashInfo = document.getElementById("wdCashInfo");
            if (cashInfo) {
                cashInfo.innerHTML =
                    '<div class="wd-cash-card">' +
                        '<i class="bi bi-clock-history"></i>' +
                        '<div>' +
                            '<strong>Processing time: ' + days + '</strong>' +
                            '<p>' + name + ', your cash withdrawal of <strong>₦' +
                            amount.toLocaleString("en-NG") + '</strong> will be ' +
                            'ready for collection in <strong>' + days + '</strong>. ' +
                            'The AJO administrator will contact you once it\'s ready.</p>' +
                        '</div>' +
                    '</div>';
            }
        };
    }

    // ---- Transfer tile ----
    var pickTransfer = document.getElementById("wdPickTransfer");
    if (pickTransfer) {
        pickTransfer.onclick = function () { showWdStep("transfer"); };
    }

    // ---- Back buttons ----
    var backFromCash = document.getElementById("wdBackFromCash");
    if (backFromCash) backFromCash.onclick = function () { showWdStep("step1"); };

    var backFromTransfer = document.getElementById("wdBackFromTransfer");
    if (backFromTransfer) backFromTransfer.onclick = function () { showWdStep("step1"); };

    // ---- Confirm cash ----
    var confirmCash = document.getElementById("wdConfirmCash");
    if (confirmCash) {
        confirmCash.onclick = function () {
            recordWithdrawal(amount, note, "Cash");
            showWdSuccess(
                "Cash Request Submitted",
                "Your cash withdrawal of ₦" + amount.toLocaleString("en-NG") +
                " has been logged. The AJO administrator will contact you shortly.",
                "cash"
            );
        };
    }

    // ---- Confirm transfer ----
    var confirmTransfer = document.getElementById("wdConfirmTransfer");
    if (confirmTransfer) {
        confirmTransfer.onclick = function () {
            var accName   = (document.getElementById("wdAccountName")   || {}).value || "";
            var accNumber = (document.getElementById("wdAccountNumber") || {}).value || "";
            var bankName  = (document.getElementById("wdBankName")      || {}).value || "";
            var whatsapp  = (document.getElementById("wdWhatsapp")      || {}).value || "";

            if (!accName.trim())   { showContribAlert("Please enter your account name.",   "error"); return; }
            if (accNumber.trim().length < 10) { showContribAlert("Please enter a valid 10-digit account number.", "error"); return; }
            if (!bankName.trim())  { showContribAlert("Please enter your bank name.",      "error"); return; }
            if (!whatsapp.trim())  { showContribAlert("Please enter your WhatsApp number.", "error"); return; }

            var transferNote = note + (note ? " | " : "") +
                "Transfer to: " + accName.trim() + ", " + bankName.trim() + " — " + accNumber.trim() +
                " | WhatsApp: " + whatsapp.trim();

            recordWithdrawal(amount, transferNote, "Bank Transfer");
            showWdSuccess(
                "Transfer Request Submitted",
                "Your transfer request of ₦" + amount.toLocaleString("en-NG") +
                " has been logged. We'll reach you on WhatsApp (" + whatsapp.trim() +
                ") for a quick video call to confirm your identity before processing.",
                "transfer"
            );
        };
    }

    // Open modal
    var modalEl = document.getElementById("withdrawMethodModal");
    if (modalEl) bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

function showWdStep(step) {
    var steps = { step1: "wdStep1", cash: "wdStepCash", transfer: "wdStepTransfer", success: "wdStepSuccess" };
    Object.keys(steps).forEach(function (k) {
        var el = document.getElementById(steps[k]);
        if (el) el.classList.toggle("d-none", k !== step);
    });
}

function showWdSuccess(title, msg, type) {
    showWdStep("success");
    var iconEl  = document.getElementById("wdSuccessIcon");
    var titleEl = document.getElementById("wdSuccessTitle");
    var msgEl   = document.getElementById("wdSuccessMsg");

    if (iconEl) {
        iconEl.className = "wd-success-icon " + (type === "cash" ? "cash" : "transfer");
    }
    if (titleEl) titleEl.textContent = title;
    if (msgEl)   msgEl.textContent   = msg;

    // Clear inputs
    var amountInput = document.getElementById("contribAmountInput");
    var noteInput   = document.getElementById("contribNoteInput");
    if (amountInput) amountInput.value = "";
    if (noteInput)   noteInput.value   = "";

    // Clear transfer form
    ["wdAccountName","wdAccountNumber","wdBankName","wdWhatsapp"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.value = "";
    });

    // Auto-close modal after 4 seconds
    setTimeout(function () {
        var modalEl = document.getElementById("withdrawMethodModal");
        if (modalEl) {
            var m = bootstrap.Modal.getInstance(modalEl);
            if (m) m.hide();
        }
    }, 4000);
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
    saveContribData(data);
    renderContribTab();
    loadDashboardOverview();
    showContribAlert("Withdrawal of ₦" + amount.toLocaleString("en-NG") + " via " + method + " recorded.", "warning");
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

    // ---- Chart — last 6 months of contributions ----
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
    var payments = [];
    try { payments = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; } catch (e) {}

    var today = new Date();
    today.setHours(0, 0, 0, 0);

    // Filter to pending/upcoming payments with a future-or-today date, sort soonest first
    var upcoming = payments
        .filter(function (p) {
            if (p.status === "Completed") return false;
            if (!p.date) return false;
            var due = new Date(p.date + "T00:00:00");
            return due >= today;
        })
        .sort(function (a, b) {
            return new Date(a.date + "T00:00:00") - new Date(b.date + "T00:00:00");
        });

    var blockEl  = document.getElementById("upcomingPaymentBlock");
    var emptyUpEl = document.getElementById("upcomingPaymentEmpty");

    if (upcoming.length) {
        var next    = upcoming[0];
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

    // ---- Totals ----
    const totalContrib = data.history
        .filter(function (e) { return e.type === "contribute"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    const totalWithdrawn = data.history
        .filter(function (e) { return e.type === "withdraw"; })
        .reduce(function (s, e) { return s + e.amount; }, 0);

    const balance = totalContrib - totalWithdrawn;
    const goal    = data.goal || 0;

    // ---- Stat Cards ----
    var elC = document.getElementById("savingsTotalContrib");
    var elW = document.getElementById("savingsTotalWithdrawn");
    var elB = document.getElementById("savingsNetBalance");
    var elG = document.getElementById("savingsGoalStat");

    if (elC) elC.textContent = "₦" + totalContrib.toLocaleString("en-NG");
    if (elW) elW.textContent = "₦" + totalWithdrawn.toLocaleString("en-NG");
    if (elB) {
        elB.textContent = "₦" + Math.max(0, balance).toLocaleString("en-NG");
        elB.style.color = balance >= 0 ? "" : "#dc3545";
    }
    if (elG) elG.textContent = goal > 0 ? "₦" + goal.toLocaleString("en-NG") : "Not set";

    // ---- Progress Bar ----
    var fill        = document.getElementById("savingsProgressFill");
    var pctBadge    = document.getElementById("savingsGoalPctBadge");
    var savedEl     = document.getElementById("savingsProgressSaved");
    var goalEl      = document.getElementById("savingsProgressGoal");
    var msgEl       = document.getElementById("savingsProgressMsg");
    var noGoalEl    = document.getElementById("savingsNoGoalNotice");

    var pct = goal > 0 ? Math.min(100, Math.round((Math.max(0, balance) / goal) * 100)) : 0;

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
        // Colour the badge to match progress
        pctBadge.className = "status";
        if      (pct >= 100) pctBadge.classList.add("active");
        else if (pct >= 50)  { pctBadge.style.background = "#eaf2ff"; pctBadge.style.color = "#0b2d89"; }
        else                 pctBadge.classList.add("pending");
        pctBadge.style.fontSize  = "13px";
        pctBadge.style.padding   = "6px 14px";
    }

    if (savedEl) savedEl.textContent = "₦" + Math.max(0, balance).toLocaleString("en-NG");
    if (goalEl)  goalEl.textContent  = goal > 0 ? "₦" + goal.toLocaleString("en-NG") : "—";

    if (msgEl) {
        if (pct >= 100)      msgEl.textContent = "🎉 Goal reached!";
        else if (goal <= 0)  msgEl.textContent = "";
        else {
            var remaining = goal - Math.max(0, balance);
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
        var badgeClass  = isContrib ? "contribute" : "withdraw";
        var badgeIcon   = isContrib ? "bi-arrow-up-circle-fill" : "bi-arrow-down-circle-fill";
        var badgeLabel  = isContrib ? "Contribution" : "Withdrawal";
        var amountSign  = isContrib ? "+" : "−";
        var amountColor = isContrib ? "#198754" : "#dc3545";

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

    // ---- Status banner ----
    var banner   = document.getElementById("pmtStatusBanner");
    var iconEl   = document.getElementById("pmtStatusIcon");
    var textEl   = document.getElementById("pmtStatusText");

    if (banner && iconEl && textEl) {
        banner.className = "pmt-receipt-status-banner";
        if (status === "Completed") {
            banner.classList.add("completed");
            iconEl.className = "bi bi-check-circle-fill";
            textEl.textContent = "Payment Completed";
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
                "Completed": { bg: "#f0fdf4", color: "#16a34a", border: "#bbf7d0", icon: "✓" },
                "Pending":   { bg: "#fff7ed", color: "#d97706", border: "#fed7aa", icon: "⏳" },
                "Upcoming":  { bg: "#eff6ff", color: "#2563eb", border: "#bfdbfe", icon: "📅" }
            };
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
                    '<div class="status-banner">' + sc.icon + '&nbsp;' + status + '</div>' +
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
                var badgeClass  = isContrib ? "contribute" : "withdraw";
                var badgeIcon   = isContrib ? "bi-arrow-down-circle-fill" : "bi-arrow-up-circle-fill";
                var badgeLabel  = isContrib ? "Contribution" : "Withdrawal";
                var amountSign  = isContrib ? "+" : "−";
                var amountColor = isContrib ? "#16a34a" : "#dc2626";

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
    var data     = getContribData();
    var history  = data.history.slice().reverse(); // newest first
    var contribs = history.filter(function (e) { return e.type === "contribute"; });

    var listEl   = document.getElementById("contribReceiptList");
    var countEl  = document.getElementById("contribReceiptCount");

    if (!listEl) return;

    // Update subtitle
    if (countEl) {
        countEl.textContent = contribs.length + " contribution" +
            (contribs.length !== 1 ? "s" : "") + " on record";
    }

    // Empty state
    if (!contribs.length) {
        listEl.innerHTML =
            '<div class="receipt-empty">' +
                '<i class="bi bi-receipt"></i>' +
                '<p>No contributions recorded yet.</p>' +
            '</div>';
    } else {
        listEl.innerHTML = "";

        contribs.forEach(function (entry, idx) {
            // Generate a stable receipt reference from the entry id or a fallback
            var ref = entry.id
                ? "RCP-" + entry.id.replace("C-", "")
                : "RCP-" + (Date.now() - idx * 1000);

            var dateObj  = new Date(entry.date);
            var dateStr  = dateObj.toLocaleDateString("en-GB", {
                day: "2-digit", month: "long", year: "numeric"
            });
            var timeStr  = dateObj.toLocaleTimeString("en-GB", {
                hour: "2-digit", minute: "2-digit", second: "2-digit"
            });

            var amtStr   = "₦" + entry.amount.toLocaleString("en-NG");
            var balStr   = "₦" + entry.balanceAfter.toLocaleString("en-NG");
            var noteStr  = entry.note || "—";

            var card = document.createElement("div");
            card.className = "receipt-card";
            card.innerHTML =
                '<div class="receipt-card-stripe"></div>' +
                '<div class="receipt-card-body">' +

                    // Top: badge + amount
                    '<div class="receipt-card-top">' +
                        '<span class="receipt-type-badge contribute">' +
                            '<i class="bi bi-arrow-up-circle-fill"></i> Contribution' +
                        '</span>' +
                        '<span class="receipt-amount contribute">' + amtStr + '</span>' +
                    '</div>' +

                    '<hr class="receipt-divider">' +

                    // Detail grid
                    '<div class="receipt-details">' +

                        '<div class="receipt-detail-item">' +
                            '<span class="receipt-detail-label">Receipt Ref</span>' +
                            '<span class="receipt-detail-value" style="font-family:monospace;">' +
                                escapeHtml(ref) +
                            '</span>' +
                        '</div>' +

                        '<div class="receipt-detail-item">' +
                            '<span class="receipt-detail-label">Balance After</span>' +
                            '<span class="receipt-detail-value" style="color:#0b2d89;">' +
                                balStr +
                            '</span>' +
                        '</div>' +

                        '<div class="receipt-detail-item">' +
                            '<span class="receipt-detail-label">Date</span>' +
                            '<span class="receipt-detail-value">' + dateStr + '</span>' +
                        '</div>' +

                        '<div class="receipt-detail-item">' +
                            '<span class="receipt-detail-label">Time</span>' +
                            '<span class="receipt-detail-value">' + timeStr + '</span>' +
                        '</div>' +

                        '<div class="receipt-detail-item receipt-note-row">' +
                            '<span class="receipt-detail-label">Note</span>' +
                            '<span class="receipt-detail-value" style="font-weight:400;color:#6b7280;">' +
                                escapeHtml(noteStr) +
                            '</span>' +
                        '</div>' +

                    '</div>' +
                '</div>';

            listEl.appendChild(card);
        });
    }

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

    if (badgeEl) {
        badgeEl.textContent  = unread > 9 ? "9+" : String(unread);
        badgeEl.style.display = unread > 0 ? "block" : "none";
    }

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
        if (p.status === "Completed") return;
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

// ---- Wire up bell button + panel toggle ----

function initNotifBell() {
    var bellBtn  = document.getElementById("notifBellBtn");
    var panel    = document.getElementById("notifPanel");
    var clearBtn = document.getElementById("notifClearBtn");

    if (!bellBtn || !panel) return;

    // Toggle panel open/closed
    bellBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        var isOpen = panel.classList.contains("open");
        panel.classList.toggle("open", !isOpen);

        // Mark all as read when panel opens
        if (!isOpen) {
            markAllNotifsRead();
        }
    });

    // Close panel when clicking outside
    document.addEventListener("click", function (e) {
        if (!panel.contains(e.target) && e.target !== bellBtn) {
            panel.classList.remove("open");
        }
    });

    // Clear all button
    if (clearBtn) {
        clearBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            clearAllNotifs();
        });
    }
}

// ---- Bootstrap entry point ----
// Called from DOMContentLoaded in the existing code block.

document.addEventListener("DOMContentLoaded", function () {
    // Run checks and build initial notifications
    checkPaymentNotifications();
    checkGoalNotification();

    // Render the panel with whatever is stored
    renderNotifPanel();

    // Wire up the bell
    initNotifBell();
});
