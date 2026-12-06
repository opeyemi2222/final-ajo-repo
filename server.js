import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTransport } from 'nodemailer';
import { App } from '@tinyhttp/app';
import { cors } from '@tinyhttp/cors';
import { Eta } from 'eta';
import { json } from 'milliparsec';
import sirv from 'sirv';
import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import { parseWhere } from 'json-server/lib/parse-where.js';
import { isItem, Service } from 'json-server/lib/service.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';
const eta = new Eta({
  views: join(__dirname, 'node_modules/json-server/views'),
  cache: isProduction,
});
const RESERVED_QUERY_KEYS = new Set(['_sort', '_page', '_per_page', '_embed', '_where']);

function parseListParams(req) {
  const queryString = req.url.split('?')[1] ?? '';
  const params = new URLSearchParams(queryString);
  const filterParams = new URLSearchParams();

  for (const [key, value] of params.entries()) {
    if (!RESERVED_QUERY_KEYS.has(key)) {
      filterParams.append(key, value);
    }
  }

  let where = parseWhere(filterParams.toString());
  const rawWhere = params.get('_where');
  if (typeof rawWhere === 'string') {
    try {
      const parsed = JSON.parse(rawWhere);
      if (typeof parsed === 'object' && parsed !== null) {
        where = parsed;
      }
    } catch {
      // Ignore invalid JSON and fallback to parsed query params
    }
  }

  const pageRaw = params.get('_page');
  const perPageRaw = params.get('_per_page');
  const page = pageRaw === null ? undefined : Number.parseInt(pageRaw, 10);
  const perPage = perPageRaw === null ? undefined : Number.parseInt(perPageRaw, 10);

  return {
    where,
    sort: params.get('_sort') ?? undefined,
    page: Number.isNaN(page) ? undefined : page,
    perPage: Number.isNaN(perPage) ? undefined : perPage,
    embed: req.query['_embed'],
  };
}

function withBody(action) {
  return async (req, res, next) => {
    const { name = '' } = req.params;
    if (!isItem(req.body)) {
      res.status(400).json({ error: 'Body must be a JSON object' });
      return;
    }
    res.locals.data = await action(name, req.body);
    next?.();
  };
}

function withIdAndBody(action) {
  return async (req, res, next) => {
    const { name = '', id = '' } = req.params;
    if (!isItem(req.body)) {
      res.status(400).json({ error: 'Body must be a JSON object' });
      return;
    }
    res.locals.data = await action(name, id, req.body);
    next?.();
  };
}

