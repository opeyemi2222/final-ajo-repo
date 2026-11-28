// =========================================
// USER KEY HELPER
// Scopes localStorage keys to the logged-in
// user's email so each user has isolated data.
// =========================================

function userKey(base) {
    try {
        var u = JSON.parse(localStorage.getItem("user")) || {};
        var email = (u.email || "").toLowerCase().trim();
        return email ? base + "_" + email : base;
    } catch (e) { return base; }
}

// =========================================
// SERVER SYNC — fire-and-forget
// Pushes scheduledPayments + contribData to
// the server after every write so the admin
// dashboard sees live data.
// =========================================
var _pmtSyncTimer = null;
function syncToServer() {
    clearTimeout(_pmtSyncTimer);
    _pmtSyncTimer = setTimeout(function () {
        var u; try { u = JSON.parse(localStorage.getItem("user")) || {}; } catch (e) { u = {}; }
        var email = (u.email || "").toLowerCase().trim();
        if (!email) return;
        var contribData, payments;
        try { contribData = JSON.parse(localStorage.getItem(userKey("contribData"))) || { goal: 0, history: [] }; } catch (e) { contribData = { goal: 0, history: [] }; }
        try { payments    = JSON.parse(localStorage.getItem(userKey("scheduledPayments"))) || []; }               catch (e) { payments    = []; }
        fetch("http://localhost:3000/sync-user-data", {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ email: email, contribData: contribData, payments: payments })
        }).catch(function () {});
    }, 400);
}

