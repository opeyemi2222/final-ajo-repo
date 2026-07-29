/* ============================================================
   AJO SAVE — ADMIN PROFILE PAGE  (admin/js/profiles.js)
   ============================================================ */

document.addEventListener('DOMContentLoaded', function () {

    // ── Load admin session ───────────────────────────────────
    function getUser() {
        try { return JSON.parse(localStorage.getItem('ajoUser')) || {}; } catch (e) { return {}; }
    }

    function getAdmins() {
        try { return JSON.parse(localStorage.getItem('ajoAdmins')) || []; } catch (e) { return []; }
    }

    function saveAdmins(arr) { localStorage.setItem('ajoAdmins', JSON.stringify(arr)); }

    var user = getUser();
    var fullName = ((user.firstName || '') + ' ' + (user.lastName || '')).trim() || 'Administrator';

    // ── Populate read-only card ───────────────────────────────
    var profileName  = document.getElementById('profileName');
    var profileRole  = document.getElementById('profileRole');
    var profileEmail = document.getElementById('profileInfoEmail');
    var profilePhone = document.getElementById('profileInfoPhone');
    var profileImg   = document.getElementById('profileImage');
    var navImg       = document.getElementById('adminNavAvatar') || document.querySelector('.right-nav img');

    if (profileName)  profileName.textContent  = fullName;
    if (profileRole)  profileRole.textContent  = 'Administrator';
    if (profileEmail) profileEmail.textContent = user.email || '—';
    if (profilePhone) profilePhone.textContent = user.phone || '—';

    if (user.avatar) {
        if (profileImg) profileImg.src = user.avatar;
        if (navImg)     navImg.src     = user.avatar;
    }

    // ── Populate edit form ────────────────────────────────────
    var fFirstName = document.getElementById('editFirstName');
    var fLastName  = document.getElementById('editLastName');
    var fEmail     = document.getElementById('editEmail');
    var fPhone     = document.getElementById('editPhone');

    if (fFirstName) fFirstName.value = user.firstName || '';
    if (fLastName)  fLastName.value  = user.lastName  || '';
    if (fEmail)     fEmail.value     = user.email     || '';
    if (fPhone)     fPhone.value     = user.phone     || '';

    // ── Save profile ──────────────────────────────────────────
    var saveBtn  = document.getElementById('saveProfileBtn');
    var alertEl  = document.getElementById('profileAlert');

    function showAlert(msg, type) {
        if (!alertEl) return;
        alertEl.className  = 'alert alert-' + type + ' mt-3';
        alertEl.textContent = msg;
        alertEl.classList.remove('d-none');
        clearTimeout(alertEl._t);
        alertEl._t = setTimeout(function () { alertEl.classList.add('d-none'); }, 4000);
    }

    if (saveBtn) {
        saveBtn.addEventListener('click', function () {
            var first = fFirstName ? fFirstName.value.trim() : '';
            var last  = fLastName  ? fLastName.value.trim()  : '';
            var email = fEmail     ? fEmail.value.trim().toLowerCase() : '';
            var phone = fPhone     ? fPhone.value.trim() : '';

            if (!first || !last || !email) {
                showAlert('First name, last name and email are required.', 'danger'); return;
            }

            // Update session
            user.firstName = first;
            user.lastName  = last;
            user.email     = email;
            user.phone     = phone;
            localStorage.setItem('ajoUser', JSON.stringify(user));

            // Update in ajoAdmins array
            var admins  = getAdmins();
            var updated = false;
            admins = admins.map(function (a) {
                if (a.email === email || a.email === (getUser().email || '')) {
                    a.firstName = first;
                    a.lastName  = last;
                    a.phone     = phone;
                    updated = true;
                }
                return a;
            });
            if (updated) saveAdmins(admins);

            // Refresh displayed name
            var newFullName = (first + ' ' + last).trim();
            if (profileName) profileName.textContent = newFullName;

            showAlert('Profile updated successfully.', 'success');
        });
    }

    // ── Avatar upload ─────────────────────────────────────────
    var avatarInput  = document.getElementById('avatarInput');
    var uploadBtn    = document.getElementById('uploadAvatarBtn');

    if (uploadBtn && avatarInput) {
        uploadBtn.addEventListener('click', function () { avatarInput.click(); });

        avatarInput.addEventListener('change', function (e) {
            var file = e.target.files[0];
            if (!file) return;
            if (file.size > 3 * 1024 * 1024) {
                showAlert('Image must be under 3MB.', 'danger'); return;
            }
            var reader = new FileReader();
            reader.onload = function (ev) {
                var src = ev.target.result;
                if (profileImg) profileImg.src = src;
                if (navImg)     navImg.src     = src;
                user.avatar = src;
                localStorage.setItem('ajoUser', JSON.stringify(user));

                // Persist to ajoAdmins
                var admins = getAdmins();
                admins = admins.map(function (a) {
                    if (a.email === user.email) { a.avatar = src; }
                    return a;
                });
                saveAdmins(admins);
                showAlert('Profile photo updated.', 'success');
            };
            reader.readAsDataURL(file);
        });
    }

    // ── Change password ───────────────────────────────────────
    var changePwdBtn = document.getElementById('changePwdBtn');
    if (changePwdBtn) {
        changePwdBtn.addEventListener('click', function () {
            var current = (document.getElementById('currentPwd') || {}).value || '';
            var newPwd  = (document.getElementById('newPwd')     || {}).value || '';
            var confirm = (document.getElementById('confirmPwd') || {}).value || '';

            var admins = getAdmins();
            var admin  = admins.find(function (a) { return a.email === user.email; });

            if (!admin) { showAlert('Admin account not found.', 'danger'); return; }
            if (admin.password !== current) { showAlert('Current password is incorrect.', 'danger'); return; }
            if (newPwd.length < 6)          { showAlert('New password must be at least 6 characters.', 'danger'); return; }
            if (newPwd !== confirm)          { showAlert('New passwords do not match.', 'danger'); return; }

            admin.password = newPwd;
            saveAdmins(admins);
            showAlert('Password changed successfully.', 'success');

            ['currentPwd','newPwd','confirmPwd'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.value = '';
            });
        });
    }

    // ── Logout ────────────────────────────────────────────────
    document.querySelectorAll('[data-logout]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            localStorage.removeItem('isLoggedIn');
            window.location.replace('index.html');
        });
    });

});
