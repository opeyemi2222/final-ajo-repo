/* ============================================================
   AJO SAVE — REPORTS PAGE  (admin/js/reports.js)
   ============================================================ */

// ── Colour palette ────────────────────────────────────────────
var BLUE    = '#2563eb';
var GREEN   = '#059669';
var AMBER   = '#d97706';
var INDIGO  = '#4f46e5';
var RED     = '#dc2626';
var SLATE   = '#64748b';

// ── Summary cards ─────────────────────────────────────────────
function loadReportSummary() {
    var stats   = getMemberStats();
    var savings = getTotalSavings();
    var contribs = getTotalContributions();
    var pending  = getPendingWithdrawals().length;

    document.getElementById('rptMembers').textContent  = stats.total;
    document.getElementById('rptSavings').textContent  = fmtMoney(savings);
    document.getElementById('rptContribs').textContent = fmtMoney(contribs);
    document.getElementById('rptPending').textContent  = pending;
}

// ── Monthly contributions bar chart ──────────────────────────
function buildMonthlyChart() {
    var ctx = document.getElementById('monthlyChart');
    if (!ctx) return;

    var allContribs = getAllContributions();
    var now         = new Date();
    var monthNames  = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

    // Build last-6-months buckets
    var months = [];
    for (var i = 5; i >= 0; i--) {
        var d   = new Date(now.getFullYear(), now.getMonth() - i, 1);
        var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
        months.push({ key: key, label: monthNames[d.getMonth()], contrib: 0, withdraw: 0 });
    }

    allContribs.forEach(function (e) {
        var k = new Date(e.date).getFullYear() + '-' +
                String(new Date(e.date).getMonth() + 1).padStart(2, '0');
        var bucket = months.find(function (m) { return m.key === k; });
        if (bucket) {
            if (e.type === 'contribute') bucket.contrib  += e.amount;
            else                         bucket.withdraw += e.amount;
        }
    });

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: months.map(function (m) { return m.label; }),
            datasets: [
                {
                    label: 'Contributions',
                    data:  months.map(function (m) { return m.contrib; }),
                    backgroundColor: BLUE,
                    borderRadius:    6,
                    borderSkipped:   false
                },
                {
                    label: 'Withdrawals',
                    data:  months.map(function (m) { return m.withdraw; }),
                    backgroundColor: INDIGO,
                    borderRadius:    6,
                    borderSkipped:   false,
                    opacity:         0.7
                }
            ]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'top' },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            return ctx.dataset.label + ': ₦' +
                                   Number(ctx.raw).toLocaleString('en-NG');
                        }
                    }
                }
            },
            scales: {
                y: {
                    ticks: {
                        callback: function (v) { return '₦' + Number(v).toLocaleString('en-NG'); }
                    },
                    grid: { color: 'rgba(0,0,0,0.05)' }
                },
                x: { grid: { display: false } }
            }
        }
    });
}

// ── Payment status doughnut chart ─────────────────────────────
function buildStatusChart() {
    var ctx = document.getElementById('statusChart');
    if (!ctx) return;

    var all       = getAllPayments();
    var completed = all.filter(function (p) { return p.status === 'Completed'; }).length;
    var pending   = all.filter(function (p) { return p.status === 'Pending';   }).length;
    var upcoming  = all.filter(function (p) { return p.status === 'Upcoming';  }).length;
    var total     = all.length;

    if (!total) {
        ctx.parentElement.innerHTML +=
            '<p class="text-muted text-center" style="font-size:13px;margin-top:12px;">No payment data yet.</p>';
        return;
    }

    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Completed', 'Pending', 'Upcoming'],
            datasets: [{
                data:            [completed, pending, upcoming],
                backgroundColor: [GREEN, AMBER, BLUE],
                borderWidth:     0,
                hoverOffset:     6
            }]
        },
        options: {
            responsive: true,
            cutout: '68%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            var pct = total > 0
                                ? Math.round((ctx.raw / total) * 100) + '%'
                                : '0%';
                            return ctx.label + ': ' + ctx.raw + ' (' + pct + ')';
                        }
                    }
                }
            }
        }
    });

    // Custom legend
    var legendEl = document.getElementById('statusLegend');
    if (legendEl) {
        var items = [
            { label: 'Completed', count: completed, color: GREEN },
            { label: 'Pending',   count: pending,   color: AMBER },
            { label: 'Upcoming',  count: upcoming,  color: BLUE  }
        ];
        legendEl.innerHTML = items.map(function (item) {
            var pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            return '<div style="display:flex;align-items:center;justify-content:space-between;' +
                   'padding:6px 0;border-bottom:1px solid #f1f5f9;">' +
                       '<span style="display:flex;align-items:center;gap:8px;">' +
                           '<span style="width:10px;height:10px;border-radius:50%;' +
                                  'background:' + item.color + ';display:inline-block;"></span>' +
                           item.label +
                       '</span>' +
                       '<strong>' + item.count + ' <span style="color:#94a3b8;font-weight:400;">(' + pct + '%)</span></strong>' +
                   '</div>';
        }).join('');
    }
}