document.addEventListener("DOMContentLoaded", function () {


    // =================================
    // ELEMENTS
    // =================================

    const paymentsTableBody =
        document.getElementById("paymentsTableBody");

    const paymentSearch =
        document.getElementById("paymentSearch");

    const paymentFilter =
        document.getElementById("paymentFilter");

    const emptyState =
        document.getElementById("emptyState");


    // Statistics

    const totalPayments =
        document.getElementById("totalPayments");

    const completedPayments =
        document.getElementById("completedPayments");

    const upcomingPayments =
        document.getElementById("upcomingPayments");

    const pendingPayments =
        document.getElementById("pendingPayments");


    // =================================
    // GET PAYMENTS
    // =================================

    function getPayments() {
        return JSON.parse(
            localStorage.getItem(userKey("scheduledPayments"))
        ) || [];
    }

    // =================================
    // GET VISIBLE PAYMENTS
    // Only show: all Paid payments +
    // the single next unpaid (Pending/Upcoming).
    // Everything else stays hidden until the
    // current one is marked Paid by admin.
    // =================================

    function getVisiblePayments() {
        var all = getPayments();

        var sorted = all.slice().sort(function (a, b) {
            return new Date(a.date + "T00:00:00") - new Date(b.date + "T00:00:00");
        });

        var paid   = sorted.filter(function (p) {
            return p.status === "Paid" || p.status === "Completed" || p.status === "completed";
        });
        var unpaid = sorted.filter(function (p) {
            return p.status !== "Paid" && p.status !== "Completed" && p.status !== "completed";
        });

        var next = unpaid.length ? [unpaid[0]] : [];
        return next.concat(paid.slice().reverse());
    }


    // =================================
    // FORMAT AMOUNT
    // =================================

    function formatAmount(amount) {

        return "₦" +
            Number(amount).toLocaleString("en-NG");

    }


    // =================================
    // FORMAT DATE
    // =================================

    function formatDate(dateValue) {

        if (!dateValue) {

            return "Not selected";

        }

        const date =
            new Date(dateValue + "T00:00:00");


        return date.toLocaleDateString(
            "en-GB",
            {
                day: "2-digit",
                month: "short",
                year: "numeric"
            }
        );

    }


    // =================================
    // FORMAT FREQUENCY
    // =================================

    function formatFrequency(frequency) {

        const names = {

            January: "January",

            February: "February",

            March: "March",

            April: "April",

            May: "May",

            June: "June",

            July: "July",

            August: "August",

            September: "September",

            October: "October",

            November: "November",

            December: "December"

        };


        return names[frequency] || frequency || "N/A";

    }


    // =================================
    // UPDATE STATISTICS
    // =================================

    function updateStatistics(payments) {

        totalPayments.textContent =
            payments.length;

        completedPayments.textContent =
            payments.filter(
                payment =>
                    payment.status === "Paid" ||
                    payment.status === "Completed" ||
                    payment.status === "completed"
            ).length;

        upcomingPayments.textContent =
            payments.filter(
                payment =>
                    payment.status === "Upcoming"
            ).length;

        pendingPayments.textContent =
            payments.filter(
                payment =>
                    payment.status === "Pending"
            ).length;

    }


    // =================================
    // DISPLAY PAYMENTS
    // =================================

    function displayPayments() {

        // Use getVisiblePayments() — only completed + the single next unpaid
        const payments = getVisiblePayments();

        const searchTerm  = paymentSearch.value.toLowerCase().trim();
        const filterValue = paymentFilter.value;

        const filteredPayments = payments.filter(payment => {
            const searchableContent = [
                payment.payment, payment.id, payment.amount,
                payment.frequency, payment.date, payment.status, payment.note
            ].join(" ").toLowerCase();

            const matchesSearch = searchableContent.includes(searchTerm);
            // "Paid" filter matches both "Paid" and legacy "Completed"
            let matchesFilter = filterValue === "all";
            if (!matchesFilter) {
                if (filterValue === "Paid") {
                    matchesFilter = payment.status === "Paid" || payment.status === "Completed" || payment.status === "completed";
                } else {
                    matchesFilter = payment.status === filterValue;
                }
            }
            return matchesSearch && matchesFilter;
        });

        // CLEAR TABLE

        paymentsTableBody.innerHTML = "";


        // EMPTY STATE

        if (filteredPayments.length === 0) {

            emptyState.classList.remove("d-none");

            return;

        }


        emptyState.classList.add("d-none");


        // CREATE ROWS

        filteredPayments.forEach(
            payment => {


                const row =
                    document.createElement("tr");


                row.innerHTML = `

                    <td>

                        <strong>
                            ${payment.payment}
                        </strong>

                    </td>


                    <td>

                        <small>
                            ${payment.id}
                        </small>

                    </td>


                    <td>

                        <strong>
                            ${formatAmount(payment.amount)}
                        </strong>

                    </td>


                    <td>

                        ${formatFrequency(payment.frequency)}

                    </td>


                    <td>

                        ${formatDate(payment.date)}

                    </td>


                    <td>
                        ${(function() {
                            var s = payment.status;
                            var d = (s === "Completed" || s === "completed") ? "Paid" : s;
                            return '<span class="status ' + d.toLowerCase() + '">' + d + '</span>';
                        })()}
                    </td>


                    <td>

                        <button
                            class="view-btn"
                            onclick="viewPayment('${payment.id}')">

                            <i class="bi bi-eye"></i>

                            View

                        </button>

                        ${
                            payment.status === "Pending" &&
                            !payment.paymentMethod
                            ?
                            `
                            <a
                                href="../make-payments/make.html?id=${payment.id}"
                                class="pay-btn">

                                <i class="bi bi-wallet2"></i>

                                Pay Now

                            </a>
                            `
                            :
                            ""
                        }

                    </td>

                `;


                paymentsTableBody.appendChild(row);

            }
        );

    }


    // =================================
    // SEARCH
    // =================================

    paymentSearch.addEventListener(
        "input",
        displayPayments
    );


    // =================================
    // FILTER
    // =================================

    paymentFilter.addEventListener(
        "change",
        displayPayments
    );

// =================================
// INITIAL LOAD
// =================================

// First update payment statuses
updatePaymentStatuses();

// Stats count all payments (accurate totals)
const currentPayments = getPayments();
updateStatistics(currentPayments);

// Display only shows completed + current next payment
displayPayments();

// ===== LIVE SYNC FROM ADMIN =====
// Refreshes this page whenever the admin marks a payment
// as Completed from the admin panel.
window.addEventListener("storage", function (e) {
    if (e.key === "adminPaymentUpdated" || e.key === "adminContributionUpdated") {
        updateStatistics(getPayments());
        displayPayments();
    }
    if (e.key && e.key.startsWith("scheduledPayments")) {
        updateStatistics(getPayments());
        displayPayments();
    }
});

});

// =================================
// FORMAT RECEIPT DATE
// =================================

function formatReceiptDate(dateValue) {

    if (!dateValue) {

        return "Not selected";

    }


    const date =
        new Date(
            dateValue + "T00:00:00"
        );


    return date.toLocaleDateString(
        "en-GB",
        {
            day: "2-digit",
            month: "long",
            year: "numeric"
        }
    );

}

// =================================
// VIEW PAYMENT
// =================================

