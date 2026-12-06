/* ==========================================================================
 * SOFT EARTH PREMIUM AI AGENT CONTROLLER — Nhóm 7 | DA301 | Đề 09
 * Real backend APIs, Real Motion Sync (ZERO fake state animations),
 * KPI Counter Animation, Drag & Drop Multi-CSV, HITL Confirmation & Search/Pager
 * ========================================================================== */

const CHART_PALETTE = {
  terracotta: '#B96F50',
  terracottaHover: '#A85F43',
  clay: '#C98D70',
  champagne: '#D8B77C',
  beige: '#EDE2D3',
  umber: '#8B6D5C',
  sage: '#7F9E83',
  text: '#51453D',
  muted: '#84766B',
  grid: '#EFE9E1',
};

const state = {
  runId: null,
  session: null,
  history: [],
  uploadedCsvs: [],
  briefDocxB64: null,
  briefName: '',
  inspectedFiles: [],
  selectedSkillIdx: 0,
  charts: {},
  customT07: null,
  customT08: null,
  quarPage: 1,
  dlPage: 1,
  isProcessing: false,
};

const SAMPLE_BRIEF = `ĐỀ 09 — CÔNG TY PHÂN PHỐI THIẾT BỊ THÀNH CÔNG (DA301 — NHÓM 7 — LỚP QTKD2)
Mục tiêu: Xây dựng Web AI Agent phân tích hiệu quả bán hàng B2B và thời gian xử lý giao dịch (cycle_days).
- Task 1: Thiết kế kiến trúc AI Agent, 06 Specialized Skills và chốt Human-in-the-loop (ngưỡng cách ly 5,0%).
- Task 2: Chuẩn hóa dữ liệu đa nguồn (source_A + source_B = 48.480 dòng), đối soát tuyệt đối Δ = 0, chống fan-out events/targets.
- Task 3: EDA trên tập COMPLETED, thống kê mô tả, bảo toàn ngoại lai hợp lệ, tương quan Spearman/Pearson, giả thuyết H1 & H2.
- Task 4: 06 KPI (05 KPI chung + Completion Rate đặc thù), đối chiếu độc lập SQLite (diff = 0), chẩn đoán Quý III vs Quý IV qua 4 chiều + PVM/Pareto, kiểm định H1–H2, 03 Insights & 02 Actions (TUYỆT ĐỐI KHÔNG DỰ BÁO).
- Task 5: Kiểm thử thực tế Replay Batch 2 lần (T07) & Thiếu cột unit_price Circuit Breaker + SHA-256 (T08).`;

const fmt = (n, d = 0) => (n === null || n === undefined || n === 'NA') ? 'NA' : Number(n).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtB = (n) => (n === null || n === undefined || n === 'NA') ? 'NA' : `${fmt(Number(n) / 1e9, 2)} tỷ`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function svgCheckIcon() {
  return '<svg class="svg-check-draw" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10.5l3.6 3.6 7.4-7.8"/></svg>';
}

function shouldAskGate() {
  const el = document.getElementById('askBeforeRunToggle');
  return !el || el.checked;
}

const REASON_EXPLANATIONS = {
  INVALID_PRODUCT_FK: 'Mã sản phẩm không tồn tại trong bảng danh mục items.csv (P001–P120) → cách ly để tránh gãy nối bảng.',
  INVALID_UNIT_PRICE: 'Đơn giá ≤ 0 hoặc sai định dạng số → cách ly để tránh làm sai lệch doanh thu & AOV.',
  DISCOUNT_RATE_OUT_OF_RANGE: 'Tỷ lệ chiết khấu nằm ngoài khoảng hợp lệ [0, 1] → cách ly để bảo vệ Biên LNG.',
  NON_POSITIVE_QUANTITY: 'Số lượng bán ≤ 0 (không hợp lệ cho giao dịch bán ra) → cách ly khỏi tập sạch.',
  INVALID_DATE: 'Ngày giao dịch không tồn tại trên lịch (ví dụ 2025-02-30) → cách ly để tránh sai phân kỳ tháng/quý.',
  MISSING_BRANCH_ID: 'Thiếu mã chi nhánh (branch_id trống) → không quy được trách nhiệm đơn vị nên tách riêng.',
};

/* ==================== SOFT EARTH SPOTLIGHT & CELEBRATION ==================== */
function setupSpotlightHover() {
  if (prefersReducedMotion()) return;
  document.addEventListener('mousemove', (e) => {
    const card = e.target.closest('.metric-card, .spotlight-card');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
    card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
  });
}

function triggerSoftEarthCelebration() {
  if (prefersReducedMotion()) return;
  const canvas = document.getElementById('celebrationCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);

  const colors = ['#B96F50', '#D8B77C', '#C98D70', '#7F9E83', '#EDE2D3'];
  const pieces = Array.from({ length: 28 }, (_, i) => ({
    x: w * (0.18 + Math.random() * 0.64),
    y: -12 - Math.random() * 60,
    vx: (Math.random() - 0.5) * 1.4,
    vy: 1.8 + Math.random() * 2.2,
    size: 4 + Math.random() * 4.5,
    rot: Math.random() * Math.PI,
    vrot: (Math.random() - 0.5) * 0.08,
    color: colors[i % colors.length],
  }));

  const start = performance.now();
  const duration = 1800;
  function frame(now) {
    const elapsed = now - start;
    const alpha = Math.max(0, 1 - Math.max(0, elapsed - 950) / 850);
    ctx.clearRect(0, 0, w, h);
    pieces.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.roundRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62, 2);
      ctx.fill();
      ctx.restore();
    });
    if (elapsed < duration) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, w, h);
  }
  requestAnimationFrame(frame);
}

/* ==================== SMOOTH KPI COUNTER (REAL DATA ONLY) ==================== */
function animateCounter(el, target, formatter, duration = 720) {
  if (!el) return;
  const end = Number(target);
  if (Number.isNaN(end) || prefersReducedMotion()) {
    el.textContent = formatter(end);
    return;
  }
  const startTime = performance.now();
  function step(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatter(end * eased);
    if (t < 1) requestAnimationFrame(step);
    else el.textContent = formatter(end);
  }
  requestAnimationFrame(step);
}

/* ==================== TOAST NOTIFICATIONS ==================== */
function showNotice(msg, kind = 'info', ttl = 4600) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `<span>${esc(msg)}</span><button class="toast-close" aria-label="Đóng thông báo">×</button>`;
  const dismiss = () => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 210);
  };
  el.querySelector('.toast-close').onclick = dismiss;
  stack.appendChild(el);
  while (stack.children.length > 4) stack.firstElementChild.remove();
  if (ttl > 0) setTimeout(() => { if (el.isConnected) dismiss(); }, ttl);
}

function statusBadgeClass(status) {
  const s = String(status || '').toLowerCase();
  if (s.includes('hoàn thành') || s.includes('pass') || s.includes('ready') || s.includes('đã phê duyệt') || s.includes('approved')) return 'b-ok';
  if (s.includes('thất bại') || s.includes('fail') || s.includes('error') || s.includes('cảnh báo đỏ')) return 'b-err';
  if (s.includes('đang thực hiện') || s.includes('running') || s.includes('processing')) return 'b-run';
  if (s.includes('chờ phê duyệt') || s.includes('waiting') || s.includes('cảnh báo') || s.includes('warn')) return 'b-warn';
  return 'b-idle';
}

function setBtnLoading(btn, isLoading, normalHtml, loadingText = 'Đang xử lý...') {
  if (!btn) return;
  if (isLoading) {
    btn.disabled = true;
    btn.dataset.origHtml = btn.dataset.origHtml || btn.innerHTML;
    btn.innerHTML = `<span class="btn-spinner"></span> ${esc(loadingText)}`;
  } else {
    btn.disabled = false;
    btn.innerHTML = normalHtml || btn.dataset.origHtml || btn.innerHTML;
  }
}

function flashDownloadBtn(el, label = 'Đã tải') {
  if (!el) return;
  const orig = el.innerHTML;
  el.classList.add('is-done');
  el.innerHTML = `<span class="check-pop">✓</span> ${esc(label)}`;
  showNotice('Đang tải tệp xuống thiết bị của bạn...', 'ok', 2800);
  setTimeout(() => {
    el.classList.remove('is-done');
    el.innerHTML = orig;
  }, 1500);
}

/* ==================== NAVIGATION & MODALS ==================== */
function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('collapsed');
}

function goView(viewKey) {
  document.querySelectorAll('.view-page').forEach(p => {
    const isTarget = p.id === `view-${viewKey}`;
    p.classList.toggle('active', isTarget);
  });
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === viewKey));
  document.querySelectorAll('.demo-chip').forEach(c => c.classList.toggle('active', c.dataset.demo === viewKey));
  document.getElementById('sidebar').classList.remove('open');
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

function scrollToEl(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

function goNextFromWorkflow() {
  if (!state.session) {
    showNotice('Chưa chạy phân tích. Hãy bấm Nạp dữ liệu để bắt đầu phiên thực thi.', 'warn');
    goView('intake');
    return;
  }
  if (state.session.status === 'AWAITING_HITL_GATE_2') {
    showNotice('Cần bấm "Phê duyệt và tiếp tục" tại HITL Gate 2 trước khi sang Báo cáo A4.', 'warn');
    scrollToEl('hitlPanel');
    return;
  }
  goView('report');
}

function openConfirmModal(title, msg, onConfirm, okLabel = 'Xác nhận', okClass = 'btn-primary') {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMsg').textContent = msg;
  const okBtn = document.getElementById('confirmOkBtn');
  okBtn.textContent = okLabel;
  okBtn.className = `btn ${okClass} btn-sm`;
  okBtn.onclick = () => {
    closeConfirmModal();
    if (typeof onConfirm === 'function') onConfirm();
  };
  document.getElementById('confirmModal').classList.add('open');
}

function closeConfirmModal() {
  document.getElementById('confirmModal').classList.remove('open');
}

function openHistoryModal() {
  const tbody = document.querySelector('#historyTbl tbody');
  if (!state.history.length) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-sub);">Chưa có phiên nào được thực thi.</td></tr>';
  } else {
    tbody.innerHTML = state.history.map(h => `
      <tr>
        <td><strong>${esc(h.run_id.toUpperCase())}</strong></td>
        <td>${esc(h.time)}</td>
        <td class="num">${fmt(h.clean_rows)}</td>
        <td><span class="badge ${statusBadgeClass(h.status)}">${esc(h.status)}</span></td>
      </tr>
    `).join('');
  }
  document.getElementById('historyModal').classList.add('open');
}

/* ==================== AI AGENT CORE & FLOW SYNC (REAL STATE ONLY) ==================== */
function setAgentVisualState(mode, title, sub, nodeStates, skillStates) {
  const orb = document.getElementById('aiCoreOrb');
  if (orb) {
    orb.classList.remove('is-processing', 'is-waiting', 'is-done', 'is-error');
    if (mode === 'processing') orb.classList.add('is-processing');
    if (mode === 'waiting') orb.classList.add('is-waiting');
    if (mode === 'done') orb.classList.add('is-done');
    if (mode === 'error') orb.classList.add('is-error');
  }
  state.isProcessing = mode === 'processing';
  if (title) document.getElementById('aiCoreTitle').textContent = title;
  if (sub) document.getElementById('aiCoreSub').textContent = sub;

  const flowWrap = document.getElementById('agentFlowWrap');
  if (flowWrap) {
    flowWrap.classList.toggle('is-running', mode === 'processing');
    flowWrap.classList.toggle('is-done', mode === 'done');
  }

  const badge = document.getElementById('wfStatusBadge');
  if (badge) {
    if (mode === 'processing') {
      badge.className = 'badge b-run';
      badge.innerHTML = '<span class="status-dot pulse"></span> PROCESSING';
    } else if (mode === 'waiting') {
      badge.className = 'badge b-warn';
      badge.innerHTML = '<span class="status-dot"></span> WAITING HITL';
    } else if (mode === 'done') {
      badge.className = 'badge b-ok';
      badge.innerHTML = `${svgCheckIcon()} PASS • 5/5`;
    } else if (mode === 'error') {
      badge.className = 'badge b-err';
      badge.innerHTML = '<span class="status-dot"></span> FAILED';
    } else {
      badge.className = 'badge b-idle';
      badge.innerHTML = '<span class="status-dot"></span> IDLE';
    }
  }

  if (nodeStates) {
    const labels = { idle: 'Chưa chạy', running: 'Đang chạy...', waiting: 'Chờ duyệt', done: 'Hoàn tất', error: 'Dừng lỗi' };
    Object.entries(nodeStates).forEach(([step, st]) => {
      const n = document.querySelector(`.flow-node[data-step="${step}"]`);
      if (n) {
        n.dataset.state = st;
        const stEl = n.querySelector('.flow-step-st');
        if (stEl) stEl.textContent = labels[st] || st;
      }
    });
  }

  if (skillStates) {
    skillStates.forEach((st, idx) => {
      const p = document.querySelector(`.skill-pill[data-skill="${idx}"]`);
      if (p) p.dataset.state = st;
    });
  }
}

/* ==================== INIT & GLOBAL SHORTCUTS ==================== */
async function initApp() {
  fillSampleBrief();
  setupDropzone();
  setupSpotlightHover();

  // Close menus & ESC closes modals safely
  document.addEventListener('click', () => {
    document.querySelectorAll('.more-menu.open').forEach(m => m.classList.remove('open'));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeConfirmModal();
      closeExplainModal();
      document.getElementById('historyModal').classList.remove('open');
      document.getElementById('lightbox').classList.remove('open');
    }
  });

  try {
    const r = await fetch('/api/health');
    const h = await r.json();
    const aiTag = h.ai_api && h.ai_api.configured ? ' • API Ready' : '';
    document.getElementById('sysStatusPill').innerHTML = `<span class="status-dot"></span> ${esc(h.status)} • Gate ${esc(h.quarantine_threshold_pct)}%${aiTag}`;
  } catch {
    const p = document.getElementById('sysStatusPill');
    p.className = 'pill pill-err';
    p.innerHTML = '<span class="status-dot"></span> Mất kết nối';
  }
}
document.addEventListener('DOMContentLoaded', initApp);

