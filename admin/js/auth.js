/* ============================================================
   AJO SAVE — ADMIN AUTH  (admin/js/auth.js)

   Admin accounts are HARDCODED — no registration allowed.
   Three accounts:
     SuperAdmin : superadmin@ajosave.com  / SuperAdmin@2026
     Admin 1    : admin1@ajosave.com      / Admin1@2026
     Admin 2    : admin2@ajosave.com      / Admin2@2026

   Session tracked via localStorage:
     isLoggedIn = 'true'
     ajoUser    = { firstName, lastName, email, role, avatar }
   ============================================================ */

// ── Hardcoded admin accounts ─────────────────────────────────
var ADMIN_ACCOUNTS = [
    {
        firstName: 'Super',
        lastName:  'Admin',
        email:     'superadmin@ajosave.com',
        password:  'SuperAdmin@2026',
        role:      'superadmin',
        avatar:    ''
    },
    {
        firstName: 'Admin',
        lastName:  'One',
        email:     'admin1@ajosave.com',
        password:  'Admin1@2026',
        role:      'admin',
        avatar:    ''
    },
    {
        firstName: 'Admin',
        lastName:  'Two',
        email:     'admin2@ajosave.com',
        password:  'Admin2@2026',
        role:      'admin',
        avatar:    ''
    }
];

// Seed hardcoded accounts into localStorage on every load so
// login always works even after localStorage is cleared.
(function seedAdmins() {
    localStorage.setItem('ajoAdmins', JSON.stringify(ADMIN_ACCOUNTS));
})();

// ── Helper: show inline alert inside a form ──────────────────
function showAuthAlert(formEl, message, type) {
    type = type || 'danger';
    var existing = formEl.querySelector('.auth-alert');
    if (existing) existing.remove();
    var el = document.createElement('div');
    el.className = 'alert alert-' + type + ' auth-alert mt-3 mb-0';
    el.style.cssText = 'font-size:13px;border-radius:10px;';
    el.textContent = message;
    formEl.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.remove(); }, 5000);
}

// ── Password visibility toggle ───────────────────────────────
document.querySelectorAll('.togglePassword').forEach(function (icon) {
    icon.addEventListener('click', function () {
        var input = this.previousElementSibling;
        if (!input) return;
        var show   = input.type === 'password';
        input.type = show ? 'text' : 'password';
        this.className = show ? 'fa-solid fa-eye-slash togglePassword'
                               : 'fa-solid fa-eye togglePassword';
    });
});

// ── Login ─────────────────────────────────────────────────────
var loginForm = document.getElementById('loginForm');

if (loginForm) {
    loginForm.addEventListener('submit', function (e) {
        e.preventDefault();

        var emailEl = document.getElementById('loginEmail');
        var passEl  = document.getElementById('loginPassword');
        var email    = (emailEl ? emailEl.value.trim().toLowerCase() : '');
        var password = (passEl  ? passEl.value : '');

        if (!email || !password) {
            showAuthAlert(loginForm, 'Please enter your email and password.');
            return;
        }

        // Match against hardcoded accounts
        var matched = ADMIN_ACCOUNTS.find(function (a) {
            return a.email.toLowerCase() === email && a.password === password;
        });

        if (!matched) {
            showAuthAlert(loginForm, 'Incorrect email or password. Please try again.');
            // Shake animation
            var card = document.querySelector('.auth-card');
            if (card) {
                card.style.animation = 'shake .4s ease';
                setTimeout(function () { card.style.animation = ''; }, 400);
            }
            return;
        }

        // Write session — never store the password
        var session = {
            firstName: matched.firstName,
            lastName:  matched.lastName,
            email:     matched.email,
            role:      matched.role,
            avatar:    matched.avatar || ''
        };
        localStorage.setItem('ajoUser',    JSON.stringify(session));
        localStorage.setItem('isLoggedIn', 'true');

        // Brief success feedback then redirect
        var btn = loginForm.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }

        showAuthAlert(loginForm,
            'Welcome, ' + matched.firstName + '! Redirecting…', 'success');

        setTimeout(function () {
            window.location.href = 'dashboard.html';
        }, 900);
    });
}