// ── Top contributors table ─────────────────────────────────────
function buildTopContribs() {
    var tbody    = document.getElementById('topContribsBody');
    var subtitle = document.getElementById('topContribsSubtitle');
    if (!tbody) return;

    var accounts = getAccounts();

    var rows = accounts.map(function (acc) {
        var data      = getMemberContribData(acc.email);
        var payments  = getMemberPayments(acc.email);
        var totalIn   = (data.history || [])
            .filter(function (e) { return e.type === 'contribute'; })
            .reduce(function (s, e) { return s + e.amount; }, 0);
        var totalOut  = (data.history || [])
            .filter(function (e) { return e.type === 'withdraw'; })
            .reduce(function (s, e) { return s + e.amount; }, 0);
        var balance   = Math.max(0, totalIn - totalOut);
        var active    = data.history && data.history.length > 0;
        return {
            name:      acc.name || acc.email,
            email:     acc.email,
            memberId:  acc.memberId,
            totalIn:   totalIn,
            totalOut:  totalOut,
            balance:   balance,
            payments:  payments.length,
            active:    active
        };
    });

    // Sort by totalIn descending
    rows.sort(function (a, b) { return b.totalIn - a.totalIn; });

    if (subtitle) {
        subtitle.textContent = rows.length + ' member' + (rows.length !== 1 ? 's' : '');
    }

    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4">No members yet.</td></tr>';
        return;
    }

    var medals = ['🥇', '🥈', '🥉'];

    tbody.innerHTML = rows.map(function (r, i) {
        var rank  = i < 3 ? medals[i] : (i + 1);
        var badge = r.active
            ? '<span class="badge bg-success">Active</span>'
            : '<span class="badge bg-secondary">No activity</span>';
        return '<tr>' +
            '<td>' + rank + '</td>' +
            '<td><strong>' + r.name + '</strong>' +
                '<div style="font-size:11px;color:#94a3b8;">' + r.email + '</div></td>' +
            '<td style="font-family:monospace;font-size:11px;color:#64748b;">' + fmtMemberId(r.memberId) + '</td>' +
            '<td style="font-weight:700;color:' + GREEN + ';">' + fmtMoney(r.totalIn) + '</td>' +
            '<td style="color:' + RED + ';">' + fmtMoney(r.totalOut) + '</td>' +
            '<td style="font-weight:700;color:' + BLUE + ';">' + fmtMoney(r.balance) + '</td>' +
            '<td>' + r.payments + '</td>' +
            '<td>' + badge + '</td>' +
        '</tr>';
    }).join('');
}

// ── CSV export ────────────────────────────────────────────────
function exportCsv() {
    var accounts = getAccounts();

    var rows = [['Rank', 'Name', 'Email', 'Member ID', 'Total Contributed', 'Total Withdrawn', 'Current Balance', 'Payments', 'Status']];

    var data = accounts.map(function (acc) {
        var cd      = getMemberContribData(acc.email);
        var pmts    = getMemberPayments(acc.email);
        var totalIn = (cd.history || []).filter(function (e) { return e.type === 'contribute'; })
                                        .reduce(function (s, e) { return s + e.amount; }, 0);
        var totalOut = (cd.history || []).filter(function (e) { return e.type === 'withdraw'; })
                                         .reduce(function (s, e) { return s + e.amount; }, 0);
        return {
            name:     acc.name || acc.email,
            email:    acc.email,
            memberId: fmtMemberId(acc.memberId),
            totalIn:  totalIn,
            totalOut: totalOut,
            balance:  Math.max(0, totalIn - totalOut),
            payments: pmts.length,
            active:   cd.history && cd.history.length > 0
        };
    }).sort(function (a, b) { return b.totalIn - a.totalIn; });

    data.forEach(function (r, i) {
        rows.push([
            i + 1,
            r.name,
            r.email,
            r.memberId,
            r.totalIn,
            r.totalOut,
            r.balance,
            r.payments,
            r.active ? 'Active' : 'No activity'
        ]);
    });

    var csv  = rows.map(function (r) { return r.join(','); }).join('\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url  = URL.createObjectURL(blob);
    var date = new Date().toISOString().slice(0, 10);
    var a    = document.createElement('a');
    a.href     = url;
    a.download = 'ajo_report_' + date + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    adminToast('Report exported as CSV.', 'success');
}

// ── Print ─────────────────────────────────────────────────────
function printReport() {
    window.print();
}

// ── Boot ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
    loadReportSummary();
    buildMonthlyChart();
    buildStatusChart();
    buildTopContribs();

    var csvBtn   = document.getElementById('exportCsvBtn');
    var printBtn = document.getElementById('printReportBtn');
    if (csvBtn)   csvBtn.addEventListener('click',   exportCsv);
    if (printBtn) printBtn.addEventListener('click', printReport);
});