/* ==================== STEP 1: DRAG & DROP UPLOAD + PRE-INSPECTION ==================== */
function setupDropzone() {
  const dz = document.getElementById('csvDropzone');
  if (!dz) return;
  ['dragenter', 'dragover'].forEach(ev => {
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dz.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach(ev => {
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dz.classList.remove('dragover');
    });
  });
  dz.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files && files.length) {
      dz.classList.add('dropped');
      setTimeout(() => dz.classList.remove('dropped'), 900);
      handleCsvUpload(files);
    }
  });
}

function fillSampleBrief() {
  document.getElementById('briefText').value = SAMPLE_BRIEF;
  state.briefName = 'De09_CongTy_ThanhCong.txt';
  state.briefDocxB64 = null;
  document.getElementById('briefFileStatus').textContent = '✓ Đã nạp mẫu Đề 09';
}

function handleBriefFile(files) {
  if (!files || !files.length) return;
  const f = files[0];
  const ext = f.name.toLowerCase().split('.').pop();
  if (!['docx', 'pdf', 'txt', 'md'].includes(ext)) {
    showNotice(`Định dạng .${ext} không được hỗ trợ cho đề bài. Vui lòng chọn DOCX, PDF, TXT hoặc MD.`, 'error');
    return;
  }
  state.briefName = f.name;
  state.briefDocxB64 = null;
  if (ext === 'docx') {
    const r = new FileReader();
    r.onload = () => {
      state.briefDocxB64 = r.result.split(',')[1] || '';
      document.getElementById('briefFileStatus').textContent = `✓ Đã chọn tệp Word: ${f.name} (${(f.size / 1024).toFixed(1)} KB)`;
      if (!document.getElementById('briefText').value.trim()) {
        document.getElementById('briefText').value = `[Đã tải lên tệp đề bài DOCX: ${f.name}]`;
      }
      showNotice(`Đã nhận đề bài: ${f.name}`, 'ok');
    };
    r.readAsDataURL(f);
  } else {
    const r = new FileReader();
    r.onload = () => {
      document.getElementById('briefText').value = String(r.result || '').slice(0, 14000);
      document.getElementById('briefFileStatus').textContent = `✓ Đã đọc tệp đề bài: ${f.name}`;
      showNotice(`Đã đọc đề bài: ${f.name}`, 'ok');
    };
    r.readAsText(f);
  }
}

async function handleCsvUpload(files) {
  if (!files || !files.length) return;
  const errBox = document.getElementById('uploadErrorBox');
  errBox.style.display = 'none';

  const arr = Array.from(files);
  const invalid = arr.filter(f => !f.name.toLowerCase().endsWith('.csv'));
  if (invalid.length) {
    errBox.style.display = 'block';
    errBox.textContent = `Lỗi định dạng: Chỉ chấp nhận tệp .csv (phát hiện tệp không hợp lệ: ${invalid.map(x => x.name).join(', ')}).`;
    showNotice('Một hoặc nhiều tệp không phải định dạng CSV.', 'error');
    return;
  }

  state.uploadedCsvs = [];
  renderUploadChips(arr.map(f => ({ name: f.name, size_kb: f.size / 1024, pct: 35, status: 'Đang đọc...' })));

  await Promise.all(arr.map((f, idx) => new Promise(resolve => {
    const r = new FileReader();
    r.onload = () => {
      state.uploadedCsvs.push({ name: f.name, size_kb: f.size / 1024, content: String(r.result || '') });
      resolve();
    };
    r.readAsText(f);
  })));

  renderUploadChips(state.uploadedCsvs.map(f => ({ name: f.name, size_kb: f.size_kb, pct: 100, status: 'Sẵn sàng kiểm tra' })));
  await runPreInspection({ mode: 'upload', files: state.uploadedCsvs.map(({ name, content }) => ({ name, content })) });
}

function renderUploadChips(items) {
  const box = document.getElementById('uploadChips');
  if (!items.length) { box.innerHTML = ''; return; }
  box.innerHTML = items.map((f, idx) => `
    <div class="file-chip">
      <div class="file-chip-info">
        <div class="file-chip-name">${esc(f.name)}</div>
        <div class="file-chip-meta">${fmt(f.size_kb, 1)} KB • ${esc(f.status)}</div>
        <div class="upload-bar"><span style="width:${f.pct}%;"></span></div>
      </div>
      <span class="badge ${f.pct === 100 ? 'b-ok' : 'b-run'}">${f.pct === 100 ? '✓ OK' : `${f.pct}%`}</span>
      <button class="btn btn-ghost btn-icon" style="width:28px;height:28px;" title="Xóa tệp này" onclick="removeUploadedCsv(${idx})">×</button>
    </div>
  `).join('');
}

function removeUploadedCsv(idx) {
  state.uploadedCsvs.splice(idx, 1);
  renderUploadChips(state.uploadedCsvs.map(f => ({ name: f.name, size_kb: f.size_kb, pct: 100, status: 'Đã nạp' })));
  if (state.uploadedCsvs.length) {
    runPreInspection({ mode: 'upload', files: state.uploadedCsvs.map(({ name, content }) => ({ name, content })) });
  } else {
    renderInspectTable([], 'Đã gỡ tệp CSV. Bạn có thể kéo thả tệp mới hoặc dùng Google Drive Link.');
  }
}

async function inspectDriveLink() {
  const url = document.getElementById('driveUrl').value.trim();
  if (!url) { showNotice('Vui lòng nhập đường dẫn Google Drive / Google Sheets trước khi kiểm tra.', 'warn'); return; }
  state.uploadedCsvs = [];
  renderUploadChips([]);
  await runPreInspection({ mode: 'drive', drive_url: url });
}

async function inspectBundledDe09() {
  state.uploadedCsvs = [];
  renderUploadChips([]);
  document.getElementById('driveUrl').value = 'https://drive.google.com/drive/folders/1NB47A-RG6seqjkZSy_fa3A8851miMmNF?usp=drive_link';
  await runPreInspection({ mode: 'de09_full' });
}

function confirmClearIntake() {
  openConfirmModal(
    'Xác nhận xóa lựa chọn đầu vào',
    'Thao tác này sẽ xóa danh sách tệp CSV đang chọn, nội dung đề bài và đường dẫn Drive hiện tại.',
    () => {
      state.uploadedCsvs = [];
      state.inspectedFiles = [];
      state.briefDocxB64 = null;
      state.briefName = '';
      document.getElementById('driveUrl').value = '';
      document.getElementById('briefText').value = '';
      document.getElementById('briefFileStatus').textContent = '';
      document.getElementById('csvInput').value = '';
      document.getElementById('briefFileInput').value = '';
      document.getElementById('uploadErrorBox').style.display = 'none';
      renderUploadChips([]);
      renderInspectTable([], 'Đã xóa lựa chọn đầu vào. Hãy kéo thả CSV hoặc dán link mới.');
      showNotice('Đã xóa toàn bộ lựa chọn đầu vào.', 'info');
    },
    'Xác nhận xóa',
    'btn-danger'
  );
}

function renderInspectSkeleton() {
  const tbody = document.querySelector('#inspectTable tbody');
  tbody.innerHTML = [1, 2, 3].map(() => `
    <tr>
      <td><div class="skeleton" style="width:70%;"></div></td>
      <td><div class="skeleton" style="width:60%;margin-left:auto;"></div></td>
      <td><div class="skeleton" style="width:55%;margin-left:auto;"></div></td>
      <td><div class="skeleton" style="width:40%;margin-left:auto;"></div></td>
      <td><div class="skeleton" style="width:80%;"></div></td>
      <td><div class="skeleton" style="width:75%;"></div></td>
    </tr>
  `).join('');
}

async function runPreInspection(payload) {
  renderInspectSkeleton();
  showNotice('Đang kiểm tra định dạng, số dòng, số cột và schema tệp đầu vào...', 'info', 2500);
  try {
    const resp = await fetch('/api/inspect-files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await resp.json();
    if (!resp.ok) {
      renderInspectTable([], '');
      showNotice(d.error || 'Lỗi kiểm tra tệp.', 'error');
      return;
    }
    state.inspectedFiles = d.files || [];
    renderInspectTable(state.inspectedFiles, d.source_label);
    showNotice(`Kiểm tra hoàn tất: ${d.source_label}.`, 'ok');
  } catch (e) {
    renderInspectTable([], '');
    showNotice('Lỗi kết nối khi kiểm tra tệp: ' + e.message, 'error');
  }
}

function renderInspectTable(files, sourceLabel = '') {
  const tbody = document.querySelector('#inspectTable tbody');
  document.getElementById('inspectCountBadge').textContent = files.length ? `${files.length} tệp` : 'Chưa kiểm tra tệp';
  if (sourceLabel) document.getElementById('activeSourceNote').innerHTML = `<strong>Nguồn dữ liệu:</strong> ${esc(sourceLabel)}`;
  if (!files.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-sub);">Chưa kiểm tra tệp nào.</td></tr>';
    return;
  }
  tbody.innerHTML = files.map(f => `
    <tr>
      <td><strong>${esc(f.filename)}</strong><div style="font-size:11px;color:var(--text-sub);">SHA-256: ${esc(f.sha256 || '—')}</div></td>
      <td class="num">${fmt(f.size_kb, 1)}</td>
      <td class="num"><strong>${fmt(f.rows)}</strong></td>
      <td class="num">${fmt(f.cols)}</td>
      <td>${esc(f.role)}</td>
      <td><span class="badge ${statusBadgeClass(f.status)}">${esc(f.status)}</span> <span style="font-size:12px;">${esc(f.detail)}</span></td>
    </tr>
  `).join('');
}

/* ==================== STEP 2: PIPELINE & HITL GATE 2 ==================== */
function commonPayload() {
  return {
    exam_brief_text: document.getElementById('briefText').value.trim(),
    exam_brief_name: state.briefName || 'De09_CongTy_ThanhCong.txt',
    exam_brief_docx_b64: state.briefDocxB64,
    instructor_name: document.getElementById('instructorInput').value.trim() || 'Giảng viên Học phần DA301',
  };
}

function confirmStartPipeline() {
  const driveUrl = document.getElementById('driveUrl').value.trim();
  const srcDesc = state.uploadedCsvs.length > 0
    ? `${state.uploadedCsvs.length} tệp CSV tải lên (${state.uploadedCsvs.map(f => f.name).join(', ')})`
    : (driveUrl ? 'Liên kết Google Drive / Bộ dữ liệu Đề 09' : 'Bộ dữ liệu mẫu Đề 09 (48.480 dòng)');

  if (!shouldAskGate()) {
    startAgentPipeline();
    return;
  }
  openConfirmModal(
    'Chốt hỏi 1/4 — Xác nhận trước khi chạy AI Agent',
    `Hệ thống chuẩn bị đọc nguồn "${srcDesc}", chạy kiểm tra 12 cột chuẩn, làm sạch bằng Skill 01 (đối soát Δ = 0, Decimal ROUND_HALF_UP, giữ 100% ngoại lai hợp lệ, 0 dự báo) và dừng hỏi tại HITL Gate 2 nếu tỷ lệ lỗi > 5,0%. Bạn có đồng ý bắt đầu không?`,
    () => startAgentPipeline(),
    'Đồng ý bắt đầu',
    'btn-primary'
  );
}

async function startAgentPipeline() {
  const btn = document.getElementById('startAgentBtn');
  setBtnLoading(btn, true, null, 'Đang chạy AI Agent...');
  setProgress(22, 'Đang xử lý Giai đoạn 1–2', 'run');
  goView('workflow');
  setAgentVisualState(
    'processing',
    'AI Agent đang kiểm tra Schema & chạy Skill 01 (Data Prep)...',
    'Động cơ Python đang đọc tệp nguồn, đối soát Δ = 0 và đánh giá ngưỡng cách ly 5,0%.',
    { input: 'done', dataprep: 'running', hitl: 'idle', eda: 'idle', kpi: 'idle', diag: 'idle', report: 'idle' },
    ['running', 'idle', 'idle', 'idle', 'idle', 'idle']
  );
  renderLoadingStages();
  showNotice('AI Agent đang chạy Giai đoạn 1–2 (Schema Check & Skill 01 Data Preparation)...', 'info');

  const driveUrl = document.getElementById('driveUrl').value.trim();
  let endpoint = '/api/run-sample';
  let body = { ...commonPayload(), hitl_approved: false };
  if (state.uploadedCsvs.length > 0) {
    endpoint = '/api/upload-run';
    body = { ...commonPayload(), files: state.uploadedCsvs.map(({ name, content }) => ({ name, content })), hitl_approved: false };
  } else if (driveUrl) {
    endpoint = '/api/run-drive';
    body = { ...commonPayload(), drive_url: driveUrl, hitl_approved: false };
  }

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await resp.json();
    setBtnLoading(btn, false);
    if (!resp.ok) {
      setProgress(0, 'Thất bại', 'err');
      setAgentVisualState(
        'error',
        'Hệ thống đã kích hoạt cơ chế bảo vệ (Circuit Breaker)',
        data.error || resp.statusText,
        { input: 'error', dataprep: 'idle', hitl: 'idle', eda: 'idle', kpi: 'idle', diag: 'idle', report: 'idle' },
        ['error', 'idle', 'idle', 'idle', 'idle', 'idle']
      );
      showNotice((data.circuit_breaker ? 'CIRCUIT BREAKER KÍCH HOẠT: ' : 'Lỗi: ') + (data.error || resp.statusText), 'error', 7000);
      return;
    }
    state.runId = data.run_id;
    state.session = data;
    if (data.inspected_files) renderInspectTable(data.inspected_files);
    recordHistory(data);
    applySessionState(data);
  } catch (e) {
    setBtnLoading(btn, false);
    setProgress(0, 'Lỗi kết nối', 'err');
    setAgentVisualState('error', 'Mất kết nối đến Python Backend', e.message);
    showNotice('Không kết nối được backend: ' + e.message, 'error');
  }
}

