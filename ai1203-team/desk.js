'use strict';
const $ = id => document.getElementById(id);
const company_key = '公司／品牌名稱（參展商請填報名攤位時的公司名稱）';
let rows = [], loading = false;
function element(tag, text) { const e = document.createElement(tag); e.textContent = text; return e; }
function readFields(raw) {
  const fields = Object.create(null);
  for (const m of raw.matchAll(/s:\d+:["“”″](\d+_[^";“”″]{1,300})["“”″];s:\d+:["“”″]([\s\S]*?)["“”″];(?=s:\d+:|\s*})/g)) {
    fields[m[1].replace(/^\d+_/, '')] = m[2];
  }
  if (!fields[company_key] || !fields['報名身分']) throw Error('format');
  return fields;
}
function readRows(markup) {
  const template = document.createElement('template'); template.innerHTML = markup;
  const table = template.content.querySelector('table'); if (!table) throw Error('format');
  const headings = [...table.querySelectorAll('thead th')].map(e => e.textContent.trim());
  for (const key of ['報名時間', '報名資料', '編號', '聯絡人']) if (!headings.includes(key)) throw Error('format');
  const result = []; let tests = 0;
  for (const tr of table.querySelectorAll('tbody tr')) {
    const cells = [...tr.querySelectorAll('td')].map(e => e.textContent.trim());
    if (cells.length === 1 && /no (data|results|records)|無資料/i.test(cells[0])) continue;
    const get = key => cells[headings.indexOf(key)] || '';
    const id = Number(get('編號'));
    const f = readFields(get('報名資料'));
    const name = get('聯絡人').replace(/\s+(?:@|於|at|[-–—])\s*\d{4}-\d{2}-\d{2}.*$/i, '');
    const company = f[company_key], role = f['報名身分'];
    if (!Number.isSafeInteger(id) || id <= 0 || !name) throw Error('format');
    if ([7867, 7868].includes(id) || /系統測試|測試請勿安排|ABCE[-_\s]*(?:QA|TEST)\b/i.test(name + ' ' + company)) { tests++; continue; }
    if (!/^(一般來賓|本屆商媒會參展商)/.test(role)) throw Error('format');
    result.push({ id, name, company, role, phone: f['聯絡手機'] || '', date: get('報名時間'), type: role.startsWith('本屆商媒會參展商') ? 'exhibitor' : 'guest' });
  }
  return { rows: result.sort((a, b) => b.date.localeCompare(a.date)), tests };
}
function render() {
  $('total').textContent = rows.length;
  $('guest').textContent = rows.filter(r => r.type === 'guest').length;
  $('exhibitor').textContent = rows.filter(r => r.type === 'exhibitor').length;
  const query = $('search').value.trim().toLocaleLowerCase();
  const filtered = rows.filter(r => ($('filter').value === 'all' || r.type === $('filter').value) && (r.name + ' ' + r.company + ' ' + r.phone).toLocaleLowerCase().includes(query));
  const list = $('list'); list.replaceChildren();
  for (const row of filtered) {
    const card = element('article', ''); const tag = element('span', row.type === 'guest' ? '已收件｜現場付款' : '已收件｜免費資格待核對'); tag.className = 'tag';
    card.append(tag, element('h3', row.name)); const dl = element('dl', '');
    for (const [label, value] of [['公司／品牌', row.company], ['報名身分', row.role], ['手機', row.phone], ['報名時間', row.date]]) dl.append(element('dt', label), element('dd', value));
    card.append(dl); list.append(card);
  }
  if (!filtered.length) list.append(element('article', rows.length ? '沒有符合搜尋條件的報名。' : '目前沒有正式報名。新報名送出後，按「更新名單」即可查看。'));
}
async function load() {
  if (loading) return;
  const match = /^#access=([A-Za-z0-9_-]{20,128})$/.exec(location.hash);
  if (!match) { $('msg').textContent = '連結缺少專屬存取碼，請向主辦索取完整連結。'; return; }
  loading = true; $('reload').disabled = true; $('data').hidden = true; rows = []; $('list').replaceChildren();
  $('msg').textContent = '正在讀取本場報名…';
  try {
    const response = await fetch('https://abce.world/wp-json/wp/v2/pages/7869?_method=GET&_fields=content', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: match[1] }),
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(16000)
    });
    if (!response.ok) throw Error('network');
    const content = (await response.json()).content;
    if (!content?.protected || !content.rendered) throw Error('denied');
    const parsed = readRows(content.rendered); rows = parsed.rows; render();
    $('data').hidden = false; $('msg').textContent = '已同步本場報名';
    $('stamp').textContent = '更新時間：' + new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) + '（台北）' + (parsed.tests ? '｜已排除 ' + parsed.tests + ' 筆系統測試' : '');
  } catch (error) {
    $('msg').textContent = error.message === 'format' ? '資料格式需要檢查，請通知網站管理員；原始報名仍保留。' : '暫時無法讀取。請重試，或向主辦確認是否為最新完整連結。';
  } finally { loading = false; $('reload').disabled = false; }
}
$('search').addEventListener('input', render); $('filter').addEventListener('change', render);
$('reload').addEventListener('click', load); window.addEventListener('hashchange', () => location.reload()); load();
