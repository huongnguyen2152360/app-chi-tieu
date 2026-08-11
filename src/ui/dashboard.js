import { barChart, escapeXml } from '../charts/bars.js';
import { meter } from '../charts/meter.js';
import { cumulativeSeries, cumulativeChart } from '../charts/cumulative.js';
import { formatVND } from '../format.js';

function daysInMonth(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function previousMonth(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function totalSpent(rows) {
  return rows.filter((r) => r.type === 'Chi').reduce((sum, r) => sum + r.amount, 0);
}

function byCategory(rows, categories) {
  const totals = new Map();
  for (const r of rows) {
    if (r.type !== 'Chi') continue;
    totals.set(r.category, (totals.get(r.category) || 0) + r.amount);
  }
  return [...totals.entries()].map(([name, value]) => ({
    label: name,
    value,
    icon: categories.find((c) => c.name === name)?.icon || '📦',
  }));
}

export async function mountDashboard(root, { db, sync, categories, month }) {
  root.innerHTML = '<p class="sync">Đang tải…</p>';

  // Một tháng = dữ liệu Sheet + dữ liệu máy, gộp theo id (bản trên máy ghi đè
  // vì mới hơn). Dùng chung cho cả tháng này lẫn tháng trước.
  async function monthRows(key) {
    const remote = await sync.pull(key);
    const local = await db.byMonth(key);
    const merged = new Map();
    for (const r of [...remote.transactions, ...local]) merged.set(r.id, r);
    return [...merged.values()];
  }

  let rows;
  let prevRows;
  try {
    rows = await monthRows(month);
    // Tháng trước phải gộp y hệt tháng này. Chỉ đọc từ Sheet thì khi offline
    // ô "so với tháng trước" báo "chưa có dữ liệu" dù IndexedDB đang giữ đủ
    // cả tháng — hai phép tính cạnh nhau mà hiểu khác nhau về nguồn sự thật.
    prevRows = await monthRows(previousMonth(month));
  } catch {
    // db.byMonth() hỏng (quota, transaction bị abort) thì trước đây màn hình
    // đứng nguyên ở "Đang tải…" mãi mãi.
    root.innerHTML = '<p class="sync">Không tải được dữ liệu. Thử lại sau.</p>';
    return;
  }

  const spent = totalSpent(rows);
  const prevSpent = totalSpent(prevRows);

  const width = Math.min(root.clientWidth || 360, 480);
  const days = daysInMonth(month);
  const today = new Date().getDate();

  const totalBudget = categories.reduce((sum, c) => sum + (c.budget || 0), 0);
  const delta =
    prevSpent > 0
      ? `${spent >= prevSpent ? '↑' : '↓'} ${Math.abs(Math.round(((spent - prevSpent) / prevSpent) * 100))}% so với tháng trước`
      : 'Chưa có dữ liệu tháng trước';
  const remaining = totalBudget > 0 ? ` · còn ${formatVND(Math.max(totalBudget - spent, 0))}` : '';

  const meters = categories
    .map((c) => {
      const catSpent = rows
        .filter((r) => r.type === 'Chi' && r.category === c.name)
        .reduce((s, r) => s + r.amount, 0);
      return meter({ label: `${c.icon} ${c.name}`, spent: catSpent, budget: c.budget, width });
    })
    .filter(Boolean)
    .join('');

  root.innerHTML = `
    <p class="hero">${formatVND(spent)}</p>
    <p class="hero-sub">${delta}${remaining}</p>

    <section>
      <h2>Chi theo danh mục</h2>
      ${barChart({ data: byCategory(rows, categories), width })}
    </section>

    ${meters ? `<section><h2>Ngân sách</h2>${meters}</section>` : ''}

    <section>
      <h2>Nhịp chi tiêu</h2>
      ${cumulativeChart({
        series: cumulativeSeries(rows, days),
        budget: totalBudget || null,
        daysInMonth: days,
        today,
        width,
      })}
    </section>

    <section>
      <h2>Giao dịch gần đây</h2>
      <table style="width:100%;border-collapse:collapse;font-size:14px">
        ${rows
          .sort((a, b) => String(b.date).localeCompare(String(a.date)))
          .slice(0, 20)
          // r.date và r.category đến từ Sheet (qua sync.pull()) — cùng loại dữ
          // liệu đã phải escapeXml ở picker (Task 12). Không escape thì "&"/
          // "<" trong một danh mục hay một ô ngày bị sửa tay sẽ phá bảng.
          .map(
            (r) =>
              // formatVND(r.amount) không cần escape: Code.gs luôn Number(t.amount)
              // trước khi ghi, nên kết quả chỉ gồm chữ số, dấu chấm, "đ", "-".
              `<tr><td style="padding:6px 0;color:var(--ink-2)">${escapeXml(r.date)}</td><td>${escapeXml(r.category)}</td><td style="text-align:right">${formatVND(r.amount)}</td></tr>`
          )
          .join('')}
      </table>
    </section>
  `;

  // Chạm vào một thanh → hiện các giao dịch thuộc danh mục đó.
  // Vùng chạm là cả hàng, không chỉ nét vẽ.
  const detail = document.createElement('div');
  detail.className = 'sync';
  root.querySelector('section').appendChild(detail);

  root.querySelector('svg')?.addEventListener('click', (e) => {
    const bar = e.target.closest('.bar');
    if (!bar) return;
    const name = bar.querySelector('title')?.textContent.split(':')[0].replace(/^\S+\s/, '');
    const items = rows.filter((r) => r.type === 'Chi' && r.category === name);
    detail.textContent = items.length
      ? `${name}: ${items.map((r) => `${r.note || r.category} ${formatVND(r.amount)}`).join(' · ')}`
      : '';
  });
}