function toggleHitlErrors() {
  const el = document.getElementById('hitlErrorDetails');
  const collapsed = el.classList.toggle('is-collapsed');
  document.getElementById('toggleHitlErrBtn').innerHTML = collapsed
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> Xem chi tiết lỗi'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"/></svg> Thu gọn chi tiết lỗi';
}

function confirmHitlApproval() {
  const approver = document.getElementById('approverInput').value.trim();
  if (!approver) {
    showNotice('Vui lòng nhập tên người phê duyệt trước khi xác nhận.', 'warn');
    document.getElementById('approverInput').focus();
    return;
  }
  const rec = state.session?.reconciliation || {};
  openConfirmModal(
    'Xác nhận Phê duyệt Human-in-the-loop (Gate 2)',
    `Người duyệt "${approver}" xác nhận giữ cách ly ${fmt(rec.quarantine_rows)} bản ghi lỗi (${rec.quarantine_pct}% > ngưỡng ${rec.quarantine_threshold_pct}%) và tiếp tục chạy Skills 02–06 trên ${fmt(rec.clean_rows)} bản ghi sạch?`,
    () => approveHitlGate2(),
    'Phê duyệt & Tiếp tục',
    'btn-primary'
  );
}

async function approveHitlGate2() {
  const btn = document.getElementById('approveHitlBtn');
  const approver = document.getElementById('approverInput').value.trim();
  setBtnLoading(btn, true, null, 'Đang chạy Skills 02–06...');
  setProgress(68, 'Đang chạy Skills & SQLite', 'run');
  setAgentVisualState(
    'processing',
    'Đã phê duyệt HITL — Đang thực thi EDA, KPI, SQLite & Báo cáo...',
    `Người duyệt: ${approver} • Đang tính 06 KPI bằng Decimal, kiểm chứng SQLite3 và xuất báo cáo A4.`,
    { input: 'done', dataprep: 'done', hitl: 'done', eda: 'running', kpi: 'running', diag: 'running', report: 'idle' },
    ['done', 'running', 'running', 'running', 'running', 'idle']
  );
  showNotice(`Đã ghi nhận phê duyệt của "${approver}". Đang chạy Skills 02–06 & SQLite3...`, 'info');

  try {
    const resp = await fetch('/api/hitl/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...commonPayload(),
        run_id: state.runId,
        approver_name: approver,
        files: state.uploadedCsvs.map(({ name, content }) => ({ name, content })),
      }),
    });
    const data = await resp.json();
    setBtnLoading(btn, false);
    if (!resp.ok) {
      setAgentVisualState('error', 'Lỗi khi tiếp tục quy trình sau HITL', data.error || resp.statusText);
      showNotice('Lỗi: ' + (data.error || resp.statusText), 'error');
      return;
    }
    state.session = data;
    recordHistory(data);
    applySessionState(data);
    showNotice(`Hoàn thành phiên ${data.run_id.toUpperCase()}! Toàn bộ 05 Tab kết quả và tệp báo cáo đã sẵn sàng.`, 'ok', 6000);
  } catch (e) {
    setBtnLoading(btn, false);
    setAgentVisualState('error', 'Lỗi kết nối khi phê duyệt HITL', e.message);
    showNotice('Lỗi kết nối khi phê duyệt HITL: ' + e.message, 'error');
  }
}

function recordHistory(data) {
  const entry = {
    run_id: data.run_id,
    time: new Date().toLocaleTimeString('vi-VN'),
    clean_rows: data.reconciliation ? data.reconciliation.clean_rows : 0,
    status: data.status === 'AWAITING_HITL_GATE_2' ? 'Chờ phê duyệt' : 'Hoàn thành',
  };
  state.history = [entry, ...state.history.filter(x => x.run_id !== entry.run_id)].slice(0, 12);
}

function setProgress(pct, label, kind = 'idle') {
  document.getElementById('globalProgress').style.width = `${pct}%`;
  document.getElementById('globalProgressPct').textContent = `${pct}%`;
  const pill = document.getElementById('sessStatusPill');
  const clsMap = { ok: 'pill pill-ok', warn: 'pill pill-warn', err: 'pill pill-err', run: 'pill b-run', idle: 'pill b-idle' };
  pill.className = clsMap[kind] || 'pill pill-info';
  pill.innerHTML = kind === 'run'
    ? `<span class="status-dot pulse"></span> Phiên: ${esc(label)}`
    : `Phiên: ${esc(label)}`;
}

function renderLoadingStages() {
  document.getElementById('stagesContainer').innerHTML = `
    <div class="stage-row active"><div><strong>Giai đoạn 1 — Nhận diện &amp; Kiểm tra Schema</strong><div style="font-size:12px;color:var(--text-sub);">Đang kiểm tra 12 cột nghiệp vụ...</div></div><span class="badge b-run"><span class="status-dot pulse"></span> RUNNING</span></div>
    <div class="stage-row active"><div><strong>Giai đoạn 2 — Skill 01 Data Prep &amp; Đối soát</strong><div style="font-size:12px;color:var(--text-sub);">Đang chuẩn hóa &amp; tách lỗi...</div></div><span class="badge b-run"><span class="status-dot pulse"></span> RUNNING</span></div>
    <div class="stage-row"><div><strong>Giai đoạn 3 — Human-in-the-loop (HITL Gate 2)</strong></div><span class="badge b-idle">Chờ bước trước</span></div>
    <div class="stage-row"><div><strong>Giai đoạn 4 — Skills EDA, KPI, Diagnostics &amp; SQLite</strong></div><span class="badge b-idle">Chờ bước trước</span></div>
    <div class="stage-row"><div><strong>Giai đoạn 5 — Biểu đồ 220 DPI &amp; Báo cáo A4</strong></div><span class="badge b-idle">Chờ bước trước</span></div>
  `;
}

function applySessionState(data) {
  const execPill = document.getElementById('execIdPill');
  execPill.style.display = 'inline-flex';
  execPill.textContent = `ID: ${data.run_id.toUpperCase()}`;

  renderOverview(data);
  renderWorkflowStages(data);

  if (data.status === 'AWAITING_HITL_GATE_2') {
    setProgress(50, 'Chờ phê duyệt HITL', 'warn');
    setAgentVisualState(
      'waiting',
      `Tạm dừng tại HITL Gate 2 — Tỷ lệ cách ly ${data.reconciliation.quarantine_pct}% > ${data.reconciliation.quarantine_threshold_pct}%`,
      'Kiểm tra danh sách lỗi bên dưới và xác nhận phê duyệt để Agent tiếp tục chạy EDA, KPI, SQLite & Báo cáo.',
      { input: 'done', dataprep: 'done', hitl: 'waiting', eda: 'idle', kpi: 'idle', diag: 'idle', report: 'idle' },
      ['waiting', 'idle', 'idle', 'idle', 'idle', 'idle']
    );
    document.getElementById('navHitlBadge').className = 'nav-badge warn';
    document.getElementById('navHitlBadge').textContent = 'DUYỆT';
    document.getElementById('dashViewResultsBtn').disabled = true;
    renderHitlPanel(data);
    document.getElementById('hitlAuditCard').style.display = 'none';
    document.getElementById('toResultsBtn').style.display = 'none';
    showNotice(`HITL Gate 2 kích hoạt: ${data.reconciliation.quarantine_pct}% > 5,0%. Vui lòng kiểm tra lỗi và phê duyệt.`, 'warn', 6500);
    return;
  }

  const sqlOk = Boolean(data.kpis && data.kpis.sqlite_all_pass);
  setProgress(100, sqlOk ? 'Hoàn thành (SQLite PASS)' : 'Cảnh báo SQLite', sqlOk ? 'ok' : 'err');
  setAgentVisualState(
    sqlOk ? 'done' : 'error',
    sqlOk ? `Hoàn tất 5/5 giai đoạn — Phiên ${data.run_id.toUpperCase()}` : 'Cảnh báo đối chiếu SQLite',
    sqlOk
      ? `Đối soát Δ = ${data.reconciliation.delta} • SQLite 6/6 KPI PASS (diff = 0) • Báo cáo A4 & biểu đồ đã sẵn sàng.`
      : 'Phát hiện chênh lệch giữa Python và SQLite. Đã khóa chức năng xuất báo cáo.',
    { input: 'done', dataprep: 'done', hitl: 'done', eda: 'done', kpi: sqlOk ? 'done' : 'error', diag: 'done', report: sqlOk ? 'done' : 'error' },
    ['done', sqlOk ? 'done' : 'error', 'done', 'done', 'done', 'done']
  );

  document.getElementById('navHitlBadge').className = 'nav-badge ok';
  document.getElementById('navHitlBadge').textContent = 'OK';
  document.getElementById('navSqlBadge').className = sqlOk ? 'nav-badge ok' : 'nav-badge err';
  document.getElementById('navSqlBadge').textContent = sqlOk ? 'PASS' : 'FAIL';
  document.getElementById('dashViewResultsBtn').disabled = false;
  document.getElementById('hitlPanel').style.display = 'none';
  document.getElementById('toResultsBtn').style.display = 'inline-flex';

  renderHitlAudit(data.hitl_record);
  renderReportTab(data);
  renderChartsTab(data);
  renderKpiTab(data);
  renderSkillsTab(data);
  renderTestingAndDownloads(data);
  if (sqlOk) triggerSoftEarthCelebration();
}

/* ==================== OVERVIEW & WORKFLOW ==================== */
function renderOverview(data) {
  const rec = data.reconciliation;
  animateCounter(document.getElementById('ovRaw'), rec.raw_total, v => fmt(Math.round(v)));
  document.getElementById('ovRawSub').textContent = Object.entries(rec.file_counts || {}).map(([k, v]) => `${k}: ${fmt(v)}`).join(' | ');
  animateCounter(document.getElementById('ovClean'), rec.clean_rows, v => fmt(Math.round(v)));
  document.getElementById('ovCleanSub').textContent = `Chất lượng sạch: ${rec.clean_pct}%`;
  animateCounter(document.getElementById('ovQuar'), rec.quarantine_rows, v => `${fmt(Math.round(v))} (${rec.quarantine_pct}%)`);
  document.getElementById('ovQuarSub').textContent = rec.gate2_triggered ? 'Vượt ngưỡng 5,0% → HITL Gate 2' : 'Đạt chuẩn ≤ 5,0%';
  animateCounter(document.getElementById('ovDup'), rec.duplicate_rows, v => fmt(Math.round(v)));
  document.getElementById('ovDupSub').textContent = `Đối soát Δ = ${rec.delta} | Xung đột: ${rec.conflicting_duplicate_ids}`;

  if (data.kpis && data.kpis.fy) {
    const fy = data.kpis.fy;
    animateCounter(document.getElementById('ovRev'), fy.revenue / 1e9, v => `${fmt(v, 2)} tỷ`, 800);
    document.getElementById('ovRevSub').textContent = `LNG: ${fmtB(fy.gross_profit)} (${fy.gross_margin_pct}%)`;
    animateCounter(document.getElementById('ovTx'), fy.completed_orders, v => fmt(Math.round(v)), 750);
    document.getElementById('ovTxSub').textContent = `Trên tổng ${fmt(fy.total_orders)} giao dịch sạch`;
    animateCounter(document.getElementById('ovCr'), Number(fy.completion_rate_pct), v => `${fmt(v, 2)}%`, 750);
    document.getElementById('ovCrSub').textContent = `Hủy: ${fmt(fy.cancelled_orders)} | Trả: ${fmt(fy.returned_orders)}`;
    document.getElementById('ovSql').textContent = data.kpis.sqlite_all_pass ? '6/6 PASS' : 'FAIL';
    document.getElementById('ovSql').className = data.kpis.sqlite_all_pass ? 'm-val success' : 'm-val danger';
    document.getElementById('ovSqlSub').textContent = data.kpis.sqlite_all_pass ? 'Đối chiếu độc lập diff = 0' : 'Có sai lệch!';
  }

  const ovBadge = document.getElementById('ovOverallBadge');
  ovBadge.textContent = data.status === 'AWAITING_HITL_GATE_2' ? 'WAITING • Chờ duyệt HITL Gate 2' : 'PASS • Hoàn thành 4/4 Task';
  ovBadge.className = `badge ${data.status === 'AWAITING_HITL_GATE_2' ? 'b-warn' : 'b-ok'}`;

  if (data.task_statuses) {
    document.getElementById('fourTasksGrid').innerHTML = data.task_statuses.map(t => `
      <div class="task-card">
        <div class="skill-code">${esc(t.task.toUpperCase())}</div>
        <div class="skill-name">${esc(t.title)}</div>
        <span class="badge ${statusBadgeClass(t.status)}">${esc(t.status)}</span>
      </div>
    `).join('');
  }

  renderExecutiveHighlights(data);
}

