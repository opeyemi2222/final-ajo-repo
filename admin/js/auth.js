/* ============================================================
   AJO SAVE — ADMIN AUTH  (admin/js/auth.js)

   Admin accounts are stored in localStorage under 'ajoAdmins'
   as an array — separate from the member app's 'accounts[]'.
   Session is tracked via 'isLoggedIn' = 'true' and
   'ajoUser' = { firstName, lastName, email, phone, avatar }.
   ============================================================ */

// ── Helpers ──────────────────────────────────────────────────

function getAdmins() {
    try { return JSON.parse(localStorage.getItem('ajoAdmins')) || []; } catch (e) { return []; }
}

function saveAdmins(arr) {
    localStorage.setItem('ajoAdmins', JSON.stringify(arr));
}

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

// ── Show / hide password ──────────────────────────────────────
document.querySelectorAll('.togglePassword').forEach(function (icon) {
    icon.addEventListener('click', function () {
        var input = this.previousElementSibling;
        if (!input) return;
        var show = input.type === 'password';
        input.type      = show ? 'text' : 'password';
        this.className  = show ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
    });
});

// ── Register ──────────────────────────────────────────────────
var registerForm = document.getElementById('registerForm');

if (registerForm) {
    registerForm.addEventListener('submit', function (e) {
        e.preventDefault();

        var inputs    = this.querySelectorAll('input[type="text"], input[type="email"], input[type="password"], input[type="tel"]');
        var firstName = (inputs[0] ? inputs[0].value.trim() : '');
        var lastName  = (inputs[1] ? inputs[1].value.trim() : '');
        var email     = (inputs[2] ? inputs[2].value.trim().toLowerCase() : '');
        var phone     = (inputs[3] ? inputs[3].value.trim() : '');
        var password  = document.getElementById('registerPassword')
                            ? document.getElementById('registerPassword').value : '';
        var confirm   = document.getElementById('confirmPassword')
                            ? document.getElementById('confirmPassword').value : '';

        if (!firstName || !lastName || !email || !phone || !password) {
            showAuthAlert(registerForm, 'Please fill in all fields.'); return;
        }
        if (password.length < 6) {
            showAuthAlert(registerForm, 'Password must be at least 6 characters.'); return;
        }
        if (password !== confirm) {
            showAuthAlert(registerForm, 'Passwords do not match.'); return;
        }

        var admins  = getAdmins();
        var already = admins.find(function (a) { return a.email === email; });
        if (already) {
            showAuthAlert(registerForm, 'An admin account with this email already exists.'); return;
        }

        var newAdmin = {
            firstName: firstName,
            lastName:  lastName,
            email:     email,
            phone:     phone,
            password:  password,
            avatar:    '',
            createdAt: new Date().toISOString()
        };

        admins.push(newAdmin);
        saveAdmins(admins);

        // Set session
        var sessionUser = Object.assign({}, newAdmin);
        delete sessionUser.password;
        localStorage.setItem('ajoUser',    JSON.stringify(sessionUser));
        localStorage.setItem('isLoggedIn', 'true');

        registerForm.reset();
        window.location.href = 'dashboard.html';
    });
}

// ── Login ─────────────────────────────────────────────────────
var loginForm = document.getElementById('loginForm');

if (loginForm) {
    loginForm.addEventListener('submit', function (e) {
        e.preventDefault();

        var email    = (document.getElementById('loginEmail')    || {}).value || '';
        var password = (document.getElementById('loginPassword') || {}).value || '';
        email = email.trim().toLowerCase();

        if (!email || !password) {
            showAuthAlert(loginForm, 'Please enter your email and password.'); return;
        }

        var admins  = getAdmins();
        var matched = admins.find(function (a) {
            return a.email === email && a.password === password;
        });

        // Fallback: also check legacy single ajoUser (for existing installs)
        if (!matched) {
            var legacy = JSON.parse(localStorage.getItem('ajoUser') || 'null');
            if (legacy && legacy.email === email && legacy.password === password) {
                matched = legacy;
            }
        }

        if (!matched) {
            showAuthAlert(loginForm, 'Incorrect email or password. Please try again.'); return;
        }

        // Write session (no password)
        var sessionUser = Object.assign({}, matched);
        delete sessionUser.password;
        localStorage.setItem('ajoUser',    JSON.stringify(sessionUser));
        localStorage.setItem('isLoggedIn', 'true');

        window.location.href = 'dashboard.html';
    });
}
