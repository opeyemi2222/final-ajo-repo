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

    // ── Populate hero ─────────────────────────────────────────
    var heroNameEl    = document.getElementById('profileName');
    var heroRoleEl    = document.getElementById('profileRole');
    var initialsEl    = document.getElementById('profileInitials');
    var profileImgEl  = document.getElementById('profileImage');
    var avatarRingEl  = document.getElementById('profileAvatarRing');

    if (heroNameEl) heroNameEl.textContent = fullName;
    if (heroRoleEl) heroRoleEl.textContent = 'Administrator';

    // Avatar ring — photo or initials
    if (user.avatar && profileImgEl) {
        profileImgEl.src = user.avatar;
        profileImgEl.classList.remove('d-none');
        if (initialsEl) initialsEl.style.display = 'none';
    } else if (initialsEl) {
        initialsEl.textContent = ((user.firstName || '').charAt(0) +
                                  (user.lastName  || '').charAt(0)).toUpperCase() || 'A';
    }

    // ── Hero stats ────────────────────────────────────────────
    var stats   = getMemberStats();
    var pending = getPendingWithdrawals().length;
    var contribs = getAllContributions().filter(function (e) { return e.type === 'contribute'; }).length;

    var elM = document.getElementById('heroMembers');
    var elC = document.getElementById('heroContribs');
    var elP = document.getElementById('heroPending');
    if (elM) elM.textContent = stats.total;
    if (elC) elC.textContent = contribs;
    if (elP) elP.textContent = pending;

    // ── Populate info strip ───────────────────────────────────
    var elEmail = document.getElementById('profileInfoEmail');
    var elPhone = document.getElementById('profileInfoPhone');
    if (elEmail) elEmail.textContent = user.email || '—';
    if (elPhone) elPhone.textContent = user.phone || '—';

    // ── Populate edit form ────────────────────────────────────
    var fFirst = document.getElementById('editFirstName');
    var fLast  = document.getElementById('editLastName');
    var fEmail = document.getElementById('editEmail');
    var fPhone = document.getElementById('editPhone');
    if (fFirst) fFirst.value = user.firstName || '';
    if (fLast)  fLast.value  = user.lastName  || '';
    if (fEmail) fEmail.value = user.email     || '';
    if (fPhone) fPhone.value = user.phone     || '';

    // ── Alert helper ──────────────────────────────────────────
    var alertEl = document.getElementById('profileAlert');

    function showAlert(msg, type) {
        if (!alertEl) return;
        alertEl.className  = 'alert alert-' + type + ' d-flex align-items-center gap-2 mb-4';
        alertEl.innerHTML  = '<i class="fa-solid ' +
            (type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation') +
            ' flex-shrink-0"></i><span>' + msg + '</span>';
        alertEl.classList.remove('d-none');
        clearTimeout(alertEl._t);
        alertEl._t = setTimeout(function () { alertEl.classList.add('d-none'); }, 4000);
    }

    // ── Tab switching ─────────────────────────────────────────
    document.querySelectorAll('.profile-tab').forEach(function (btn) {
        btn.addEventListener('click', function () {
            document.querySelectorAll('.profile-tab').forEach(function (b) {
                b.classList.remove('active');
            });
            document.querySelectorAll('.profile-tab-pane').forEach(function (p) {
                p.classList.add('d-none');
            });
            this.classList.add('active');
            var pane = document.getElementById('tab-' + this.dataset.tab);
            if (pane) pane.classList.remove('d-none');
        });
    });

    // ── Toggle password visibility ────────────────────────────
    document.querySelectorAll('.togglePassword').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var input = this.previousElementSibling;
            if (!input) return;
            var show = input.type === 'password';
            input.type        = show ? 'text'     : 'password';
            this.querySelector('i').className = show ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
        });
    });

    // ── Password strength hints ───────────────────────────────
    var newPwdEl = document.getElementById('newPwd');
    if (newPwdEl) {
        newPwdEl.addEventListener('input', function () {
            var v = this.value;
            toggle('hint-length', v.length >= 6);
            toggle('hint-upper',  /[A-Z]/.test(v));
            toggle('hint-number', /[0-9]/.test(v));
        });
    }

    function toggle(id, pass) {
        var el = document.getElementById(id);
        if (el) el.classList.toggle('pass', pass);
    }

    // ── Save personal info ────────────────────────────────────
    var saveBtn = document.getElementById('saveProfileBtn');
    if (saveBtn) {
        saveBtn.addEventListener('click', function () {
            var first = fFirst ? fFirst.value.trim() : '';
            var last  = fLast  ? fLast.value.trim()  : '';
            var email = fEmail ? fEmail.value.trim().toLowerCase() : '';
            var phone = fPhone ? fPhone.value.trim() : '';

            if (!first || !last || !email) {
                showAlert('First name, last name and email are required.', 'danger'); return;
            }

            user.firstName = first;
            user.lastName  = last;
            user.email     = email;
            user.phone     = phone;
            localStorage.setItem('ajoUser', JSON.stringify(user));

            var admins = getAdmins().map(function (a) {
                if (a.email === email) {
                    a.firstName = first; a.lastName = last; a.phone = phone;
                }
                return a;
            });
            saveAdmins(admins);

            // Refresh hero name
            var newFull = (first + ' ' + last).trim();
            if (heroNameEl) heroNameEl.textContent = newFull;
            if (elEmail) elEmail.textContent = email;
            if (elPhone) elPhone.textContent = phone;
            if (initialsEl) {
                initialsEl.textContent = (first.charAt(0) + last.charAt(0)).toUpperCase();
            }

            showAlert('Profile updated successfully.', 'success');
        });
    }

    // ── Avatar upload ─────────────────────────────────────────
    var avatarInput = document.getElementById('avatarInput');
    var uploadBtn   = document.getElementById('uploadAvatarBtn');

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
                if (profileImgEl) {
                    profileImgEl.src = src;
                    profileImgEl.classList.remove('d-none');
                }
                if (initialsEl) initialsEl.style.display = 'none';

                // Update topbar avatar
                initAdminAvatar && (user.avatar = src) && localStorage.setItem('ajoUser', JSON.stringify(user));
                user.avatar = src;
                localStorage.setItem('ajoUser', JSON.stringify(user));

                var admins = getAdmins().map(function (a) {
                    if (a.email === user.email) a.avatar = src;
                    return a;
                });
                saveAdmins(admins);

                // Refresh topbar bubble
                var topbarEl = document.getElementById('adminAvatar');
                if (topbarEl) {
                    if (topbarEl.tagName === 'IMG') {
                        topbarEl.src = src;
                        topbarEl.style.display = 'block';
                    } else {
                        // Was an initials div — rebuild as img
                        var img = document.createElement('img');
                        img.id    = 'adminAvatar';
                        img.src   = src;
                        img.style.cssText = 'width:42px;height:42px;border-radius:50%;object-fit:cover;';
                        topbarEl.replaceWith(img);
                    }
                }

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

            if (!admin)               { showAlert('Admin account not found.',                  'danger'); return; }
            if (admin.password !== current) { showAlert('Current password is incorrect.',      'danger'); return; }
            if (newPwd.length < 6)    { showAlert('New password must be at least 6 characters.','danger'); return; }
            if (newPwd !== confirm)   { showAlert('New passwords do not match.',                'danger'); return; }

            admin.password = newPwd;
            saveAdmins(admins);
            showAlert('Password changed successfully.', 'success');

            ['currentPwd','newPwd','confirmPwd'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.value = '';
            });
            // Reset hints
            ['hint-length','hint-upper','hint-number'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.classList.remove('pass');
            });
        });
    }

    // ── Logout ────────────────────────────────────────────────
    document.querySelectorAll('[data-logout]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            localStorage.removeItem('isLoggedIn');
            window.location.replace('adminlogin.html');
        });
    });

});