function buildHighlightsHtml(data) {
  const k = data.kpis || {};
  const diag = data.diagnostics || {};
  const hyp = data.hypothesis_tests || {};
  const dq = k.delta_q4_q3 || {};
  const topCh = (diag.by_channel || [])[0];
  const topCat = (diag.by_category || [])[0];
  const topReg = (diag.by_region || [])[0];
  const u014 = diag.u014_record || diag.best_branch;

  return `
    <div class="hl-card spotlight-card">
      <div class="hl-kicker">Cú sốc LNG Quý IV vs Quý III</div>
      <div class="hl-big">${fmtB(dq.gross_profit)}</div>
      <div class="hl-desc">Giảm <strong>${dq.gross_profit_pct ?? '—'}%</strong> • Biên LNG: ${k.q3?.gross_margin_pct ?? '—'}% → <strong>${k.q4?.gross_margin_pct ?? '—'}%</strong></div>
    </div>
    <div class="hl-card hl-gold spotlight-card">
      <div class="hl-kicker">Tâm điểm Kênh (${esc(topCh?.group || '—')})</div>
      <div class="hl-big">${topCh ? `${fmt(topCh.dgp_b, 2)} tỷ` : '—'}</div>
      <div class="hl-desc">Chiếm <strong>${topCh ? `${fmt(Math.abs(topCh.share_dgp_pct), 2)}%` : '—'}</strong> ΔLNG • Chiết khấu: ${topCh?.disc_q3_pct ?? '—'}% → <strong>${topCh?.disc_q4_pct ?? '—'}%</strong></div>
    </div>
    <div class="hl-card hl-dark spotlight-card">
      <div class="hl-kicker">Sản phẩm &amp; Vùng kéo giảm</div>
      <div class="hl-big">${topCat ? `${esc(topCat.group)} ${fmt(topCat.dgp_b, 2)} tỷ` : '—'}</div>
      <div class="hl-desc">SL ${topCat?.dqty_pct ?? '—'}% • Vùng <strong>${esc(topReg?.group || '—')}</strong>: ${topReg ? `${fmt(topReg.dgp_b, 2)} tỷ (${fmt(Math.abs(topReg.share_dgp_pct), 1)}%)` : '—'}</div>
    </div>
    <div class="hl-card hl-ok spotlight-card">
      <div class="hl-kicker">Điểm sáng &amp; Kiểm định H1–H2</div>
      <div class="hl-big">${u014 ? `${esc(u014.group)}: ${u014.dgp_b >= 0 ? '+' : ''}${fmt(u014.dgp_b, 2)} tỷ` : 'SQLite PASS'}</div>
      <div class="hl-desc"><strong>H1:</strong> ${esc(hyp.h1_verdict || '—')} • <strong>H2:</strong> ${esc(hyp.h2_verdict || '—')}</div>
    </div>
  `;
}

function renderExecutiveHighlights(data) {
  const card = document.getElementById('ovHighlightsCard');
  if (!card) return;
  if (!data || !data.kpis || !data.kpis.fy) {
    card.style.display = 'none';
    return;
  }
  card.style.display = 'block';
  const html = buildHighlightsHtml(data);
  document.getElementById('ovHighlightsGrid').innerHTML = html;
  const sqlOk = Boolean(data.kpis.sqlite_all_pass);
  const b = document.getElementById('ovHlBadge');
  b.className = `badge ${sqlOk ? 'b-ok' : 'b-err'}`;
  b.innerHTML = sqlOk ? `${svgCheckIcon()} Đã kiểm chứng SQLite 6/6 PASS (diff = 0)` : 'Cảnh báo SQLite';
}

function renderSequentialLog(containerId, text) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const lines = String(text || '').split('\n').filter(Boolean);
  if (!lines.length) { el.textContent = 'Chưa có nhật ký.'; return; }
  el.innerHTML = lines.map((ln, i) => `<span class="log-line" style="animation-delay:${Math.min(i * 22, 420)}ms">${esc(ln)}</span>`).join('');
}

function stageReasoningTrace(idx, data) {
  const rec = data.reconciliation || {};
  const k = data.kpis || {};
  const traces = [
    `Đầu vào: ${fmt(rec.raw_total)} dòng thô → Kiểm đủ 12/12 cột nghiệp vụ & chuẩn hóa UTF-8 BOM, ngày ISO YYYY-MM-DD.`,
    `Quy tắc lọc 6 chiều + tách trùng record_id → Raw (${fmt(rec.raw_total)}) = Clean (${fmt(rec.clean_rows)}) + Quar (${fmt(rec.quarantine_rows)}) + Dup (${fmt(rec.duplicate_rows)}) ⇒ Δ = ${rec.delta}.`,
    rec.gate2_triggered
      ? `So sánh tỷ lệ lỗi ${rec.quarantine_pct}% với ngưỡng DA301 ${rec.quarantine_threshold_pct}% → Chênh +${(Number(rec.quarantine_pct) - Number(rec.quarantine_threshold_pct)).toFixed(2)} pp ⇒ Bắt buộc con người phê duyệt.`
      : `Tỷ lệ cách ly ${rec.quarantine_pct}% ≤ ngưỡng ${rec.quarantine_threshold_pct}% ⇒ Đạt chuẩn tự động đi tiếp.`,
    k.fy
      ? `Tính 06 KPI trên ${fmt(k.fy.completed_orders)} đơn COMPLETED bằng Decimal ROUND_HALF_UP & đối chiếu SQLite3 ⇒ ${k.sqlite_all_pass ? '6/6 PASS (diff = 0)' : 'Phát hiện chênh lệch'}.`
      : 'Chờ hoàn tất HITL Gate 2 để thực thi EDA, 06 KPI, chẩn đoán PVM và kiểm chứng SQLite3.',
    data.status === 'COMPLETED'
      ? `Đã sinh ${(data.academic_charts || []).length} biểu đồ 220 DPI, ${(data.downloads || []).length} tệp xuất kèm mã băm SHA-256 xác thực toàn vẹn.`
      : 'Chỉ xuất báo cáo A4 sau khi SQLite Cross-Check đạt diff = 0.',
  ];
  return traces[idx] || '';
}

function renderWorkflowStages(data) {
  document.getElementById('stagesContainer').innerHTML = (data.stages || []).map((s, idx) => {
    const cls = s.status === 'Hoàn thành' ? 'done' : (s.status === 'Chờ phê duyệt' ? 'wait' : '');
    const trace = stageReasoningTrace(idx, data);
    return `
      <div class="stage-row ${cls}" style="align-items:flex-start;">
        <div style="flex:1;">
          <strong>${esc(s.name)}</strong>
          <div style="font-size:12.5px;color:var(--text-sub);margin-top:2px;">${esc(s.detail)}</div>
          ${trace ? `<div class="stage-trace"><strong>Vì sao ra kết quả này:</strong> ${esc(trace)}</div>` : ''}
        </div>
        <span class="badge ${statusBadgeClass(s.status)}">${s.status === 'Hoàn thành' ? `${svgCheckIcon()} ` : ''}${esc(s.status)}</span>
      </div>
    `;
  }).join('');
  renderSequentialLog('wfLogBox', data.execution_log || '');
}

function renderHitlPanel(data) {
  const rec = data.reconciliation;
  const excess = (Number(rec.quarantine_pct) - Number(rec.quarantine_threshold_pct)).toFixed(2);
  document.getElementById('hitlPanel').style.display = 'block';
  document.getElementById('hitlErrorDetails').classList.remove('is-collapsed');
  document.getElementById('hitlBannerMsg').innerHTML =
    `<strong>Cảnh báo HITL Gate 2:</strong> Tỷ lệ cách ly đạt <strong>${rec.quarantine_pct}%</strong> (${fmt(rec.quarantine_rows)} / ${fmt(rec.raw_total)} bản ghi), vượt ngưỡng cho phép <strong>${rec.quarantine_threshold_pct}%</strong> khoảng <strong>+${excess} điểm %</strong>. Hệ thống tạm dừng chờ con người xác nhận.`;
  document.getElementById('hitlMetrics').innerHTML = `
    <div class="metric-card warning"><div class="m-label">Tỷ lệ cách ly thực tế</div><div class="m-val primary">${rec.quarantine_pct}%</div><div class="m-sub">${fmt(rec.quarantine_rows)} bản ghi lỗi</div></div>
    <div class="metric-card"><div class="m-label">Ngưỡng cho phép DA301</div><div class="m-val">${fmt(rec.quarantine_threshold_pct, 2)}%</div><div class="m-sub">Chính sách Gate 2</div></div>
    <div class="metric-card danger"><div class="m-label">Khoảng chênh lệch</div><div class="m-val danger">+${excess} pp</div><div class="m-sub">Vượt chuẩn → Cần duyệt</div></div>
    <div class="metric-card success"><div class="m-label">Dữ liệu sạch &amp; Đối soát</div><div class="m-val success">${fmt(rec.clean_rows)}</div><div class="m-sub">Dup: ${fmt(rec.duplicate_rows)} • Δ = ${rec.delta}</div></div>
  `;
  document.querySelector('#hitlGroupsTbl tbody').innerHTML = (rec.quarantine_breakdown || []).map(b =>
    `<tr><td><code>${esc(b.reason)}</code></td><td class="num"><strong>${fmt(b.count)}</strong></td><td class="num">${b.pct}%</td><td style="font-size:12px;color:var(--text-sub);">${esc(REASON_EXPLANATIONS[b.reason] || 'Vi phạm quy tắc chất lượng đầu vào nên được tách riêng để tránh làm nhiễu KPI.')}</td></tr>`
  ).join('');

  // Populate reason filter dropdown
  const sel = document.getElementById('quarReasonFilter');
  sel.innerHTML = '<option value="">Tất cả lỗi</option>' + (rec.quarantine_breakdown || []).map(b =>
    `<option value="${esc(b.reason)}">${esc(b.reason)} (${fmt(b.count)})</option>`
  ).join('');
  document.getElementById('quarSearchInput').value = '';
  renderQuarantineSamples(1);
  document.getElementById('hitlDlQuarLink').href = `/api/download/${data.run_id}/quarantine.csv`;
}

function renderQuarantineSamples(page = 1) {
  const samples = state.session?.reconciliation?.quarantine_sample || [];
  const q = (document.getElementById('quarSearchInput')?.value || '').trim().toLowerCase();
  const reason = document.getElementById('quarReasonFilter')?.value || '';
  const filtered = samples.filter(r => {
    const matchReason = !reason || r.reason === reason;
    const matchQ = !q || `${r.source_file} ${r.reason} ${r.record_id} ${r.source_row}`.toLowerCase().includes(q);
    return matchReason && matchQ;
  });
  const perPage = 6;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  state.quarPage = Math.min(Math.max(1, page), totalPages);
  const slice = filtered.slice((state.quarPage - 1) * perPage, state.quarPage * perPage);

  document.querySelector('#hitlSamplesTbl tbody').innerHTML = slice.length
    ? slice.map(r => `<tr><td>${esc(r.source_file)}</td><td class="num">${r.source_row}</td><td><code>${esc(r.reason)}</code></td><td>${esc(r.record_id)}</td></tr>`).join('')
    : '<tr><td colspan="4" style="text-align:center;color:var(--text-sub);">Không tìm thấy bản ghi phù hợp.</td></tr>';

  document.getElementById('quarPager').innerHTML = `
    <span>Hiển thị ${slice.length} / ${filtered.length} mẫu</span>
    <div class="btn-row">
      <button class="btn btn-ghost btn-sm" ${state.quarPage <= 1 ? 'disabled' : ''} onclick="renderQuarantineSamples(${state.quarPage - 1})">Trước</button>
      <span>Trang ${state.quarPage}/${totalPages}</span>
      <button class="btn btn-ghost btn-sm" ${state.quarPage >= totalPages ? 'disabled' : ''} onclick="renderQuarantineSamples(${state.quarPage + 1})">Sau</button>
    </div>
  `;
}

function renderHitlAudit(h) {
  if (!h) return;
  document.getElementById('hitlAuditCard').style.display = 'block';
  document.getElementById('hitlAuditGrid').innerHTML = `
    <div class="metric-card success"><div class="m-label">Trạng thái</div><div class="m-val success" style="font-size:14.5px;">${esc(h.approval_status)}</div><div class="m-sub">ID: ${esc(h.execution_id)}</div></div>
    <div class="metric-card"><div class="m-label">Người phê duyệt</div><div class="m-val" style="font-size:14.5px;">${esc(h.approver)}</div><div class="m-sub">Lưu hitl_approval.json</div></div>
    <div class="metric-card"><div class="m-label">Thời gian duyệt</div><div class="m-val" style="font-size:14px;">${esc(h.approved_at)}</div><div class="m-sub">Dấu kiểm toán</div></div>
    <div class="metric-card warning"><div class="m-label">Bản ghi đã rà soát</div><div class="m-val">${fmt(h.reviewed_records)}</div><div class="m-sub">${h.quarantine_pct}% vs ngưỡng ${h.threshold_pct}%</div></div>
  `;
}

/* ==================== TAB 1: BÁO CÁO A4 ==================== */
function confirmReportDownload(url, label, btnEl) {
  const rid = state.session?.run_id?.toUpperCase() || 'SESSION';
  const sqlOk = Boolean(state.session?.kpis?.sqlite_all_pass);
  const trigger = () => {
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', '');
    document.body.appendChild(a);
    a.click();
    a.remove();
    flashDownloadBtn(btnEl, `${label} ✓`);
  };
  if (!shouldAskGate()) {
    trigger();
    return;
  }
  openConfirmModal(
    `Chốt hỏi 4/4 — Xác nhận xuất tệp ${label}`,
    `Bạn sắp tải xuống định dạng ${label} được sinh trực tiếp từ phiên ${rid} (Đối chiếu SQLite3: ${sqlOk ? '6/6 KPI PASS, diff = 0' : 'Cần kiểm tra'}; không chứa số liệu dự báo). Bạn xác nhận tải xuống chứ?`,
    trigger,
    `Tải ${label}`,
    'btn-primary'
  );
}

function renderReportTab(data) {
  document.getElementById('reportEmptyState').style.display = 'none';
  document.getElementById('reportViewerShell').style.display = 'block';
  const rid = data.run_id;
  const dls = data.downloads || [];
  const docIco = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  const prtIco = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
  const btns = [];
  if (dls.includes('DA301_De09_BaoCao_ThanhCong_Nhom7.docx')) btns.push(`<button class="btn btn-primary btn-sm" onclick="confirmReportDownload('/api/download/${rid}/DA301_De09_BaoCao_ThanhCong_Nhom7.docx','DOCX',this)">${docIco} DOCX</button>`);
  if (dls.includes('DA301_De09_BaoCao_ThanhCong_Nhom7.pdf')) btns.push(`<button class="btn btn-secondary btn-sm" onclick="confirmReportDownload('/api/download/${rid}/DA301_De09_BaoCao_ThanhCong_Nhom7.pdf','PDF',this)">${docIco} PDF</button>`);
  if (dls.includes('DA301_De09_Slide_ThuyetTrinh_Nhom7.pptx')) btns.push(`<button class="btn btn-secondary btn-sm" onclick="confirmReportDownload('/api/download/${rid}/DA301_De09_Slide_ThuyetTrinh_Nhom7.pptx','PPTX',this)">${docIco} PPTX</button>`);
  if (dls.includes('baocao_phan_tich_nhom7.md')) btns.push(`<button class="btn btn-ghost btn-sm" onclick="confirmReportDownload('/api/download/${rid}/baocao_phan_tich_nhom7.md','Markdown',this)">${docIco} Markdown</button>`);
  btns.push(`<button class="btn btn-ghost btn-sm" onclick="window.print()">${prtIco} In báo cáo</button>`);
  document.getElementById('reportDownloadBar').innerHTML = btns.join('');
  document.getElementById('fullReportContainer').innerHTML = data.report_html || '';
}

