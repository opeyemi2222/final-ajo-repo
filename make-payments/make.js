// =========================================
// USER KEY HELPER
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
// =========================================
function syncToServer() {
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
}

document.addEventListener("DOMContentLoaded", function () {


    // =================================
    // GET PAYMENT ID FROM URL
    // =================================

    const urlParams =
        new URLSearchParams(window.location.search);

    const paymentId =
        urlParams.get("id");


    // =================================
    // ELEMENTS
    // =================================

    const paymentReference =
        document.getElementById("paymentReference");

    const paymentAmount =
        document.getElementById("paymentAmount");

    const paymentNote =
        document.getElementById("paymentNote");

    const summaryReference =
        document.getElementById("summaryReference");

    const summaryAmount =
        document.getElementById("summaryAmount");

    const summaryMethod =
        document.getElementById("summaryMethod");

    const transferInfo =
        document.getElementById("transferInfo");

    const atmDetails =
        document.getElementById("atmDetails");

    const makePaymentForm =
        document.getElementById("makePaymentForm");


    // =================================
    // GET SCHEDULED PAYMENTS
    // =================================

    let scheduledPayments =
        JSON.parse(
            localStorage.getItem(userKey("scheduledPayments"))
        ) || [];


    // =================================
    // FIND PAYMENT
    // =================================

    const payment =
        scheduledPayments.find(
            item => item.id === paymentId
        );


    // =================================
    // CHECK PAYMENT
    // =================================

    if (!payment) {

        showAlert(
            "Payment could not be found. Redirecting to Payments...",
            "danger"
        );

        setTimeout(
            function () {

                window.location.href =
                    "../payments/payments.html";

            },
            2000
        );

        return;

    }


    // =================================
    // ALREADY PAID
    // =================================

    if (payment.status === "Paid" || payment.status === "Completed" || payment.status === "completed") {

        showAlert(
            "This payment has already been paid. Redirecting to Payments...",
            "warning"
        );

        setTimeout(
            function () {

                window.location.href =
                    "../payments/payments.html";

            },
            2000
        );

        return;

    }


    // =================================
    // DISPLAY PAYMENT
    // =================================

    paymentReference.value =
        payment.id;

    paymentAmount.value =
        Number(payment.amount)
            .toLocaleString("en-NG");


    summaryReference.textContent =
        payment.id;

    summaryAmount.textContent =
        "₦" +
        Number(payment.amount)
            .toLocaleString("en-NG");


    // =================================
    // PAYMENT METHOD — show/hide panels
    // =================================

    const paymentMethods =
        document.querySelectorAll('input[name="paymentMethod"]');

    const posInfo = document.getElementById("posInfo");

    paymentMethods.forEach(function (method) {
        method.addEventListener("change", function () {

            summaryMethod.textContent = this.value;

            if (this.value === "ATM Card") {
                if (atmDetails)   atmDetails.classList.remove("d-none");
                if (transferInfo) transferInfo.classList.add("d-none");
                if (posInfo)      posInfo.classList.add("d-none");
            } else if (this.value === "Bank Transfer") {
                if (atmDetails)   atmDetails.classList.add("d-none");
                if (transferInfo) transferInfo.classList.remove("d-none");
                if (posInfo)      posInfo.classList.add("d-none");
            } else if (this.value === "POS") {
                if (atmDetails)   atmDetails.classList.add("d-none");
                if (transferInfo) transferInfo.classList.add("d-none");
                if (posInfo)      posInfo.classList.remove("d-none");
            } else {
                if (atmDetails)   atmDetails.classList.add("d-none");
                if (transferInfo) transferInfo.classList.add("d-none");
                if (posInfo)      posInfo.classList.add("d-none");
            }
        });
    });


    // =================================
    // CARD FORM — INTERACTIVITY
    // =================================

    const cardNumber   = document.getElementById("cardNumber");
    const cardName     = document.getElementById("cardName");
    const cardExpiry   = document.getElementById("cardExpiry");
    const cardCvv      = document.getElementById("cardCvv");
    const cvvToggle    = document.getElementById("cvvToggle");
    const cvvIcon      = document.getElementById("cvvToggleIcon");

    const previewNumber = document.getElementById("previewNumber");
    const previewName   = document.getElementById("previewName");
    const previewExpiry = document.getElementById("previewExpiry");
    const previewBrand  = document.getElementById("previewBrand");
    const cardInlineBrand = document.getElementById("cardInlineBrand");

    // Detect card type from number prefix
    function detectCardType(raw) {
        if (/^4/.test(raw))               return "Visa";
        if (/^5[1-5]/.test(raw))          return "Mastercard";
        if (/^2(2[2-9][1-9]|[3-6]\d{2}|7[01]\d|720)/.test(raw)) return "Mastercard";
        return "";
    }

    // Auto-format card number with spaces every 4 digits
    if (cardNumber) {
        cardNumber.addEventListener("input", function () {
            var raw    = this.value.replace(/\D/g, "").slice(0, 16);
            var spaced = raw.match(/.{1,4}/g);
            this.value = spaced ? spaced.join(" ") : raw;

            // Live preview
            var display = raw.padEnd(16, "•").match(/.{1,4}/g).join(" ");
            if (previewNumber) previewNumber.textContent = display;

            // Auto-detect card type
            var type = detectCardType(raw);
            if (previewBrand)    previewBrand.textContent    = type ? type.toUpperCase() : "";
            if (cardInlineBrand) cardInlineBrand.textContent = type;

            // Auto-select card type radio
            if (type === "Visa") {
                var v = document.getElementById("cardTypeVisa");
                if (v) v.checked = true;
            } else if (type === "Mastercard") {
                var m = document.getElementById("cardTypeMc");
                if (m) m.checked = true;
            }
        });
    }

    // Live preview — cardholder name
    if (cardName) {
        cardName.addEventListener("input", function () {
            if (previewName) {
                previewName.textContent = this.value.toUpperCase() || "YOUR NAME";
            }
        });
    }

    // Auto-format expiry MM / YY
    if (cardExpiry) {
        cardExpiry.addEventListener("input", function () {
            var raw = this.value.replace(/\D/g, "").slice(0, 4);
            if (raw.length >= 3) {
                this.value = raw.slice(0, 2) + " / " + raw.slice(2);
            } else if (raw.length === 2 && !this.value.includes("/")) {
                this.value = raw + " / ";
            } else {
                this.value = raw;
            }
            if (previewExpiry) {
                var display = raw.length >= 3
                    ? raw.slice(0, 2) + "/" + raw.slice(2)
                    : raw || "MM/YY";
                previewExpiry.textContent = display;
            }
        });
    }

    // CVV show/hide toggle
    if (cvvToggle && cardCvv) {
        cvvToggle.addEventListener("click", function () {
            var show = cardCvv.type === "password";
            cardCvv.type      = show ? "text" : "password";
            cvvIcon.className = show ? "bi bi-eye-slash" : "bi bi-eye";
        });
    }


    // =================================
    // SUBMIT PAYMENT
    // =================================

    makePaymentForm.addEventListener(
        "submit",
        function (event) {

            event.preventDefault();


            // Validate

            if (
                !makePaymentForm.checkValidity()
            ) {

                makePaymentForm.reportValidity();

                return;

            }


            const selectedMethod =
                document.querySelector(
                    'input[name="paymentMethod"]:checked'
                );


            if (!selectedMethod) {

                showAlert(
                    "Please select a payment method.",
                    "warning"
                );

                return;

            }

            // Validate card fields when ATM Card is chosen
            if (selectedMethod.value === "ATM Card") {
                var selectedCardType = document.querySelector('input[name="cardType"]:checked');
                var cardNumberEl  = document.getElementById("cardNumber");
                var cardNameEl    = document.getElementById("cardName");
                var cardExpiryEl  = document.getElementById("cardExpiry");
                var cardCvvEl     = document.getElementById("cardCvv");

                if (!selectedCardType) {
                    showAlert("Please select a card type — Visa or Mastercard.", "warning");
                    return;
                }
                if (!cardNumberEl || cardNumberEl.value.replace(/\s/g, "").length < 16) {
                    showAlert("Please enter a valid 16-digit card number.", "warning");
                    return;
                }
                if (!cardNameEl || !cardNameEl.value.trim()) {
                    showAlert("Please enter the cardholder name.", "warning");
                    return;
                }
                if (!cardExpiryEl || cardExpiryEl.value.replace(/\D/g, "").length < 4) {
                    showAlert("Please enter a valid expiry date (MM/YY).", "warning");
                    return;
                }
                if (!cardCvvEl || cardCvvEl.value.trim().length < 3) {
                    showAlert("Please enter a valid CVV (3 or 4 digits).", "warning");
                    return;
                }
            }


            // =================================
            // UPDATE PAYMENT
            // =================================

            payment.status        = "Pending";
            payment.paymentMethod = selectedMethod.value;
            payment.paymentNote   = paymentNote.value.trim();
            payment.paidAt        = new Date().toISOString();

            // Save card details if ATM Card (store only last 4 for security)
            if (selectedMethod.value === "ATM Card") {
                var ctEl  = document.querySelector('input[name="cardType"]:checked');
                var cnEl  = document.getElementById("cardNumber");
                var cnmEl = document.getElementById("cardName");
                var ceEl  = document.getElementById("cardExpiry");
                var raw   = cnEl ? cnEl.value.replace(/\s/g, "") : "";
                payment.cardType   = ctEl  ? ctEl.value       : "";
                payment.cardLast   = raw.slice(-4);
                payment.cardName   = cnmEl ? cnmEl.value.trim().toUpperCase() : "";
                payment.cardExpiry = ceEl  ? ceEl.value.trim() : "";
                // CVV is intentionally NOT stored
            }


            // =================================
            // SAVE
            // =================================

            localStorage.setItem(
                userKey("scheduledPayments"),
                JSON.stringify(
                    scheduledPayments
                )
            );

            syncToServer();

            // =================================
            // SUCCESS
            // =================================

            showAlert(
                "Payment submitted successfully. Your payment is now pending verification.",
                "success"
            );


            // =================================
            // REDIRECT
            // =================================

            setTimeout(
                function () {

                    window.location.href =
                        "../payments/payments.html";

                },
                2000
            );

        }
    );

});


// =================================
// SHOW ALERT
// =================================

function showAlert(message, type) {

    const alertBox =
        document.getElementById("paymentAlert");

    const alertMessage =
        document.getElementById("paymentAlertMessage");

    const alertIcon =
        document.getElementById("paymentAlertIcon");


    alertBox.classList.remove(
        "alert-success",
        "alert-danger",
        "alert-warning",
        "d-none"
    );

    alertBox.classList.add(
        "alert-" + type
    );


    const icons = {

        success: "bi-check-circle-fill",

        danger: "bi-exclamation-circle-fill",

        warning: "bi-exclamation-triangle-fill"

    };

    alertIcon.className =
        "bi me-2 " +
        (icons[type] || "bi-info-circle-fill");


    alertMessage.textContent =
        message;


    // Trigger Bootstrap fade animation

    setTimeout(
        function () {

            alertBox.classList.add("show");

        },
        10
    );


    alertBox.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

}


// =================================
// HIDE ALERT
// =================================

function hidePaymentAlert() {

    const alertBox =
        document.getElementById("paymentAlert");


    alertBox.classList.remove("show");


    setTimeout(
        function () {

            alertBox.classList.add("d-none");

        },
        150
    );

}