function viewPayment(paymentId) {

    const payments =
        JSON.parse(
            localStorage.getItem(userKey("scheduledPayments"))
        ) || [];


    const payment =
        payments.find(
            item =>
                item.id === paymentId
        );


    if (!payment) {

        return;

    }


    const details =
        document.getElementById(
            "paymentDetailsContent"
        );


    // =================================
    // PAYMENT STATUS
    // =================================

    let statusText =
        (payment.status === "Completed" || payment.status === "completed")
            ? "Paid"
            : payment.status;

    let statusClass = statusText.toLowerCase();


    // =================================
    // CREATE RECEIPT CONTENT
    // =================================

    details.innerHTML = `

        <div class="mb-3">

            <small class="text-muted">
                Payment Reference
            </small>

            <h6>
                ${payment.id}
            </h6>

        </div>


        <div class="mb-3">

            <small class="text-muted">
                Payment
            </small>

            <h6>
                ${payment.payment}
            </h6>

        </div>


        <div class="mb-3">

            <small class="text-muted">
                Amount
            </small>

            <h6>
                ₦${Number(payment.amount)
                    .toLocaleString("en-NG")}
            </h6>

        </div>


        <div class="mb-3">

            <small class="text-muted">
                Due Date
            </small>

            <h6>
                ${formatReceiptDate(payment.date)}
            </h6>

        </div>


        <div class="mb-3">

            <small class="text-muted">
                Payment Status
            </small>

            <div>

                <span class="status ${statusClass}">

                    ${statusText}

                </span>

            </div>

        </div>


        <div class="mb-3">

            <small class="text-muted">
                Note
            </small>

            <p>

                ${payment.paymentNote || payment.note || "No note added"}

            </p>

        </div>


        ${
            payment.paymentMethod
            ?
            `

            <div class="mb-3">

                <small class="text-muted">
                    Payment Method
                </small>

                <h6>
                    ${payment.paymentMethod}
                </h6>

            </div>

            `
            :
            ""
        }


        ${
            payment.status === "Pending" &&
            payment.paymentMethod
            ?
            `

            <div class="pending-admin-notice">
                <i class="bi bi-hourglass-split"></i>
                <div>
                    <strong>Awaiting Admin Confirmation</strong>
                    <p>Your payment has been submitted and is being reviewed. The administrator will confirm and mark it as paid.</p>
                </div>
            </div>

            `
            :
            payment.status === "Pending"
            ?
            `

            <a
                href="../make-payments/make.html?id=${payment.id}"
                class="btn btn-success w-100">

                <i class="bi bi-wallet2"></i>

                Make Payment

            </a>

            `
            :
            payment.status === "Paid" || payment.status === "Completed" || payment.status === "completed"
            ?
            `

            <div class="alert alert-success mb-0">

                <i class="bi bi-check-circle-fill"></i>

                This payment has already been paid.

            </div>

            `
            :
            `

            <div class="alert alert-info mb-0">

                <i class="bi bi-clock"></i>

                This payment is not yet due.

            </div>

            `
        }

    `;


    const modal =
        new bootstrap.Modal(
            document.getElementById(
                "paymentDetailsModal"
            )
        );


    modal.show();

}

// =================================
// MARK PAYMENT AS PAID
// =================================

function notifyAdminContributionUpdate() {
    try {
        localStorage.setItem("adminContributionUpdated", String(Date.now()));
    } catch (e) {}
    try {
        window.dispatchEvent(new CustomEvent("adminDataChanged"));
    } catch (e) {}
}