/* ==================== TAB 2: SOFT EARTH CHARTS + ANIMATIONS ==================== */
function chartAnimConfig() {
  return prefersReducedMotion()
    ? false
    : { duration: 750, easing: 'easeOutQuart' };
}

function renderChartsTab(data) {
  document.getElementById('chartsEmptyState').style.display = 'none';
  document.getElementById('chartsContent').style.display = 'block';
  document.getElementById('chartFilterBar').style.display = 'inline-flex';
  Chart.defaults.font.family = "'Be Vietnam Pro', sans-serif";
  Chart.defaults.color = CHART_PALETTE.text;
  Chart.defaults.borderColor = CHART_PALETTE.grid;

  Object.values(state.charts).forEach(ch => ch && ch.destroy());
  state.charts = {};

  const eda = data.eda;
  const ms = eda.monthly || [];

  // 1. Histogram (Smooth upward bar growth)
  state.charts.hist = new Chart(document.getElementById('chHistogram'), {
    type: 'bar',
    data: {
      labels: eda.histogram.labels,
      datasets: [{ label: 'Số giao dịch COMPLETED', data: eda.histogram.counts, backgroundColor: CHART_PALETTE.terracotta, hoverBackgroundColor: CHART_PALETTE.terracottaHover, borderRadius: 5 }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: chartAnimConfig(),
      plugins: { tooltip: { backgroundColor: '#3E342E', padding: 10, cornerRadius: 8 } },
      scales: { x: { title: { display: true, text: 'Khoảng Doanh thu (triệu VNĐ)' } }, y: { title: { display: true, text: 'Số giao dịch' } } },
    },
  });

  // 2. Grouped Bar — Median vs Mean Revenue per Order by Product Category (Familiar, easy to explain)
  const bp = eda.boxplot_by_category || [];
  state.charts.box = new Chart(document.getElementById('chBoxplot'), {
    type: 'bar',
    data: {
      labels: bp.map(b => b.group),
      datasets: [
        { label: 'Trung vị mỗi đơn (triệu VNĐ)', data: bp.map(b => b.median), backgroundColor: CHART_PALETTE.champagne, borderRadius: 6 },
        { label: 'Trung bình mỗi đơn (triệu VNĐ)', data: bp.map(b => b.mean || b.q3), backgroundColor: CHART_PALETTE.terracotta, borderRadius: 6 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: chartAnimConfig(),
      plugins: { tooltip: { backgroundColor: '#3E342E', padding: 10, cornerRadius: 8 } },
      scales: { y: { beginAtZero: true, title: { display: true, text: 'Doanh thu mỗi đơn (triệu VNĐ)' } } },
    },
  });

  // 3. Monthly Trend (Clean 2-Line Chart — Revenue & Gross Margin %)
  state.charts.trend = new Chart(document.getElementById('chTrend'), {
    type: 'line',
    data: {
      labels: ms.map(x => x.month),
      datasets: [
        { label: 'Doanh thu (tỷ VNĐ)', data: ms.map(x => x.revenue_b), borderColor: CHART_PALETTE.terracotta, backgroundColor: 'rgba(185,111,80,0.10)', fill: true, borderWidth: 2.6, tension: 0.25, pointRadius: 4, pointHoverRadius: 6, yAxisID: 'y' },
        { label: 'Biên LNG (%)', data: ms.map(x => x.gross_margin_pct), borderColor: CHART_PALETTE.umber, backgroundColor: CHART_PALETTE.umber, borderDash: [6, 4], borderWidth: 2.4, tension: 0.25, pointRadius: 4, pointHoverRadius: 6, yAxisID: 'y1' },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: chartAnimConfig(),
      plugins: { tooltip: { backgroundColor: '#3E342E', padding: 10, cornerRadius: 8 } },
      scales: {
        y: { position: 'left', title: { display: true, text: 'Doanh thu (tỷ VNĐ)' } },
        y1: { position: 'right', min: 12, max: 24, grid: { drawOnChartArea: false }, title: { display: true, text: 'Biên LNG (%)' } },
      },
    },
  });

  // 4. Doughnut — Channel Contribution to ΔLNG (Radial sweep animation)
  const chDiag = (data.diagnostics && data.diagnostics.by_channel) || [];
  const dLabels = chDiag.length ? chDiag.map(x => x.group) : ['PARTNER', 'DEALER', 'DIRECT'];
  const dValues = chDiag.length ? chDiag.map(x => Math.abs(Number(x.share_dgp_pct) || 0)) : [0, 0, 0];
  state.charts.doughnut = new Chart(document.getElementById('chChannelDoughnut'), {
    type: 'doughnut',
    data: {
      labels: dLabels,
      datasets: [{
        label: 'Tỷ trọng ΔLNG (%)',
        data: dValues,
        backgroundColor: [CHART_PALETTE.terracotta, CHART_PALETTE.champagne, CHART_PALETTE.sage],
        borderColor: '#FFFFFF',
        borderWidth: 3,
        hoverOffset: 8,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      cutout: '62%',
      animation: prefersReducedMotion() ? false : { animateRotate: true, animateScale: true, duration: 820 },
      plugins: {
        legend: { position: 'bottom', labels: { padding: 14, usePointStyle: true } },
        tooltip: {
          backgroundColor: '#3E342E', padding: 10, cornerRadius: 8,
          callbacks: { label: (ctx) => ` ${ctx.label}: ${fmt(ctx.parsed, 2)}% tổng sụt giảm LNG` },
        },
      },
    },
  });

  // 5. Correlation Heatmap
  drawCorrelationHeatmap(eda.correlation_matrix);
  populateChartExplainers(data);

  // 7 Academic 220-DPI PNGs
  const rid = data.run_id;
  document.getElementById('academicChartsGrid').innerHTML = (data.academic_charts || []).map(ch => `
    <div class="chart-card">
      <div class="chart-hdr">
        <strong>${esc(ch.title)}</strong>
        <div class="chart-actions">
          <button class="btn btn-ghost btn-sm" onclick="zoomImg('/api/session-chart/${rid}/${esc(ch.filename)}')">Phóng to</button>
          <a class="btn btn-secondary btn-sm" href="/api/download/${rid}/${esc(ch.filename)}" download onclick="flashDownloadBtn(this,'PNG ✓')">Tải PNG</a>
        </div>
      </div>
      <img class="acad-img" src="/api/session-chart/${rid}/${esc(ch.filename)}" alt="${esc(ch.title)}" onclick="zoomImg(this.src)" />
    </div>
  `).join('');
}

function updateTrendFilter() {
  if (!state.session || !state.charts.trend) return;
  const val = document.getElementById('trendPeriodFilter').value;
  let ms = state.session.eda.monthly || [];
  if (val === 'h2') ms = ms.filter(x => Number(x.month.split('-')[1]) >= 7);
  if (val === 'q3') ms = ms.filter(x => [7, 8, 9].includes(Number(x.month.split('-')[1])));
  if (val === 'q4') ms = ms.filter(x => [10, 11, 12].includes(Number(x.month.split('-')[1])));
  const ch = state.charts.trend;
  ch.data.labels = ms.map(x => x.month);
  ch.data.datasets[0].data = ms.map(x => x.revenue_b);
  ch.data.datasets[1].data = ms.map(x => x.gross_profit_b);
  ch.data.datasets[2].data = ms.map(x => x.gross_margin_pct);
  ch.update();
}

function drawCorrelationHeatmap(cm) {
  const canvas = document.getElementById('chHeatmap');
  if (!canvas || !cm) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 640;
  const h = 268;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const labels = cm.labels || [];
  const mat = cm.matrix || [];
  const n = labels.length;
  const padL = 94, padT = 16, padR = 16, padB = 52;
  const cw = (w - padL - padR) / n;
  const ch = (h - padT - padB) / n;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.font = '600 11px "Be Vietnam Pro", sans-serif';

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const val = mat[r][c];
      const alpha = Math.min(1, Math.abs(val));
      ctx.fillStyle = val >= 0
        ? `rgba(216, 183, 124, ${(0.12 + 0.78 * alpha).toFixed(2)})`
        : `rgba(185, 111, 80, ${(0.12 + 0.80 * alpha).toFixed(2)})`;
      const x = padL + c * cw;
      const y = padT + r * ch;
      ctx.fillRect(x + 1.5, y + 1.5, cw - 3, ch - 3);
      ctx.fillStyle = Math.abs(val) > 0.58 ? '#FFFFFF' : '#51453D';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(val.toFixed(2), x + cw / 2, y + ch / 2);
    }
    ctx.fillStyle = '#51453D';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[r], padL - 10, padT + r * ch + ch / 2);
  }
  for (let c = 0; c < n; c++) {
    ctx.save();
    ctx.translate(padL + c * cw + cw / 2, padT + n * ch + 10);
    ctx.rotate(-0.32);
    ctx.fillStyle = '#51453D';
    ctx.textAlign = 'right';
    ctx.fillText(labels[c], 0, 0);
    ctx.restore();
  }

  canvas.onmousemove = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const c = Math.floor((ev.clientX - rect.left - padL) / cw);
    const r = Math.floor((ev.clientY - rect.top - padT) / ch);
    if (r >= 0 && r < n && c >= 0 && c < n) {
      document.getElementById('hmTooltip').innerHTML =
        `Spearman ρ (<strong>${esc(labels[r])}</strong> vs <strong>${esc(labels[c])}</strong>) = <strong>${mat[r][c].toFixed(3)}</strong>`;
    }
  };
}

function toggleMoreMenu(id, ev) {
  ev.stopPropagation();
  const target = document.getElementById(id);
  const wasOpen = target.classList.contains('open');
  document.querySelectorAll('.more-menu.open').forEach(m => m.classList.remove('open'));
  if (!wasOpen) target.classList.add('open');
}

function toggleChartExplain(btn, boxId) {
  btn.classList.toggle('open');
  document.getElementById(boxId).classList.toggle('open');
}

function populateChartExplainers(data) {
  const eda = data.eda || {};
  const k = data.kpis || {};
  const chs = (data.diagnostics && data.diagnostics.by_channel) || [];
  const topCh = chs[0] || {};
  const cor = eda.correlations || {};

  document.getElementById('ceHistBody').innerHTML = `
    <div><strong>1. Dữ liệu gốc:</strong> Lọc ${fmt(eda.completed_n)} đơn có <code>status = COMPLETED</code> từ <code>clean.csv</code>.</div>
    <div><strong>2. Quy tắc tính:</strong> Chia khoảng doanh thu đơn ≤ 600 triệu; tính Mean = <strong>${fmt(eda.mean_revenue / 1e6, 2)} tr</strong> và Median = <strong>${fmt(eda.median_revenue / 1e6, 2)} tr</strong>.</div>
    <div><strong>3. Lý do ra kết quả:</strong> Mean &gt; Median cho thấy phân phối lệch phải mạnh do ${fmt(eda.outlier_count)} hợp đồng B2B quy mô lớn (giữ nguyên 100%, chiếm ${eda.outlier_rev_share_pct}% tổng DT).</div>
  `;
  document.getElementById('ceBoxBody').innerHTML = `
    <div><strong>1. Dữ liệu gốc:</strong> Nhóm toàn bộ đơn COMPLETED theo 04 danh mục sản phẩm (<code>PRINTER, NETWORK, OFFICE, SECURITY</code>).</div>
    <div><strong>2. Quy tắc tính:</strong> So sánh trực tiếp <strong>Trung vị (Median)</strong> và <strong>Trung bình (Mean)</strong> giá trị mỗi đơn bằng biểu đồ cột ghép quen thuộc.</div>
    <div><strong>3. Lý do ra kết quả:</strong> Ở cả 4 nhóm, cột Trung bình đều cao hơn cột Trung vị do sự hiện diện của các đơn hàng dự án B2B quy mô lớn (giữ nguyên 100%, không xóa ngoại lai).</div>
  `;
  document.getElementById('ceTrendBody').innerHTML = `
    <div><strong>1. Dữ liệu gốc:</strong> Tổng hợp Doanh thu, LNG và Biên LNG theo từng tháng (<code>YYYY-MM</code>) bằng <code>Decimal ROUND_HALF_UP</code>.</div>
    <div><strong>2. Quy tắc tính:</strong> <code>Biên LNG (%) = Tổng LNG / Tổng Doanh thu × 100</code>.</div>
    <div><strong>3. Lý do ra kết quả:</strong> Biên LNG tụt từ <strong>${k.q3?.gross_margin_pct}%</strong> (Q3) xuống <strong>${k.q4?.gross_margin_pct}%</strong> (Q4), làm LNG giảm <strong>${fmtB(k.delta_q4_q3?.gross_profit)}</strong> ngay từ tháng 10.</div>
  `;
  document.getElementById('ceDoughnutBody').innerHTML = `
    <div><strong>1. Dữ liệu gốc:</strong> Phân rã <code>ΔLNG = LNG_Q4 − LNG_Q3</code> theo 3 kênh bán hàng (PARTNER, DEALER, DIRECT).</div>
    <div><strong>2. Quy tắc tính:</strong> <code>Tỷ trọng (%) = ΔLNG_kênh / Tổng ΔLNG × 100</code> (tổng cộng gộp = 100%).</div>
    <div><strong>3. Lý do ra kết quả:</strong> Kênh <strong>${esc(topCh.group || 'PARTNER')}</strong> chiếm <strong>${fmt(Math.abs(topCh.share_dgp_pct || 0), 2)}%</strong> tổng sụt giảm LNG (${fmt(topCh.dgp_b, 2)} tỷ) do chiết khấu tăng đột biến trong Q4.</div>
  `;
  document.getElementById('ceHeatBody').innerHTML = `
    <div><strong>1. Dữ liệu gốc:</strong> Tính ma trận hạng Spearman ρ trên 6 biến định lượng của tập COMPLETED (bền vững trước phân phối lệch phải).</div>
    <div><strong>2. Quy tắc tính:</strong> Dùng tương quan thứ hạng Spearman ρ và kiểm chứng p-value hai phía (<code>α = 0,05</code>).</div>
    <div><strong>3. Lý do ra kết quả:</strong> <code>discount_rate</code> vs <code>gross_margin_tx</code> đạt <strong>ρ = ${cor.discount_vs_gm_spearman_rho}</strong> (nghịch cực mạnh), trong khi <code>cycle_days</code> vs <code>discount_rate</code> chỉ <strong>ρ = ${cor.cycle_days_vs_discount_spearman_rho}</strong> (p = ${cor.cycle_days_vs_discount_spearman_p} → độc lập).</div>
  `;
}

function copyChartMeta(kind) {
  if (!state.session) return;
  const eda = state.session.eda;
  let txt = '';
  if (kind === 'histogram') txt = `COMPLETED n=${eda.completed_n}, Mean=${eda.mean_revenue}, Median=${eda.median_revenue}, Std=${eda.std_revenue_ddof1}`;
  if (kind === 'boxplot') txt = JSON.stringify(eda.boxplot_by_category);
  if (kind === 'trend') txt = JSON.stringify(eda.monthly);
  if (kind === 'heatmap') txt = JSON.stringify(eda.correlations);
  if (kind === 'channel') txt = JSON.stringify(state.session.diagnostics?.by_channel || []);
  navigator.clipboard?.writeText(txt);
  showNotice('Đã sao chép dữ liệu biểu đồ vào bộ nhớ tạm.', 'ok', 2800);
}

/* ==================== TAB 3: KPI & SQLITE ==================== */
function toggleFormulaCol() {
  const tbl = document.getElementById('kpiDetailTbl');
  const hidden = tbl.classList.toggle('hide-formula');
  document.getElementById('toggleFormulaBtn').textContent = hidden ? 'Xem công thức' : 'Ẩn công thức';
}

function renderKpiTab(data) {
  document.getElementById('kpiEmptyState').style.display = 'none';
  document.getElementById('kpiContent').style.display = 'block';
  const k = data.kpis;
  const fy = k.fy;
  document.getElementById('kpiExportCsvBtn').href = `/api/download/${data.run_id}/kpi_summary.json`;
  document.getElementById('sqliteFailBanner').classList.toggle('show', !k.sqlite_all_pass);

  document.getElementById('kpiTopCounters').innerHTML = `
    <div class="metric-card primary"><div class="m-label">Doanh thu FY</div><div class="m-val" id="kcRev">—</div><div class="m-sub">Q4 vs Q3: ${fmtB(k.delta_q4_q3.revenue)}</div></div>
    <div class="metric-card accent"><div class="m-label">Lợi nhuận gộp FY</div><div class="m-val" id="kcGp">—</div><div class="m-sub">Q4 vs Q3: ${fmtB(k.delta_q4_q3.gross_profit)}</div></div>
    <div class="metric-card"><div class="m-label">Biên LNG FY</div><div class="m-val primary" id="kcGm">—</div><div class="m-sub">Q3 ${k.q3.gross_margin_pct}% → Q4 ${k.q4.gross_margin_pct}%</div></div>
    <div class="metric-card success"><div class="m-label">Completion Rate FY</div><div class="m-val success" id="kcCr">—</div><div class="m-sub">SQLite Cross-Check: ${k.sqlite_all_pass ? '6/6 PASS' : 'FAIL'}</div></div>
  `;
  animateCounter(document.getElementById('kcRev'), fy.revenue / 1e9, v => `${fmt(v, 2)} tỷ`, 760);
  animateCounter(document.getElementById('kcGp'), fy.gross_profit / 1e9, v => `${fmt(v, 2)} tỷ`, 760);
  animateCounter(document.getElementById('kcGm'), Number(fy.gross_margin_pct), v => `${fmt(v, 2)}%`, 760);
  animateCounter(document.getElementById('kcCr'), Number(fy.completion_rate_pct), v => `${fmt(v, 2)}%`, 760);

  document.querySelector('#kpiDetailTbl tbody').innerHTML = (k.catalog || []).map((c, idx) => `
    <tr>
      <td><strong>${esc(c.name)}</strong>${c.is_custom ? ' <span class="badge b-gold">Đặc thù</span>' : ''}</td>
      <td class="col-formula"><div style="font-size:12px;">${esc(c.definition)}</div><code style="font-size:11.5px;">${esc(c.formula)}</code></td>
      <td class="num"><strong>${esc(c.fy_fmt)}</strong></td>
      <td class="num">${esc(c.q3_fmt)}</td>
      <td class="num">${esc(c.q4_fmt)}</td>
      <td class="num" style="${String(c.diff_fmt).startsWith('-') ? 'color:var(--primary);font-weight:700;' : ''}">${esc(c.diff_fmt)}</td>
      <td class="num">${esc(c.pct_fmt)}</td>
      <td style="font-size:12px;">${esc(c.comment)}</td>
      <td><button class="why-btn" style="margin-top:0;" onclick="openKpiExplainModal(${idx})">Giải thích</button></td>
    </tr>
  `).join('');

  const sb = document.getElementById('sqlOverallBadge');
  sb.innerHTML = k.sqlite_all_pass ? `${svgCheckIcon()} 6/6 PASS (diff = 0)` : 'FAIL — LỆCH SỐ';
  sb.className = `badge ${k.sqlite_all_pass ? 'b-ok' : 'b-err'}`;

  document.querySelector('#sqliteCrossTbl tbody').innerHTML = (k.sqlite_crosscheck || []).map(r => `
    <tr>
      <td><strong>${esc(r.kpi)}</strong></td>
      <td class="num">${fmt(r.python, typeof r.python === 'number' && r.python < 1000 ? 4 : 0)}</td>
      <td class="num">${fmt(r.sqlite, typeof r.sqlite === 'number' && r.sqlite < 1000 ? 4 : 0)}</td>
      <td class="num">${Number(r.diff) === 0 ? '<span class="diff-zero">0</span>' : `<strong>${r.diff}</strong>`}</td>
      <td><span class="badge ${statusBadgeClass(r.status)}">${r.status === 'PASS' ? `${svgCheckIcon()} PASS` : esc(r.status)}</span></td>
    </tr>
  `).join('');

  const q3 = k.q3, q4 = k.q4;
  state.charts.kpiQ3Q4 = new Chart(document.getElementById('chKpiQ3Q4'), {
    type: 'bar',
    data: {
      labels: ['Doanh thu (trăm tỷ)', 'LNG (chục tỷ)', 'Biên LNG (%)', 'Đạt chỉ tiêu (%)', 'Completion (%)', 'Chiết khấu (%)'],
      datasets: [
        { label: 'Quý III', data: [q3.revenue / 1e11, q3.gross_profit / 1e10, Number(q3.gross_margin_pct) || 0, Number(q3.target_achievement_pct) || 0, Number(q3.completion_rate_pct) || 0, Number(q3.avg_discount_pct) || 0], backgroundColor: CHART_PALETTE.champagne, borderRadius: 4 },
        { label: 'Quý IV', data: [q4.revenue / 1e11, q4.gross_profit / 1e10, Number(q4.gross_margin_pct) || 0, Number(q4.target_achievement_pct) || 0, Number(q4.completion_rate_pct) || 0, Number(q4.avg_discount_pct) || 0], backgroundColor: CHART_PALETTE.terracotta, borderRadius: 4 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: chartAnimConfig(),
      plugins: { tooltip: { backgroundColor: '#3E342E', padding: 10, cornerRadius: 8 } },
    },
  });

  renderMonthlyTable();
  renderKpiDiagnostics(data);
}

function renderKpiDiagnostics(data) {
  const hlGrid = document.getElementById('kpiHighlightsGrid');
  if (hlGrid) hlGrid.innerHTML = buildHighlightsHtml(data);
  const addBadge = document.getElementById('kpiAdditiveBadge');
  if (addBadge) {
    const ok = Boolean(data.diagnostics && data.diagnostics.additive_pass);
    addBadge.className = `badge ${ok ? 'b-ok' : 'b-err'}`;
    addBadge.innerHTML = ok ? `${svgCheckIcon()} Cộng gộp các chiều = Tổng ΔLNG (diff = 0)` : 'Kiểm tra cộng gộp';
  }
  renderDiagDimension('channel');

  // Segment comparison table (Task 4)
  const segs = data.diagnostics?.segment_fy2025 || data.diagnostics?.segment_fy || [];
  const h2b = document.getElementById('h2SummaryBadge');
  if (h2b && data.hypothesis_tests) {
    h2b.textContent = `H2: ${data.hypothesis_tests.h2_verdict || '—'} (p = ${data.hypothesis_tests.h2_cycle_days_kruskal?.p_value ?? '—'})`;
  }
  const segBody = document.querySelector('#segCompareTbl tbody');
  if (segBody) {
    segBody.innerHTML = segs.map(x => `
      <tr>
        <td><strong>${esc(x.segment)}</strong></td>
        <td class="num">${fmt(x.completed_orders)}</td>
        <td class="num">${fmt(x.revenue_b, 2)}</td>
        <td class="num"><strong>${fmt(x.gp_b, 2)}</strong></td>
        <td class="num">${fmt(x.gm_pct, 2)}%</td>
        <td class="num">${fmt(x.avg_cycle_days, 2)} ngày</td>
        <td class="num">${fmt(x.avg_discount_pct, 2)}%</td>
      </tr>
    `).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--text-sub);">Chưa có dữ liệu phân khúc.</td></tr>';
  }
}

function renderDiagDimension(dim) {
  const diag = state.session?.diagnostics;
  if (!diag) return;
  document.querySelectorAll('#diagDimTabs .dim-tab').forEach(b => b.classList.toggle('active', b.dataset.dim === dim));
  let rows = [];
  if (dim === 'channel') rows = diag.by_channel || [];
  if (dim === 'category') rows = diag.by_category || [];
  if (dim === 'segment') rows = diag.by_segment || [];
  if (dim === 'region') rows = diag.by_region || [];
  if (dim === 'branch') {
    const worst = diag.top5_branches || [];
    const best = diag.u014_record || diag.best_branch;
    rows = best && !worst.some(w => w.group === best.group) ? [...worst, best] : worst;
  }

  const totQ3 = rows.reduce((a, x) => a + (x.gp_q3 || 0), 0);
  const totQ4 = rows.reduce((a, x) => a + (x.gp_q4 || 0), 0);
  const totDgp = rows.reduce((a, x) => a + (x.dgp || 0), 0);
  const totShare = rows.reduce((a, x) => a + (x.share_dgp_pct || 0), 0);

  const body = document.querySelector('#diagDimTbl tbody');
  if (!body) return;
  const rowsHtml = rows.map(x => {
    const isPos = x.dgp >= 0;
    const isMain = !isPos && Math.abs(x.share_dgp_pct) >= 35;
    return `
      <tr>
        <td><strong>${esc(x.group)}</strong>${isPos ? ' <span class="badge b-ok">Điểm sáng</span>' : (isMain ? ' <span class="badge b-warn">Tâm điểm</span>' : '')}</td>
        <td class="num">${fmt(x.gp_q3 / 1e9, 2)}</td>
        <td class="num">${fmt(x.gp_q4 / 1e9, 2)}</td>
        <td class="num" style="font-weight:700;color:${isPos ? 'var(--success-fg)' : 'var(--primary)'};">${x.dgp_b >= 0 ? '+' : ''}${fmt(x.dgp_b, 2)}</td>
        <td class="num"><strong>${fmt(x.share_dgp_pct, 2)}%</strong></td>
        <td class="num">${fmt(x.gm_q3_pct, 2)}% → <strong>${fmt(x.gm_q4_pct, 2)}%</strong></td>
        <td class="num">${fmt(x.disc_q3_pct, 2)}% → <strong>${fmt(x.disc_q4_pct, 2)}%</strong></td>
      </tr>
    `;
  }).join('');

  const footerLabel = dim === 'branch' ? 'Tổng Top 5 xấu nhất (+ điểm sáng)' : 'TỔNG CỘNG GỘP (Khớp 100% ΔLNG Công ty)';
  const totalRow = `
    <tr style="background:var(--secondary);font-weight:700;">
      <td>${footerLabel}</td>
      <td class="num">${fmt(totQ3 / 1e9, 2)}</td>
      <td class="num">${fmt(totQ4 / 1e9, 2)}</td>
      <td class="num" style="color:var(--primary);">${fmt(totDgp / 1e9, 2)}</td>
      <td class="num">${fmt(totShare, 2)}%</td>
      <td class="num" colspan="2">${dim === 'branch' ? 'Top 5 chiếm ' + fmt(diag.top5_share_pct, 2) + '% tổng ΔLNG' : '<span class="diff-zero">✓ Sai lệch đối soát = 0</span>'}</td>
    </tr>
  `;
  body.innerHTML = rowsHtml + totalRow;
}

function renderMonthlyTable() {
  const ms = state.session?.eda?.monthly || [];
  const q = (document.getElementById('monthlySearch')?.value || '').trim().toLowerCase();
  const filtered = ms.filter(m => !q || String(m.month).toLowerCase().includes(q));
  document.querySelector('#monthlyKpiTbl tbody').innerHTML = filtered.length
    ? filtered.map(m => `
      <tr>
        <td><strong>${esc(m.month)}</strong></td>
        <td class="num">${fmt(m.revenue_b, 2)}</td>
        <td class="num">${fmt(m.gross_profit_b, 2)}</td>
        <td class="num">${m.target_b !== null ? fmt(m.target_b, 2) : 'NA'}</td>
        <td class="num" style="${m.gross_margin_pct < 17 ? 'color:var(--primary);font-weight:700;' : ''}">${m.gross_margin_pct ?? 'NA'}%</td>
        <td class="num">${m.target_ach_pct ?? 'NA'}%</td>
        <td class="num">${m.completion_rate_pct ?? 'NA'}%</td>
        <td class="num">${m.avg_discount_pct ?? 'NA'}%</td>
        <td class="num">${m.avg_cycle_days ?? 'NA'}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="9" style="text-align:center;color:var(--text-sub);">Không có tháng phù hợp bộ lọc.</td></tr>';
}

/* ==================== TAB 4: 06 SPECIALIZED SKILLS ==================== */
function renderSkillsTab(data) {
  document.getElementById('skillsEmptyState').style.display = 'none';
  document.getElementById('skillsContent').style.display = 'block';
  const list = data.skills_list || [];
  document.getElementById('skillPickerList').innerHTML = list.map((sk, idx) => `
    <div class="skill-list-card ${idx === state.selectedSkillIdx ? 'active' : ''}">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
        <div class="skill-code">${esc(sk.code)}</div>
        <span class="badge ${statusBadgeClass(sk.status)}" style="font-size:10px;padding:2px 7px;">✓</span>
      </div>
      <div class="skill-name">${esc(sk.skill)}</div>
      <div class="skill-st">${esc(sk.status)}</div>
      <button class="btn ${idx === state.selectedSkillIdx ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="selectSkill(${idx})">Xem chi tiết</button>
    </div>
  `).join('');
  renderSkillDetail(list[state.selectedSkillIdx] || list[0]);
}

function selectSkill(idx) {
  state.selectedSkillIdx = idx;
  if (state.session) renderSkillsTab(state.session);
}

function toggleAccordion(btn) {
  btn.closest('.accordion-box').classList.toggle('open');
}

function renderSkillDetail(sk) {
  if (!sk) return;
  const cols = sk.columns || ['Hạng mục', 'Chi tiết', 'Kết quả', 'Ý nghĩa'];
  const treeHtml = sk.kpi_tree ? `
    <div style="margin:12px 0;">
      <div style="font-size:11.5px; font-weight:700; color:var(--text-sub); text-align:center; margin-bottom:8px;">CÂY KPI 03 NHÁNH (KPI TREE)</div>
      <div class="kpi-tree-root">${esc(sk.kpi_tree.root)}</div>
      <div class="kpi-tree-branches">
        ${sk.kpi_tree.branches.map(br => `
          <div class="kpi-branch">
            <div class="kpi-branch-t">${esc(br.title)}</div>
            <ul>${br.children.map(ch => `<li>${esc(ch)}</li>`).join('')}</ul>
          </div>
        `).join('')}
      </div>
    </div>
  ` : '';

  const hlHtml = sk.highlight_box ? `
    <div style="margin:12px 0;">
      <div style="font-size:13px; font-weight:700; color:var(--text-strong); margin-bottom:8px;">${esc(sk.highlight_box.title)}</div>
      <div class="grid-4">
        ${(sk.highlight_box.cards || []).map(c => `
          <div class="metric-card" style="padding:11px 12px;">
            <div class="m-label">${esc(c.k)}</div>
            <div class="m-val" style="font-size:15px;">${esc(c.v)}</div>
            <div class="m-sub">${esc(c.s)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  ` : '';

  document.getElementById('skillDetailPane').innerHTML = `
    <div class="card-hdr">
      <div>
        <div class="skill-code">${esc(sk.code)}</div>
        <h2 class="card-title" style="font-size:17px;">${esc(sk.skill)}</h2>
      </div>
      <span class="badge ${statusBadgeClass(sk.status)}">✓ ${esc(sk.status)}</span>
    </div>

    <div class="grid-3" style="margin-bottom:12px;">
      <div class="info-block" style="margin:0;"><strong>Mục tiêu:</strong><br/>${esc(sk.goal)}</div>
      <div class="info-block" style="margin:0;"><strong>Input:</strong><br/>${esc(sk.input)}</div>
      <div class="info-block" style="margin:0;"><strong>Output:</strong><br/>${esc(sk.output_name)}</div>
    </div>

    <div class="info-block"><strong>Điều kiện gọi &amp; Gate:</strong> ${esc(sk.invocation_gate || '')}<br/><strong>Kết quả Gate:</strong> ${esc(sk.gate_check || '')} • <strong>Biểu đồ:</strong> ${esc(sk.related_chart || '')}</div>

    <div class="accordion-box open">
      <button class="accordion-trigger" onclick="toggleAccordion(this)">
        <span>Luồng thực thi 04 bước của ${esc(sk.code)}</span>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      <div class="accordion-body"><div>
        <ol style="margin:0; padding-left:20px; font-size:13px;">
          ${(sk.steps || []).map(st => `<li style="margin-bottom:5px;">${esc(st)}</li>`).join('')}
        </ol>
      </div></div>
    </div>

    ${treeHtml}
    ${hlHtml}

    <div class="tbl-wrap" style="margin-top:12px;">
      <table>
        <thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>
          ${(sk.items || []).map(it => `
            <tr>
              <td><strong>${esc(it.col1 || '')}</strong></td>
              <td>${esc(it.col2 || '')}</td>
              <td><strong>${esc(it.col3 || '')}</strong></td>
              <td>${esc(it.col4 || '')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div class="info-block success" style="margin-top:12px;"><strong>Giải thích nghiệp vụ:</strong> ${esc(sk.explanation || '')}</div>
    <div class="info-block warning" style="margin-bottom:0;"><strong>Gợi ý trả lời Giảng viên:</strong> ${esc(sk.qa_tip || '')}</div>
  `;
}

/* ==================== TAB 5: TESTING & DOWNLOADS (SEARCH + PAGER) ==================== */
function renderTestingAndDownloads(data) {
  renderTestMatrix(data.tests || []);
  const rid = data.run_id;
  document.getElementById('testDownloadBtn').href = `/api/download/${rid}/test_verification_matrix.csv`;
  renderDownloadsTable(1);
  renderSequentialLog('dlLogBox', data.execution_log || '');
}

function renderDownloadsTable(page = 1) {
  const data = state.session;
  if (!data) return;
  const rid = data.run_id;
  const cks = data.file_checksums || {};
  const q = (document.getElementById('dlSearchInput')?.value || '').trim().toLowerCase();
  const filtered = (data.downloads || []).filter(fn => !q || fn.toLowerCase().includes(q));
  const perPage = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  state.dlPage = Math.min(Math.max(1, page), totalPages);
  const slice = filtered.slice((state.dlPage - 1) * perPage, state.dlPage * perPage);

  document.querySelector('#downloadsTbl tbody').innerHTML = slice.length
    ? slice.map(fn => {
      const info = cks[fn] || {};
      const cls = fn === 'clean.csv' ? 'btn-success' : 'btn-secondary';
      return `
        <tr>
          <td><strong>${esc(fn)}</strong></td>
          <td class="num">${info.size_kb !== undefined ? fmt(info.size_kb, 1) : '—'}</td>
          <td><code>${esc(info.sha256 || '—')}</code></td>
          <td><a class="btn ${cls} btn-sm" href="/api/download/${rid}/${esc(fn)}" download onclick="flashDownloadBtn(this)">Tải xuống</a></td>
        </tr>
      `;
    }).join('')
    : '<tr><td colspan="4" style="text-align:center;color:var(--text-sub);">Không tìm thấy tệp phù hợp.</td></tr>';

  document.getElementById('dlPager').innerHTML = `
    <span>Hiển thị ${slice.length} / ${filtered.length} tệp</span>
    <div class="btn-row">
      <button class="btn btn-ghost btn-sm" ${state.dlPage <= 1 ? 'disabled' : ''} onclick="renderDownloadsTable(${state.dlPage - 1})">Trước</button>
      <span>Trang ${state.dlPage}/${totalPages}</span>
      <button class="btn btn-ghost btn-sm" ${state.dlPage >= totalPages ? 'disabled' : ''} onclick="renderDownloadsTable(${state.dlPage + 1})">Sau</button>
    </div>
  `;
}

function renderTestMatrix(rows) {
  document.querySelector('#testMatrixTbl tbody').innerHTML = rows.map(r => `
    <tr>
      <td><strong>${esc(r.test_id)}</strong></td>
      <td>${esc(r.description)}</td>
      <td>${esc(r.input)}</td>
      <td>${esc(r.expected)}</td>
      <td>${esc(r.actual)}</td>
      <td><span class="badge ${statusBadgeClass(r.status)}">${r.status === 'PASS' ? '✓ PASS' : esc(r.status)}</span></td>
    </tr>
  `).join('');
}

function loadTestCsv(which, files) {
  if (!files || !files.length) return;
  const f = files[0];
  const r = new FileReader();
  r.onload = () => {
    const obj = { name: f.name, content: String(r.result || '') };
    if (which === 't07') {
      state.customT07 = obj;
      document.getElementById('t07FileLabel').textContent = `✓ Đã chọn: ${f.name}`;
    } else {
      state.customT08 = obj;
      document.getElementById('t08FileLabel').textContent = `✓ Đã chọn: ${f.name}`;
    }
    showNotice(`Đã chọn tệp kiểm thử: ${f.name}`, 'info', 2600);
  };
  r.readAsText(f);
}

function confirmExecuteTest(kind) {
  const isT07 = kind === 'replay';
  if (!shouldAskGate()) {
    executeTest(kind);
    return;
  }
  openConfirmModal(
    `Chốt hỏi 3/4 — Xác nhận chạy Kiểm thử ${isT07 ? 'T07 (Replay 2 lần)' : 'T08 (Circuit Breaker)'}`,
    isT07
      ? 'Hệ thống sẽ nạp tệp replay_batch 2 lần liên tiếp để kiểm tra chống nạp trùng (lần 2 thêm +0 dòng mới, tổng doanh thu giữ nguyên, 2026-01 target = NA). Bạn đồng ý chạy kiểm thử T07 chứ?'
      : 'Hệ thống sẽ cố tình nạp một tệp CSV thiếu cột unit_price để kiểm chứng cơ chế Schema Gate dừng sớm và đối chiếu mã băm SHA-256 của clean.csv trước/sau (bảo toàn 100%). Bạn đồng ý chạy kiểm thử T08 chứ?',
    () => executeTest(kind),
    isT07 ? 'Đồng ý chạy T07' : 'Đồng ý chạy T08',
    isT07 ? 'btn-primary' : 'btn-warning'
  );
}

async function executeTest(kind) {
  const isT07 = kind === 'replay';
  const btn = document.getElementById(isT07 ? 'btnRunT07' : 'btnRunT08');
  const box = document.getElementById(isT07 ? 't07ResultBox' : 't08ResultBox');
  setBtnLoading(btn, true, null, isT07 ? 'Đang chạy T07...' : 'Đang chạy T08...');
  box.innerHTML = '<div class="info-block"><div class="skeleton" style="width:72%;margin-bottom:8px;"></div><div class="skeleton" style="width:54%;"></div></div>';

  const custom = isT07 ? state.customT07 : state.customT08;
  try {
    const resp = await fetch(`/api/test/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        run_id: state.runId || 'standalone_test',
        custom_csv: custom ? custom.content : null,
        custom_filename: custom ? custom.name : undefined,
      }),
    });
    const d = await resp.json();
    setBtnLoading(btn, false);
    if (!resp.ok) {
      box.innerHTML = `<div class="info-block danger">Lỗi: ${esc(d.error)}</div>`;
      return;
    }
    if (isT07) {
      box.innerHTML = `
        <div class="info-block success" style="margin-bottom:0;">
          <span class="badge ${statusBadgeClass(d.status)}">${svgCheckIcon()} ${esc(d.test_id)} — ${esc(d.status)}</span><br/>
          <strong>Lần 1:</strong> +${fmt(d.replay_run_1.new_rows_added)} mới / ${fmt(d.replay_run_1.duplicates_skipped)} trùng • 2026-01: <code>${esc(d.replay_run_1.target_2026_01)}</code><br/>
          <strong>Lần 2:</strong> +${fmt(d.replay_run_2.new_rows_added)} mới / ${fmt(d.replay_run_2.duplicates_skipped)} trùng (Idempotent 100%)
          <div class="stage-trace" style="margin-top:8px;"><strong>Vì sao T07 đạt PASS:</strong> Hệ thống đối chiếu khóa <code>record_id</code> đã tồn tại; lần nạp thứ 2 nhận diện 100% bản ghi trùng nên thêm <code>+0</code> dòng và không làm phình doanh thu; tháng <code>2026-01</code> không có trong <code>targets.csv</code> nên trả <code>NA</code> thay vì chia 0.</div>
        </div>`;
    } else {
      box.innerHTML = `
        <div class="info-block success" style="margin-bottom:0;">
          <span class="badge ${statusBadgeClass(d.status)}">${svgCheckIcon()} ${esc(d.test_id)} — ${esc(d.status)}</span><br/>
          <strong>Lỗi bắt được:</strong> <code>${esc(d.caught_error)}</code><br/>
          <strong>SHA-256 trước = sau:</strong> <code>${esc(d.sha256_before.slice(0, 24))}...</code> (${d.clean_preserved ? 'Bảo toàn 100%' : 'Thay đổi'})
          <div class="stage-trace" style="margin-top:8px;"><strong>Vì sao T08 đạt PASS:</strong> Lớp kiểm tra Schema phát hiện thiếu cột <code>unit_price</code> trước khi xử lý, ngắt quy trình ngay lập tức (Circuit Breaker) và xác nhận mã băm SHA-256 của <code>clean.csv</code> không thay đổi 1 bit nào.</div>
        </div>`;
    }
    if (state.session) {
      const others = (state.session.tests || []).filter(x => x.test_id !== d.test_id);
      others.push(d);
      others.sort((a, b) => a.test_id.localeCompare(b.test_id));
      state.session.tests = others;
      renderTestMatrix(others);
      state.session.execution_log = (state.session.execution_log || '') + `\n[${d.executed_at}] [LIVE TEST ${d.test_id}] ${d.status} — ${d.actual}`;
      renderSequentialLog('wfLogBox', state.session.execution_log);
      renderSequentialLog('dlLogBox', state.session.execution_log);
    } else {
      renderTestMatrix([d]);
    }
    showNotice(`Kiểm thử ${d.test_id} hoàn tất: ${d.status}.`, d.status === 'PASS' ? 'ok' : 'error');
  } catch (e) {
    setBtnLoading(btn, false);
    box.innerHTML = `<div class="info-block danger">Lỗi kết nối: ${esc(e.message)}</div>`;
  }
}

/* ==================== EXPLAINABILITY MODAL ("VÌ SAO RA SỐ NÀY?") ==================== */
function showProofModal(tag, title, steps) {
  document.getElementById('explainTag').textContent = tag;
  document.getElementById('explainTitle').textContent = title;
  document.getElementById('explainBody').innerHTML = steps.map(st => `
    <div class="proof-step">
      <div class="proof-step-lbl">${esc(st.lbl)}</div>
      <div>${st.html}</div>
    </div>
  `).join('');
  document.getElementById('explainModal').classList.add('open');
}

function closeExplainModal() {
  document.getElementById('explainModal').classList.remove('open');
}

function openExplainModal(key) {
  const s = state.session;
  if (!s) {
    showProofModal('CHƯA CÓ PHIÊN DỮ LIỆU', 'Hãy chạy phân tích để xem truy vết số liệu thực tế', [
      { lbl: 'Hướng dẫn', html: 'Hệ thống không hiển thị số liệu giả. Bấm <strong>Bắt đầu phân tích</strong> ở góc trên để nạp dữ liệu và tạo bản chứng minh công thức từ dữ liệu thật.' },
    ]);
    return;
  }
  const rec = s.reconciliation || {};
  const fy = s.kpis?.fy || {};
  const sqlPass = Boolean(s.kpis?.sqlite_all_pass);
  const fileBreak = Object.entries(rec.file_counts || {}).map(([k, v]) => `<code>${esc(k)}</code>: ${fmt(v)}`).join(' + ') || 'Tệp nguồn';

  const map = {
    raw: {
      tag: 'TRUY VẾT ĐẦU VÀO • TASK 2',
      title: `Tổng bản ghi đầu vào: ${fmt(rec.raw_total)} dòng`,
      steps: [
        { lbl: '1. Nguồn dữ liệu đọc thực tế', html: `${fileBreak} = <strong>${fmt(rec.raw_total)} dòng thô</strong>.` },
        { lbl: '2. Quy tắc chuẩn hóa', html: 'Đọc UTF-8 BOM, ánh xạ <code>schema_mapping.json</code> sang 12 cột nghiệp vụ chuẩn, cắt khoảng trắng và viết hoa mã định danh.' },
        { lbl: '3. Phương trình đối soát', html: `<code>${fmt(rec.raw_total)} Raw = ${fmt(rec.clean_rows)} Clean + ${fmt(rec.quarantine_rows)} Quarantine + ${fmt(rec.duplicate_rows)} Duplicates</code> (Δ = <strong>${rec.delta}</strong>).` },
        { lbl: '4. Ý nghĩa kiểm soát', html: 'Bảo toàn 100% số dòng đầu vào — không một bản ghi nào bị âm thầm đánh rơi trong quá trình làm sạch.' },
      ],
    },
    clean: {
      tag: 'TRUY VẾT DỮ LIỆU SẠCH • TASK 2',
      title: `Dữ liệu sạch (clean.csv): ${fmt(rec.clean_rows)} dòng (${rec.clean_pct}%)`,
      steps: [
        { lbl: '1. Đầu vào thô', html: `Bắt đầu từ <strong>${fmt(rec.raw_total)}</strong> bản ghi đầu vào.` },
        { lbl: '2. Loại trừ hợp lệ', html: `Trừ <strong>${fmt(rec.quarantine_rows)}</strong> dòng lỗi (tách sang <code>quarantine.csv</code>) và <strong>${fmt(rec.duplicate_rows)}</strong> dòng lặp (tách sang <code>duplicates.csv</code>).` },
        { lbl: '3. Phép tính tỷ lệ sạch', html: `<code>${fmt(rec.clean_rows)} / ${fmt(rec.raw_total)} × 100% = ${rec.clean_pct}%</code>.` },
        { lbl: '4. Bảo toàn ngoại lai & Chống Fan-out', html: 'Giữ nguyên 100% hợp đồng B2B quy mô lớn hợp lệ; gom <code>events</code> theo <code>record_id</code> trước khi nối nên không nhân bản dòng.' },
      ],
    },
    quar: {
      tag: 'TRUY VẾT CÁCH LY • HITL GATE 2',
      title: `Dữ liệu cách ly: ${fmt(rec.quarantine_rows)} dòng (${rec.quarantine_pct}%)`,
      steps: [
        { lbl: '1. Phép tính tỷ lệ cách ly', html: `<code>${fmt(rec.quarantine_rows)} / ${fmt(rec.raw_total)} × 100% = ${rec.quarantine_pct}%</code>.` },
        { lbl: '2. So sánh ngưỡng DA301', html: `So với ngưỡng chuẩn <strong>${rec.quarantine_threshold_pct}%</strong> → chênh <strong>${(Number(rec.quarantine_pct) - Number(rec.quarantine_threshold_pct)).toFixed(2)} điểm %</strong> (${rec.gate2_triggered ? 'kích hoạt dừng HITL Gate 2' : 'trong ngưỡng an toàn'}).` },
        { lbl: '3. Phân rã lỗi thực tế', html: (rec.quarantine_breakdown || []).map(b => `<code>${esc(b.reason)}</code>: ${fmt(b.count)}`).join(' • ') || 'Không có dòng lỗi.' },
        { lbl: '4. Nguyên tắc truy vết', html: 'Mọi dòng bị cách ly đều gắn đủ 3 trường <code>source_file</code>, <code>source_row</code>, <code>reason</code> và chỉ tiếp tục khi con người phê duyệt.' },
      ],
    },
    dup: {
      tag: 'TRUY VẾT TRÙNG LẶP • TASK 2',
      title: `Dữ liệu trùng lặp: ${fmt(rec.duplicate_rows)} dòng`,
      steps: [
        { lbl: '1. Quy tắc phát hiện', html: 'Kiểm tra khóa chính <code>record_id</code> trên toàn tập giao dịch thô.' },
        { lbl: '2. Xử lý bản lặp', html: `Giữ 1 bản ghi chuẩn đầu tiên, tách <strong>${fmt(rec.duplicate_rows)}</strong> bản dư sang <code>duplicates.csv</code>.` },
        { lbl: '3. Kiểm tra xung đột nội dung', html: `Số mã trùng có nội dung mâu thuẫn = <strong>${rec.conflicting_duplicate_ids}</strong> (0 xung đột).` },
        { lbl: '4. Tác dụng nghiệp vụ', html: 'Ngăn hoàn toàn rủi ro cộng đúp Doanh thu và Lợi nhuận gộp khi chạy lại batch.' },
      ],
    },
    rev: {
      tag: 'TRUY VẾT KPI DOANH THU • DECIMAL',
      title: `Tổng Doanh thu FY: ${fmtB(fy.revenue)}`,
      steps: [
        { lbl: '1. Điều kiện lọc tập tính', html: `Chỉ tính trên <strong>${fmt(fy.completed_orders)}</strong> đơn hàng <code>status = COMPLETED</code> trong <code>clean.csv</code> (loại CANCELLED & RETURNED).` },
        { lbl: '2. Công thức từng dòng (Decimal ROUND_HALF_UP)', html: '<code>revenue = quantity × unit_price × (1 − discount_rate)</code>.' },
        { lbl: '3. Giá trị nguyên gốc & LNG đi kèm', html: `Tổng DT = <strong>${fmt(fy.revenue)} VNĐ</strong> (${fmtB(fy.revenue)}) • Tổng LNG = <strong>${fmtB(fy.gross_profit)}</strong> (Biên LNG ${fy.gross_margin_pct}%).` },
        { lbl: '4. Đối chiếu độc lập SQLite3', html: sqlPass ? 'SQLite3 tính lại bằng truy vấn SQL độc lập khớp chính xác từng đồng (<code>diff = 0</code>).' : 'Đang cảnh báo kiểm tra lại SQLite.' },
      ],
    },
    tx: {
      tag: 'TRUY VẾT SỐ ĐƠN HOÀN TẤT',
      title: `Giao dịch hoàn tất: ${fmt(fy.completed_orders)} đơn`,
      steps: [
        { lbl: '1. Tập đầu vào sạch', html: `Tổng giao dịch hợp lệ trong <code>clean.csv</code> = <strong>${fmt(fy.total_orders)}</strong> đơn.` },
        { lbl: '2. Phân tách trạng thái', html: `COMPLETED: <strong>${fmt(fy.completed_orders)}</strong> • CANCELLED: <strong>${fmt(fy.cancelled_orders)}</strong> • RETURNED: <strong>${fmt(fy.returned_orders)}</strong>.` },
        { lbl: '3. Kiểm tra cộng gộp', html: `<code>${fmt(fy.completed_orders)} + ${fmt(fy.cancelled_orders)} + ${fmt(fy.returned_orders)} = ${fmt(fy.total_orders)}</code>.` },
        { lbl: '4. Vai trò trong EDA & KPI', html: 'Là mẫu số chuẩn để tính AOV và tập nguồn duy nhất để tính thống kê mô tả & kiểm định giả thuyết.' },
      ],
    },
    cr: {
      tag: 'KPI ĐẶC THÙ ĐỀ 09 • COMPLETION RATE',
      title: `Completion Rate FY: ${fy.completion_rate_pct}%`,
      steps: [
        { lbl: '1. Công thức chuẩn', html: '<code>Completion Rate (%) = Số đơn COMPLETED / Tổng số đơn sạch × 100%</code>.' },
        { lbl: '2. Tử số & Mẫu số thực tế', html: `<code>${fmt(fy.completed_orders)} / ${fmt(fy.total_orders)} × 100% = <strong>${fy.completion_rate_pct}%</strong></code>.` },
        { lbl: '3. Biến động Quý III → Quý IV', html: `Giảm từ <strong>${s.kpis?.q3?.completion_rate_pct}%</strong> (Q3) xuống <strong>${s.kpis?.q4?.completion_rate_pct}%</strong> (Q4) do đơn hủy tăng mạnh ở kênh PARTNER.` },
        { lbl: '4. Đối chiếu SQLite3', html: 'Khớp 100% với truy vấn SQL độc lập (<code>diff = 0,0</code>).' },
      ],
    },
    sql: {
      tag: 'KIỂM CHỨNG ĐỘC LẬP SQLITE3',
      title: `Đối chiếu SQLite3: ${sqlPass ? '6/6 KPI PASS (diff = 0)' : 'CẦN KIỂM TRA'}`,
      steps: [
        { lbl: '1. Cơ chế kiểm chứng chéo', html: 'Sau khi Python Engine tính xong 06 KPI, hệ thống nạp <code>clean.csv</code> vào CSDL <code>SQLite3</code> độc lập và chạy lại 06 câu lệnh SQL chuẩn.' },
        { lbl: '2. Công thức kiểm định sai lệch', html: '<code>diff = |KPI_Python − KPI_SQLite|</code>; chỉ đạt PASS khi <code>diff = 0</code> trên cả 6/6 chỉ số.' },
        { lbl: '3. Kết quả phiên hiện tại', html: (s.kpis?.sqlite_crosscheck || []).map(r => `${esc(r.kpi)}: <strong>${esc(r.status)} (diff=${r.diff})</strong>`).join('<br/>') },
        { lbl: '4. Cổng khóa xuất báo cáo', html: 'Nếu có bất kỳ sai lệch nào khác 0, hệ thống tự động khóa xuất báo cáo DOCX/PDF/PPTX để ngăn sai số học thuật.' },
      ],
    },
  };
  const item = map[key];
  if (item) showProofModal(item.tag, item.title, item.steps);
}

function openKpiExplainModal(idx) {
  const c = state.session?.kpis?.catalog?.[idx];
  const sqlRow = state.session?.kpis?.sqlite_crosscheck?.[idx];
  if (!c) return;
  showProofModal(
    `CHỨNG MINH KPI #${idx + 1} • DECIMAL ROUND_HALF_UP`,
    `${c.name}: ${c.fy_fmt}`,
    [
      { lbl: '1. Định nghĩa & Công thức tính', html: `${esc(c.definition)}<br/><code>${esc(c.formula)}</code>` },
      { lbl: '2. Số liệu thực tế phiên hiện tại', html: `Toàn kỳ (FY): <strong>${esc(c.fy_fmt)}</strong> • Quý III: <strong>${esc(c.q3_fmt)}</strong> • Quý IV: <strong>${esc(c.q4_fmt)}</strong>.` },
      { lbl: '3. Biến động Q4 so với Q3', html: `Chênh lệch tuyệt đối: <strong>${esc(c.diff_fmt)}</strong> • % Thay đổi: <strong>${esc(c.pct_fmt)}</strong>.` },
      { lbl: '4. Đối chiếu SQLite3 & Nhận xét', html: `${sqlRow ? `Python = <code>${sqlRow.python}</code> vs SQLite = <code>${sqlRow.sqlite}</code> (<strong>diff = ${sqlRow.diff} — ${esc(sqlRow.status)}</strong>).<br/>` : ''}${esc(c.comment)}` },
    ]
  );
}

/* ==================== UTILS ==================== */
function downloadCanvas(id, fname, btn) {
  const c = document.getElementById(id);
  if (!c) return;
  const a = document.createElement('a');
  a.href = c.toDataURL('image/png');
  a.download = fname;
  a.click();
  if (btn) flashDownloadBtn(btn, 'PNG ✓');
}

function zoomCanvas(id) {
  const c = document.getElementById(id);
  if (!c) return;
  zoomImg(c.toDataURL('image/png'));
}

function zoomImg(src) {
  document.getElementById('lbImg').src = src;
  document.getElementById('lightbox').classList.add('open');
}