function createApp(db, options = {}) {
  const service = new Service(db);
  const app = new App();

  app.use(sirv('public', { dev: !isProduction }));
  options.static
    ?.map((path) => (isAbsolute(path) ? path : join(process.cwd(), path)))
    .forEach((dir) => app.use(sirv(dir, { dev: !isProduction })));

  app.use((req, res, next) => {
    return cors({
      allowedHeaders: req.headers['access-control-request-headers']?.split(',').map((h) => h.trim()),
    })(req, res, next);
  }).options('*', cors());

  app.use(json());

  // ── In-memory OTP store { email → { code, expiresAt } } ──────
  const otpStore = new Map();

  // ── Nodemailer transporter (uses env vars for credentials) ────
  // Set GMAIL_USER and GMAIL_PASS (App Password) in your environment.
  const mailer = createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER || '',
      pass: process.env.GMAIL_PASS || '',
    },
  });

  // ── POST /send-otp ────────────────────────────────────────────
  // Body: { email }
  // Generates a 6-digit OTP, stores it for 10 min, and emails it.
  app.post('/send-otp', async (req, res) => {
    const { email } = req.body ?? {};
    if (!email) { res.status(400).json({ error: 'email is required.' }); return; }

    const emailLower = email.toLowerCase().trim();
    const code       = String(Math.floor(100000 + Math.random() * 900000)); // 6 digits
    const expiresAt  = Date.now() + 10 * 60 * 1000; // 10 minutes

    otpStore.set(emailLower, { code, expiresAt });

    // Try to send the real email; fall back to dev mode when not configured or credentials fail
    if (process.env.GMAIL_USER && process.env.GMAIL_PASS) {
      try {
        await mailer.sendMail({
          from:    `"AJO Savings" <${process.env.GMAIL_USER}>`,
          to:      emailLower,
          subject: 'Your AJO Savings Verification Code',
          html: `
            <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;">
              <div style="background:#0b2d89;padding:28px 32px;border-radius:12px 12px 0 0;">
                <h2 style="color:#fff;margin:0;font-size:20px;">🐷 AJO Savings</h2>
                <p style="color:rgba(255,255,255,.7);margin:6px 0 0;font-size:13px;">Email Verification</p>
              </div>
              <div style="background:#fff;padding:32px;border:1px solid #e1e6ef;border-top:none;border-radius:0 0 12px 12px;">
                <p style="margin:0 0 20px;font-size:15px;color:#172033;">Hi there,</p>
                <p style="margin:0 0 24px;font-size:14px;color:#374151;line-height:1.6;">
                  Use the code below to verify your email address. It expires in <strong>10 minutes</strong>.
                </p>
                <div style="background:#f0f4ff;border:2px solid #c7d9ff;border-radius:10px;
                            padding:20px;text-align:center;margin-bottom:24px;">
                  <span style="font-size:36px;font-weight:900;letter-spacing:10px;
                               color:#0b2d89;font-family:monospace;">${code}</span>
                </div>
                <p style="margin:0;font-size:13px;color:#9ca3af;">
                  If you didn't request this, you can safely ignore this email.
                </p>
              </div>
            </div>`,
        });
        // Email sent successfully — respond without devCode
        res.json({ ok: true, message: 'OTP sent.' });
        return;
      } catch (mailErr) {
        // Credentials wrong / network issue — fall through to dev mode below
        console.error('[OTP] Email send failed:', mailErr.message);
        console.log(`[OTP] Falling back to dev mode. ${emailLower} → ${code}`);
      }
    }

    // Dev mode (Gmail not configured, or credentials failed):
    // Return the code in the response so the register page can auto-fill it.
    console.log(`[OTP] ${emailLower} → ${code}  (expires ${new Date(expiresAt).toISOString()})`);
    res.json({ ok: true, message: 'OTP sent.', devCode: code });
  });

  // ── POST /verify-otp ──────────────────────────────────────────
  // Body: { email, code }
  app.post('/verify-otp', (req, res) => {
    const { email, code } = req.body ?? {};
    if (!email || !code) { res.status(400).json({ error: 'email and code are required.' }); return; }

    const emailLower = email.toLowerCase().trim();
    const entry      = otpStore.get(emailLower);

    if (!entry) {
      res.status(400).json({ error: 'No OTP found for this email. Please request a new one.' });
      return;
    }
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(emailLower);
      res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
      return;
    }
    if (String(code).trim() !== entry.code) {
      res.status(400).json({ error: 'Incorrect code. Please try again.' });
      return;
    }

    otpStore.delete(emailLower); // single-use
    res.json({ ok: true, message: 'Email verified.' });
  });

  app.get('/', (_req, res) => res.send(eta.render('index.html', { data: db.data })));

  app.use((req, res, next) => {
    if (req.method === 'GET' && req.path === '/members') {
      const members = db.data?.members ?? [];

      // If the caller wants all records (e.g. _per_page=1000 or _all=1),
      // skip pagination and return the full array directly.
      const perPageRaw = req.query['_per_page'];
      const wantAll = req.query['_all'] === '1' ||
                      (perPageRaw !== undefined && Number(perPageRaw) >= 1000);

      if (wantAll) {
        res.json(members);
        return;
      }

      const page  = Number(req.query.page  ?? 1);
      const limit = Number(req.query.limit ?? 5);
      const start = (page - 1) * limit;
      const end   = start + limit;

      res.json({
        data: members.slice(start, end),
        page,
        limit,
        total: members.length,
        totalPages: Math.max(1, Math.ceil(members.length / limit)),
      });
      return;
    }

    if (req.method === 'POST' && req.path === '/contributions') {
      req.body.createdAt = new Date().toISOString();
    }

    next();
  });

  // ── /check-duplicate ─────────────────────────────────────────
  // Quick pre-flight check called from step 1 and step 3 of registration.
  // Body: { email?, phone?, name?, nin?, bvn? }
  // Returns 200 { ok:true } if no conflicts, 409 { error, field } if duplicate found.
  app.post('/check-duplicate', (req, res) => {
    const { email, phone, name, nin, bvn } = req.body ?? {};
    const users = db.data.users ?? [];

    for (const u of users) {
      if (!u.email) continue; // skip admin seed user
      if (email  && u.email?.toLowerCase()         === String(email).toLowerCase().trim())
        return res.status(409).json({ error: 'This email address is already registered.', field: 'email' });
      if (phone  && (u.phone||'').replace(/\s/g,'') === String(phone).replace(/\s/g,'').trim())
        return res.status(409).json({ error: 'This phone number is already registered.', field: 'phone' });
      if (name   && (u.name||'').toLowerCase().trim() === String(name).toLowerCase().trim())
        return res.status(409).json({ error: 'An account with this full name already exists.', field: 'name' });
      if (nin    && u.nin && u.nin.trim()             === String(nin).trim())
        return res.status(409).json({ error: 'This NIN is already registered to another account.', field: 'nin' });
      if (bvn    && u.bvn && u.bvn.trim()             === String(bvn).trim())
        return res.status(409).json({ error: 'This BVN is already registered to another account.', field: 'bvn' });
    }

    res.json({ ok: true });
  });

  // ── /register ─────────────────────────────────────────────────
  // Creates a new entry in db.data.users and db.data.members.
  // Checks for duplicates on: email, phone, NIN, BVN, and full name.
  app.post('/register', async (req, res) => {
    const { name, email, phone, password } = req.body ?? {};

    if (!name || !email || !phone || !password) {
      res.status(400).json({ error: 'name, email, phone and password are required.' });
      return;
    }

    const emailLower = String(email).toLowerCase().trim();
    const phoneTrim  = String(phone).trim();
    const nameTrim   = String(name).trim().toLowerCase();
    const ninTrim    = String(req.body.nin  || '').trim();
    const bvnTrim    = String(req.body.bvn  || '').trim();

    const users = db.data.users ?? [];

    // ── Duplicate checks ────────────────────────────────────────
    for (const u of users) {
      // Skip the admin seed user which has no email
      if (!u.email) continue;

      if (u.email.toLowerCase() === emailLower) {
        res.status(409).json({ error: 'An account with this email address already exists.' });
        return;
      }
      if (u.phone && u.phone.replace(/\s/g,'') === phoneTrim.replace(/\s/g,'')) {
        res.status(409).json({ error: 'An account with this phone number already exists.' });
        return;
      }
      if (ninTrim && u.nin && u.nin.trim() === ninTrim) {
        res.status(409).json({ error: 'An account with this NIN already exists.' });
        return;
      }
      if (bvnTrim && u.bvn && u.bvn.trim() === bvnTrim) {
        res.status(409).json({ error: 'An account with this BVN already exists.' });
        return;
      }
      if ((u.name || '').trim().toLowerCase() === nameTrim) {
        res.status(409).json({ error: 'An account with this full name already exists. If this is you, please sign in.' });
        return;
      }
    }

    // Generate a numeric id one higher than the current max
    const maxId = users.reduce((m, u) => Math.max(m, Number(u.id) || 0), 0);
    const newId = String(maxId + 1);
    const now   = new Date().toISOString();

    const newUser = {
      id:          newId,
      name:        String(name).trim(),
      email:       emailLower,
      phone:       phoneTrim,
      password:    String(password),
      avatar:      req.body.avatar      ?? '',
      memberId:    req.body.memberId    ?? '',
      memberSince: req.body.memberSince ?? now.slice(0, 10),
      role:        req.body.role        ?? 'Savings Member',
      group:       req.body.group       ?? 'AJO Savings Group',
      nin:         ninTrim,
      bvn:         bvnTrim,
      idType:      req.body.idType      ?? '',
      kycStatus:   req.body.kycStatus   ?? 'pending_review',
      createdAt:   now,
    };

    db.data.users.push(newUser);

    // Also add to members list so the admin panel can see them
    const allMembers = db.data.members ?? [];
    const maxMemberId = allMembers.reduce((m, u) => Math.max(m, Number(u.id) || 0), 0);

    db.data.members.push({
      id:     String(maxMemberId + 1),
      name:   newUser.name,
      email:  newUser.email,
      phone:  newUser.phone,
      joined: now.slice(0, 10),
      status: 'active',
    });

    await db.write();

    const { password: _pw, nin: _n, bvn: _b, ...safeUser } = newUser;
    res.status(201).json(safeUser);
  });

  // ── /sync-user-data ──────────────────────────────────────────
  // Called by user pages after every localStorage write.
  // Upserts contribution history and scheduled payments for one user into db.json
  // so the admin dashboard always has live data.
  //
  // Body: {
  //   email       : string   (required — identifies the member)
  //   contribData : { goal, history: [...] }  (optional)
  //   payments    : [...]                     (optional — full scheduledPayments array)
  // }
  // ── /expire-payments ─────────────────────────────────────────
  // Body: { ids: string[], expiredAt: string }
  // Marks each listed payment id as status='expired' in db.json.
  // Only updates if the payment is NOT already paid/completed.
  app.post('/expire-payments', async (req, res) => {
    const { ids, expiredAt } = req.body ?? {};
    if (!Array.isArray(ids) || !ids.length) {
      res.status(400).json({ error: 'ids array is required.' });
      return;
    }
    const expiredAtStr = expiredAt || new Date().toISOString();
    const idSet = new Set(ids.map(String));
    let updated = 0;
    (db.data.payments ?? []).forEach((p) => {
      if (!idSet.has(String(p.id))) return;
      const s = String(p.status || '').toLowerCase();
      if (s === 'paid' || s === 'completed') return; // never touch paid
      p.status    = 'expired';
      p.expiredAt = expiredAtStr;
      updated++;
    });
    await db.write();
    res.json({ ok: true, updated });
  });

  app.post('/sync-user-data', async (req, res) => {
    const { email, contribData, payments } = req.body ?? {};

    if (!email) {
      res.status(400).json({ error: 'email is required.' });
      return;
    }

    const emailLower = email.toLowerCase().trim();

    // Resolve user record so we can attach name + memberId to every entry
    const userRecord = (db.data.users ?? []).find(
      (u) => u.email?.toLowerCase() === emailLower,
    );
    const memberName = userRecord?.name || emailLower;
    const memberId   = userRecord?.memberId || userRecord?.id || emailLower;

    // ── Sync contributions ────────────────────────────────────
    if (contribData && Array.isArray(contribData.history)) {
      const existingIds = new Set(
        (db.data.contributions ?? []).map((c) => String(c.id)),
      );

      for (const entry of contribData.history) {
        if (!entry.id || existingIds.has(String(entry.id))) continue; // skip duplicates

        // Only store 'contribute' and 'withdraw' types
        const type = entry.type === 'withdraw' ? 'withdraw' : 'contribute';

        db.data.contributions.push({
          id:           String(entry.id),
          memberId:     memberId,
          email:        emailLower,
          memberName:   memberName,
          type:         type,
          amount:       Number(entry.amount) || 0,
          note:         entry.note || '',
          date:         entry.date || new Date().toISOString(),
          balanceAfter: Number(entry.balanceAfter) || 0,
          createdAt:    entry.date || new Date().toISOString(),
        });
      }
    }

    // ── Sync scheduled payments ───────────────────────────────
    if (Array.isArray(payments)) {
      const existingPayIds = new Set(
        (db.data.payments ?? []).map((p) => String(p.id)),
      );

      for (const p of payments) {
        if (!p.id) continue;

        const pid = String(p.id);
        const status = String(p.status || 'upcoming').toLowerCase();

        if (existingPayIds.has(pid)) {
          // Update status + paidAt + deadline fields if payment already stored
          const idx = db.data.payments.findIndex((x) => String(x.id) === pid);
          if (idx !== -1) {
            db.data.payments[idx].status        = status;
            db.data.payments[idx].paymentMethod = p.paymentMethod || db.data.payments[idx].paymentMethod || '';
            db.data.payments[idx].paidAt        = p.paidAt        || db.data.payments[idx].paidAt || '';
            db.data.payments[idx].cardType      = p.cardType      || db.data.payments[idx].cardType || '';
            db.data.payments[idx].cardLast      = p.cardLast      || db.data.payments[idx].cardLast || '';
            // Preserve deadline management fields
            if (p.deadline)        db.data.payments[idx].deadline        = p.deadline;
            if (p.planId)          db.data.payments[idx].planId          = p.planId;
            if (p.planName)        db.data.payments[idx].planName        = p.planName;
            if (p.expiredAt)       db.data.payments[idx].expiredAt       = p.expiredAt;
            if (p._planGenerated !== undefined) db.data.payments[idx]._planGenerated = p._planGenerated;
          }
        } else {
          db.data.payments.push({
            id:             pid,
            memberId:       memberId,
            email:          emailLower,
            memberName:     memberName,
            payment:        p.payment || 'Scheduled payment',
            amount:         Number(p.amount) || 0,
            date:           p.date || new Date().toISOString(),
            status:         status,
            frequency:      p.frequency || '',
            note:           p.note || '',
            paymentMethod:  p.paymentMethod || '',
            paidAt:         p.paidAt || '',
            cardType:       p.cardType || '',
            cardLast:       p.cardLast || '',
            createdAt:      p.createdAt || new Date().toISOString(),
            // Deadline management fields
            deadline:       p.deadline       || '',
            planId:         p.planId         || '',
            planName:       p.planName       || '',
            expiredAt:      p.expiredAt      || '',
            _planGenerated: p._planGenerated || false,
          });
        }
      }
    }

    await db.write();
    res.json({ ok: true });
  });

  // ── /login ────────────────────────────────────────────────────
  // Validates credentials against db.data.users.
  // Body: { email, password }
  app.post('/login', (req, res) => {
    const { email, password } = req.body ?? {};

    if (!email || !password) {
      res.status(400).json({ error: 'email and password are required.' });
      return;
    }

    const emailLower = email.toLowerCase().trim();

    const matched = (db.data.users ?? []).find(
      (u) => u.email?.toLowerCase() === emailLower && u.password === password,
    );

    if (!matched) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    // Return user without password
    const { password: _pw, ...safeUser } = matched;
    res.json(safeUser);
  });

  app.get('/:name', (req, res, next) => {
    const { name = '' } = req.params;
    const { where, sort, page, perPage, embed } = parseListParams(req);
    res.locals.data = service.find(name, { where, sort, page, perPage, embed });
    next?.();
  });

  app.get('/:name/:id', (req, res, next) => {
    const { name = '', id = '' } = req.params;
    res.locals.data = service.findById(name, id, req.query);
    next?.();
  });

  app.post('/:name', withBody(service.create.bind(service)));
  app.put('/:name', withBody(service.update.bind(service)));
  app.put('/:name/:id', withIdAndBody(service.updateById.bind(service)));
  app.patch('/:name', withBody(service.patch.bind(service)));
  app.patch('/:name/:id', withIdAndBody(service.patchById.bind(service)));
  app.delete('/:name/:id', async (req, res, next) => {
    const { name = '', id = '' } = req.params;
    res.locals.data = await service.destroyById(name, id, req.query['_dependent']);
    next?.();
  });

  app.use('/:name', (req, res) => {
    const { data } = res.locals;
    if (data === undefined) {
      res.status(404).json({ error: 'Not Found' });
    } else {
      if (req.method === 'POST') {
        res.status(201);
      }
      res.json(data);
    }
  });

  return app;
}

const file = join(__dirname, 'db.json');
const adapter = new JSONFile(file);
const db = new Low(adapter, {});

await db.read();

db.data ??= {
  members: [],
  contributions: [],
  payments: [],
  users: [],
};

const app = createApp(db, {});
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`JSON Server is running at http://localhost:${port}`);
});