function markPaymentAsPaid(paymentId) {

    let payments =
        JSON.parse(
            localStorage.getItem(
                userKey("scheduledPayments")
            )
        ) || [];


    const paymentIndex =
        payments.findIndex(
            payment =>
                payment.id === paymentId
        );


    // =================================
    // PAYMENT NOT FOUND
    // =================================

    if (paymentIndex === -1) {

        showPaymentToast("Payment could not be found.", "danger");

        return;

    }


    // =================================
    // UPDATE STATUS
    // =================================

    payments[paymentIndex].status =
        "Paid";

    payments[paymentIndex].paidAt =
        new Date().toISOString();


    // =================================
    // SAVE UPDATED PAYMENT
    // =================================

    localStorage.setItem(
        userKey("scheduledPayments"),
        JSON.stringify(
            payments
        )
    );


    // =================================
    // RECORD IN CONTRIBUTION HISTORY
    // When a payment is marked as paid it
    // automatically appears as a contribution
    // in the My Contributions tab and is mirrored
    // to the admin-side contribution list.
    // =================================

    (function () {
        var paid = payments[paymentIndex];
        var contribData;
        try {
            contribData = JSON.parse(localStorage.getItem(userKey("contribData"))) || { goal: 0, history: [], walletBalance: 0, cycleStartBalance: 0 };
        } catch (e) {
            contribData = { goal: 0, history: [], walletBalance: 0, cycleStartBalance: 0 };
        }

        // Use walletBalance if available, otherwise recompute from history
        var currentBalance = typeof contribData.walletBalance === 'number'
            ? contribData.walletBalance
            : contribData.history.reduce(function (b, e) {
                return e.type === 'contribute' ? b + e.amount : b - e.amount;
            }, 0);

        var amount       = Number(paid.amount) || 0;
        var finalBalance = currentBalance + amount;

        contribData.history.push({
            id:           "C-PAY-" + paid.id,
            type:         "contribute",
            amount:       amount,
            note:         paid.payment + (paid.paymentNote || paid.note ? " — " + (paid.paymentNote || paid.note) : ""),
            date:         paid.paidAt || new Date().toISOString(),
            balanceAfter: finalBalance,
            paymentRef:   paid.id
        });

        contribData.walletBalance = finalBalance;

        localStorage.setItem(userKey("contribData"), JSON.stringify(contribData));
        syncToServer();
        notifyAdminContributionUpdate();
    })();


    // =================================
    // CLOSE CURRENT MODAL
    // =================================

    const modalElement =
        document.getElementById(
            "paymentDetailsModal"
        );


    const modal =
        bootstrap.Modal.getInstance(
            modalElement
        );


    if (modal) {

        modal.hide();

    }


    // =================================
    // REFRESH PAGE DATA
    // =================================

    setTimeout(
        function () {

            location.reload();

        },
        300
    );

}

// =================================
// UPDATE PAYMENT STATUSES
// =================================

function updatePaymentStatuses() {

    let payments =
        JSON.parse(
            localStorage.getItem(
                userKey("scheduledPayments")
            )
        ) || [];


    const today =
        new Date();


    today.setHours(
        0,
        0,
        0,
        0
    );


    let hasChanges = false;


    payments.forEach(
        payment => {


            // Do not change already paid payments

            if (
                payment.status === "Paid" ||
                payment.status === "Completed" ||
                payment.status === "completed"
            ) {
                return;
            }


            if (!payment.date) {

                return;

            }


            const dueDate =
                new Date(
                    payment.date + "T00:00:00"
                );


            dueDate.setHours(
                0,
                0,
                0,
                0
            );


            // =================================
            // CALCULATE DAYS UNTIL DUE DATE
            // =================================

            const difference =
                dueDate.getTime() -
                today.getTime();


            const daysUntilDue =
                Math.ceil(
                    difference /
                    (
                        1000 *
                        60 *
                        60 *
                        24
                    )
                );


            // =================================
            // 20 DAYS OR LESS
            // CHANGE TO PENDING
            // =================================

            if (
                daysUntilDue <= 20 &&
                daysUntilDue >= 0
            ) {

                if (
                    payment.status !== "Pending"
                ) {

                    payment.status =
                        "Pending";


                    hasChanges = true;

                }

            }

        }
    );


    // =================================
    // SAVE CHANGES
    // =================================

    if (hasChanges) {

        localStorage.setItem(
            userKey("scheduledPayments"),
            JSON.stringify(
                payments
            )
        );

    }

}


// =========================================
// BOOTSTRAP TOAST HELPER
// =========================================

function showPaymentToast(message, type) {
    const toastEl  = document.getElementById("appToast");
    const msgEl    = document.getElementById("appToastMessage");
    const iconEl   = document.getElementById("appToastIcon");
    if (!toastEl || !msgEl) return;

    const map = {
        success: { bg: "text-bg-success", icon: "bi-check-circle-fill" },
        danger:  { bg: "text-bg-danger",  icon: "bi-exclamation-circle-fill" },
        warning: { bg: "text-bg-warning", icon: "bi-exclamation-triangle-fill" },
        info:    { bg: "text-bg-primary", icon: "bi-info-circle-fill" }
    };
    const cfg = map[type] || map.info;

    toastEl.className = "toast align-items-center border-0 shadow " + cfg.bg;
    if (iconEl) iconEl.className = "bi " + cfg.icon;
    msgEl.textContent = message;

    bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 4000 }).show();
}
