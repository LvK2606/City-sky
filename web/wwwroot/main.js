import { CityWorld } from './world.js';

const $ = (id) => document.getElementById(id);
const invoke = (method, ...args) => DotNet.invokeMethod('CitySky.Web', method, ...args);
const read = (method, ...args) => JSON.parse(invoke(method, ...args));
const number = new Intl.NumberFormat('vi-VN');
const formatMoney = (value) => `₡${number.format(value)}`;
const mapNames = ['Quần đảo Cổ điển', 'Lục địa', 'Cụm đảo'];
const icons = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  rotate: '<path d="M20 10a8 8 0 1 0 0 5M20 4v6h-6"/>', target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  pause: '<path d="M9 5v14m6-14v14"/>', play: '<path d="m8 5 12 7-12 7V5Z"/>',
  undo: '<path d="M9 6 4 11l5 5m-5-5h10a5 5 0 0 1 0 10"/>',
  save: '<path d="M4 4h13l3 3v13H4V4Z M8 4v6h8V4m-8 16v-6h8v6"/>',
  inspect: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  roads: '<path d="M7 3 3 21m14-18 4 18M12 4v3m0 3v4m0 3v3"/>',
  housing: '<path d="m3 11 9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>',
  commerce: '<path d="M3 10h18l-2-6H5l-2 6Zm2 0v10h14V10M9 20v-6h6v6"/>',
  industry: '<path d="M3 20v-9l5-3v5l5-5v5l4-2 1-7h3v16H3Zm4-3h1m4 0h1m4 0h1"/>',
  utilities: '<path d="M13 2 5 14h6l-1 8 9-12h-6l1-8Z"/>',
  education: '<path d="m2 9 10-5 10 5-10 5-10-5Zm5 3v5l5 3 5-3v-5m5-3v8"/>',
  services: '<path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-14v8m-4-4h8"/>',
  parks: '<path d="M12 3 6 12h3l-5 6h16l-5-6h3l-6-9Zm0 15v4"/>',
  demolition: '<path d="m5 5 14 14M19 5 5 19"/>',
};
const tools = [
  ['inspect', 'Xem', '#e5f4de'], ['roads', 'Đường', '#eddfaf'], ['housing', 'Dân cư', '#a7e886'],
  ['commerce', 'Thương mại', '#88d5f8'], ['industry', 'Công nghiệp', '#f0c877'],
  ['utilities', 'Hạ tầng', '#f5dc72'], ['education', 'Giáo dục', '#c9b6f8'],
  ['services', 'Dịch vụ', '#efb0b5'], ['parks', 'Công viên', '#ace1ac'], ['demolition', 'Phá dỡ', '#feaa93'],
];
const overlays = {
  none: 'Địa hình', zones: 'Phân khu', power: 'Điện', water: 'Nước', garbage: 'Thu gom rác',
  land: 'Giá đất', traffic: 'Giao thông', happiness: 'Hài lòng', services: 'Dịch vụ công',
};
const guideSteps = [
  ['Đặt con đường đầu tiên', 'Chọn hai đầu đường hoặc kéo qua bản đồ để vẽ đường.', (cell) => cell.type === 1],
  ['Cấp điện cho khu phố', 'Chọn Hạ tầng và đặt một nhà máy điện cạnh đường.', (cell) => cell.type === 5],
  ['Mở khu dân cư', 'Quy hoạch khu dân cư dọc đường để người dân có thể chuyển đến.', (cell) => cell.type === 2],
  ['Tạo việc làm', 'Quy hoạch khu thương mại hoặc công nghiệp có kết nối đường.', (cell) => cell.type === 3 || cell.type === 4],
  ['Xây trạm bơm nước', 'Trong Hạ tầng, chọn trạm bơm và đặt bên cạnh mặt nước.', (cell) => cell.model === 20],
];

let world;
let info;
let status;
let cityName;
let activeSlot = 1;
let speed = 1;
let previousSpeed = 1;
let selectedTool = 'roads';
let selectedBuild;
let roadStart;
let hovered;
let inspected;
let overlay = 'none';
let guideVisible = true;
let guideProgress = 0;
let ready = false;
let switching = false;
let dirty = false;
let saveDB;
let saveTimer;
let toastTimer;
const occupied = new Map();

function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[name]}</svg>`;
}

function notify(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3300);
}

function cellKey({ x, z }) { return x * info.size + z; }
function samePoint(first, second) { return first && second && first.x === second.x && first.z === second.z; }

function roadPath(first, last) {
  const points = [{ ...first }];
  const turn = Math.abs(first.x - last.x) >= Math.abs(first.z - last.z) ? { x: last.x, z: first.z } : { x: first.x, z: last.z };
  for (const target of [turn, last]) {
    const previous = points.at(-1);
    let { x, z } = previous;
    while (x !== target.x || z !== target.z) {
      x += Math.sign(target.x - x);
      z += Math.sign(target.z - z);
      points.push({ x, z });
    }
  }
  return points;
}

function buildPoints(first, last) {
  if (selectedTool === 'roads') return roadPath(first, last);
  if (first.x === last.x && first.z === last.z || ![0, 2, 3, 4].includes(selectedBuild.type)) return [last];
  const points = [];
  const minX = Math.max(0, Math.min(first.x, last.x));
  const minZ = Math.max(0, Math.min(first.z, last.z));
  const maxX = Math.min(info.size - 1, Math.max(first.x, last.x));
  const maxZ = Math.min(info.size - 1, Math.max(first.z, last.z));
  for (let z = minZ; z <= maxZ && points.length < 1024; z++) {
    for (let x = minX; x <= maxX && points.length < 1024; x++) points.push({ x, z });
  }
  return points;
}

function quote(first, last) {
  const points = buildPoints(first, last);
  if (selectedBuild.bridge) {
    const bridge = read('QuoteBridge', first.x, first.z, last.x, last.z);
    const errors = ['', 'Cần hai đầu cầu trên bờ', 'Cầu cần đi thẳng', 'Nhịp nước phải trống', 'Cầu vượt quá chiều dài cho phép', 'Thiếu ngân sách'];
    return { ...bridge, points, valid: points.map(() => bridge.code === 0), reason: errors[bridge.code] || '' };
  }
  const coordinates = points.flatMap(({ x, z }) => [x, z]);
  return { ...read('Quote', selectedBuild.type, selectedBuild.model, coordinates), points, coordinates };
}

function updatePreview(first, last) {
  if (!ready || !selectedBuild || !last) {
    world?.setPreview([]);
    return;
  }
  const result = quote(first || last, last);
  const valid = result.valid.some(Boolean);
  world.setPreview(result.points, { valid, type: selectedBuild.type, validPoints: result.valid });
  if (valid) $('control-hint').textContent = `${selectedBuild.name} · ${formatMoney(result.cost)}`;
  else if (result.reason && first && !samePoint(first, last)) $('control-hint').textContent = result.reason;
  else showHint();
}

function place(first, last) {
  if (!selectedBuild) return;
  const result = quote(first, last);
  const built = selectedBuild.bridge
    ? result.valid.some(Boolean) && invoke('BuildBridge', first.x, first.z, last.x, last.z)
    : result.valid.some(Boolean) && invoke('Build', selectedBuild.type, selectedBuild.model, result.coordinates);
  if (built) {
    updateCity();
    scheduleSave();
    if (result.valid.filter(Boolean).length > 1) notify(`${selectedBuild.name} · ${formatMoney(result.cost)}`);
  } else {
    notify(result.reason || 'Ô này không khả dụng hoặc ngân quỹ không đủ.');
  }
  world.setPreview([]);
  showHint();
}

function pick(x, z) {
  if (!ready || switching) return;
  const point = { x, z };
  if (selectedTool === 'inspect') {
    inspected = point;
    world.setSelection(x, z);
    showTile();
  } else if (selectedTool === 'roads') {
    if (!roadStart) {
      roadStart = point;
      world.setSelection(x, z);
      showHint();
    } else {
      const start = roadStart;
      roadStart = null;
      world.setSelection(null, null);
      if (!samePoint(start, point) || !selectedBuild.bridge) place(start, point);
    }
  } else {
    place(point, point);
  }
}

function hover(x, z) {
  if (!ready || switching) return;
  const point = x == null || z == null ? null : { x, z };
  if (samePoint(point, hovered)) return;
  hovered = point;
  $('coordinates').textContent = point ? `X ${x} · Z ${z}` : 'X — · Z —';
  if (point) updatePreview(roadStart, point);
  else { world.setPreview([]); showHint(); }
}

function showHint() {
  let hint = 'Chọn một ô để xem thông tin';
  if (selectedBuild?.bridge) hint = roadStart ? 'Chọn đầu cầu ở bờ đối diện' : 'Chọn điểm đầu trên bờ để xây cầu';
  else if (selectedTool === 'roads') hint = roadStart ? 'Chọn điểm cuối của đường' : 'Chọn điểm đầu của đường hoặc kéo để vẽ';
  else if (selectedBuild) hint = selectedBuild.needsShore ? 'Chọn một ô đất cạnh mặt nước' : 'Chọn ô để đặt công trình';
  $('control-hint').textContent = hint;
}

function showTile() {
  if (!inspected) { $('tile').hidden = true; return; }
  const cell = read('Inspect', inspected.x, inspected.z);
  if (!cell) return;
  $('tile').hidden = false;
  $('tile-coordinates').textContent = `Ô ${cell.x}, ${cell.z}`;
  $('tile-title').textContent = cell.type ? cell.name : ['Đất trống', 'Biển', 'Sông', 'Hồ'][cell.waterKind];
  const rows = [['Giá đất', `${cell.landValue} / 100`]];
  if (cell.type === 1) rows.push(['Lưu lượng', `${cell.traffic}%`]);
  if (cell.type >= 2) {
    const availability = (value) => value ? 'Có' : 'Chưa có';
    rows.push(['Cấp độ', cell.level || 'Đang quy hoạch'], ['Kết nối đường', availability(cell.roadAccess)],
      ['Điện', availability(cell.power)], ['Nước', availability(cell.water)], ['Thoát nước', availability(cell.sewage)],
      ['Thu gom rác', availability(cell.garbage)]);
    if (cell.type === 2) rows.push(['Hài lòng', `${cell.happiness}%`]);
  }
  $('tile-stats').replaceChildren(...rows.flatMap(([label, value]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    return [dt, dd];
  }));
}

function updateGuide() {
  const card = $('guide');
  if (!guideVisible) { card.hidden = true; return; }
  const cells = [...occupied.values()];
  while (guideProgress < guideSteps.length && cells.some(guideSteps[guideProgress][2])) guideProgress++;
  if (guideProgress === guideSteps.length) {
    if (!card.hidden) notify('Hoàn thành hướng dẫn xây thành phố.');
    card.hidden = true;
    return;
  }
  card.hidden = false;
  $('guide-stage').textContent = `Khởi đầu · ${guideProgress + 1}/${guideSteps.length}`;
  $('guide-title').textContent = guideSteps[guideProgress][0];
  $('guide-copy').textContent = guideSteps[guideProgress][1];
  $('guide-steps').innerHTML = guideSteps.map((_, index) => `<i${index <= guideProgress ? ' class="active"' : ''}></i>`).join('');
}

function updateOverlay() {
  if (overlay === 'zones' || overlay === 'none') {
    world.setOverlay(overlay);
    return;
  }
  const tiles = read('Overlay', overlay).map(({ x, z, value }) => {
    const score = overlay === 'traffic' ? 100 - value : ['power', 'water', 'garbage', 'services'].includes(overlay) ? (value ? 100 : 0) : value;
    return { x, z, color: `hsl(${Math.max(0, Math.min(100, score)) * 1.2}, 80%, 51%)` };
  });
  world.setOverlay(overlay, tiles);
}

function updateCity(next = read('Status')) {
  const changes = read('Changes');
  for (const cell of changes) {
    if (cell.type === 0) occupied.delete(cellKey(cell));
    else occupied.set(cellKey(cell), cell);
  }
  if (changes.length) world.applyChanges(changes);
  const unlockChanged = status?.peakPopulation !== next.peakPopulation;
  status = next;
  $('money').textContent = formatMoney(status.money);
  $('population').textContent = number.format(status.population);
  $('day').textContent = `Ngày ${number.format(status.day)}`;
  const period = Math.floor(status.dayProgress * 24 * 60);
  world.setHour?.(period / 60);
  $('time-of-day').textContent = `${String(Math.floor(period / 60)).padStart(2, '0')}:${String(period % 60).padStart(2, '0')}`;
  $('cash-flow').textContent = `${status.lastNetIncome >= 0 ? '+' : '−'}${number.format(Math.abs(status.lastNetIncome))}`;
  $('cash-flow').hidden = !status.lastNetIncome;
  $('cash-flow').classList.toggle('negative', status.lastNetIncome < 0);
  $('undo-button').disabled = !status.canUndo || status.isBankrupt;
  for (const [id, value] of [['demand-r', status.residentialDemand], ['demand-c', status.commercialDemand], ['demand-i', status.industrialDemand]]) {
    $(id).style.height = `${Math.max(0, Math.min(100, value))}%`;
    $(id).parentElement.setAttribute('aria-label', `${$(id).parentElement.title} ${value}%`);
  }
  if (unlockChanged && !$('catalog').hidden) showCatalog();
  if (changes.length || !next.tick) updateGuide();
  if (inspected) showTile();
  if (overlay !== 'none' && (changes.length || next.tick % 4 === 0)) updateOverlay();
  if (status.isBankrupt && speed !== 0) { setSpeed(0); notify('Thành phố đã phá sản. Hãy tải bản lưu hoặc tạo thành phố mới.'); }
}

function chooseTool(key) {
  selectedTool = key;
  roadStart = null;
  inspected = null;
  world.setSelection(null, null);
  world.setPreview([]);
  $('tile').hidden = true;
  for (const button of $('tools').children) button.setAttribute('aria-pressed', button.dataset.tool === key);
  const options = info.catalog.filter((item) => item.category === key);
  selectedBuild = options.find((item) => item.unlockPopulation <= status.peakPopulation);
  const opening = $('catalog').hidden || $('catalog').dataset.category !== key;
  $('catalog').hidden = !(opening && (options.length > 1 || key === 'roads'));
  if (!$('catalog').hidden) showCatalog();
  world.setDragBuild(Boolean(selectedBuild));
  $('world').dataset.tool = selectedBuild ? 'build' : 'inspect';
  showHint();
}

function showCatalog() {
  const catalog = $('catalog');
  catalog.dataset.category = selectedTool;
  const options = info.catalog.filter((item) => item.category === selectedTool);
  if (selectedTool === 'roads') options.push({ type: 1, model: -1, name: 'Cầu', bridge: true, unlockPopulation: 0, cost: 0 });
  catalog.innerHTML = `<div class="catalog-heading"><h2>${tools.find(([key]) => key === selectedTool)[1]}</h2><button type="button" class="icon-button quiet" aria-label="Đóng danh sách">${icon('close')}</button></div><div class="catalog-options"></div>`;
  catalog.querySelector('button').onclick = () => { catalog.hidden = true; };
  for (const item of options) {
    const option = document.createElement('button');
    option.type = 'button';
    option.disabled = item.unlockPopulation > status.peakPopulation;
    option.setAttribute('aria-pressed', item.model === selectedBuild?.model);
    const name = document.createElement('strong');
    name.textContent = item.name;
    const details = document.createElement('span');
    details.textContent = option.disabled ? `Mở ở ${number.format(item.unlockPopulation)} dân` : item.bridge ? 'Nối hai bờ theo đường thẳng' : formatMoney(item.cost);
    option.append(name, details);
    option.onclick = () => {
      selectedBuild = item;
      roadStart = null;
      world.setSelection(null, null);
      world.setPreview([]);
      catalog.hidden = true;
      world.setDragBuild(true);
      $('world').dataset.tool = 'build';
      showHint();
    };
    catalog.querySelector('.catalog-options').append(option);
  }
}

function setSpeed(value) {
  if (value > 0) previousSpeed = value;
  speed = value;
  for (const button of document.querySelectorAll('[data-speed]')) button.setAttribute('aria-pressed', Number(button.dataset.speed) === value);
}

function undo() {
  if (ready && !switching && invoke('Undo')) { updateCity(); scheduleSave(); notify('Đã hoàn tác thao tác xây dựng.'); }
}

function openSaves() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('city-sky-web', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('cities');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('IndexedDB is blocked'));
  });
}

function loadSlot(slot) {
  if (!saveDB) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = saveDB.transaction('cities').objectStore('cities').get(slot);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

async function saveCity(manual = false) {
  if (!ready || !dirty && !manual) return;
  if (!saveDB) {
    if (manual) notify('Trình duyệt hiện không cho phép lưu thành phố.');
    return;
  }
  const slot = activeSlot;
  const save = { name: cityName, population: status.population, savedAt: Date.now(), snapshot: invoke('Save') };
  dirty = false;
  try {
    await new Promise((resolve, reject) => {
      const transaction = saveDB.transaction('cities', 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore('cities').put(save, slot);
    });
    if (manual) notify(`Đã lưu ${save.name} vào ô ${slot}.`);
  } catch (error) {
    if (slot === activeSlot) dirty = true;
    if (manual) notify('Không thể lưu thành phố. Hãy kiểm tra dung lượng trình duyệt.');
    console.error(error);
    throw error;
  }
}

function scheduleSave() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void saveCity().catch(() => {}); }, 500);
}

function openCity(slot, name, style, seed, save = null) {
  clearTimeout(saveTimer);
  const city = read('Init', style, seed, save);
  info = city;
  activeSlot = slot;
  cityName = name;
  try { localStorage.setItem('city-sky-slot', String(slot)); } catch { /* game remains playable */ }
  dirty = false;
  status = city.status;
  guideProgress = 0;
  guideVisible = !save;
  occupied.clear();
  $('map-name').textContent = `${cityName} · ${mapNames[city.mapStyle]}`;
  world.setMap(city.size, invoke('Terrain'), city.startX, city.startZ, { frameShore: !save });
  chooseTool('roads');
  $('catalog').hidden = true;
  setSpeed(1);
  setOverlay('none');
  updateCity(city.status);
  updateGuide();
}

function showModal(title, html) {
  $('modal-title').textContent = title;
  $('modal-content').innerHTML = html;
  if (!$('modal').open) $('modal').showModal();
}

async function cityMenu() {
  if (!ready || switching) return;
  showModal('Quản lý thành phố', '<p class="modal-note">Đang đọc các ô lưu…</p>');
  let saves;
  try {
    await saveCity();
    saves = await Promise.all([1, 2, 3].map(loadSlot));
  } catch (error) {
    console.error(error);
    saves = [null, null, null];
  }
  if (!$('modal').open || $('modal-title').textContent !== 'Quản lý thành phố') return;
  $('modal-content').innerHTML = `<div class="modal-actions"><button id="save-current" class="primary" type="button">Lưu thành phố</button><button id="show-guide" class="secondary" type="button">Xem hướng dẫn</button></div>
  <div class="modal-section"><h3>Ô lưu trên trình duyệt</h3><div id="slot-list"></div></div>
  <form id="new-city" class="modal-section"><fieldset><legend>Thành phố mới</legend><div class="new-game-fields">
    <label>Tên thành phố<input name="name" maxlength="32" placeholder="Thành phố mới" required></label>
    <label>Bản đồ<select name="style">${mapNames.map((name, index) => `<option value="${index}"${index === 1 ? ' selected' : ''}>${name}</option>`).join('')}</select></label>
    <label>Mã bản đồ<input name="seed" type="number" min="-2147483648" max="2147483647" step="1" value="${Math.floor(Math.random() * 1000000)}" required></label>
    <label>Ô lưu<select name="slot">${saves.map((save, i) => `<option value="${i + 1}"${i === Math.max(0, saves.findIndex((entry) => !entry)) ? ' selected' : ''}>Ô ${i + 1}${save ? ' · Đã có bản lưu' : ' · Trống'}</option>`).join('')}</select></label>
  </div><p class="modal-note">Bản đồ Cổ điển dùng địa hình cố định.</p><button class="primary" type="submit">Tạo thành phố</button></fieldset></form>
  <div class="modal-section"><div class="modal-actions"><button id="export-city" class="secondary" type="button">Tải bản lưu</button><button id="import-city" class="secondary" type="button">Mở tệp bản lưu</button><input id="import-file" type="file" accept=".json,application/json" hidden></div></div>`;
  $('save-current').onclick = () => { $('modal').close(); void saveCity(true).catch(() => {}); };
  $('show-guide').onclick = () => { $('modal').close(); guideVisible = true; guideProgress = 0; updateGuide(); };
  $('export-city').onclick = exportSave;
  $('import-city').onclick = () => $('import-file').click();
  $('import-file').onchange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const slot = Number($('new-city').elements.slot.value);
    if (saves[slot - 1] && !confirm(`Thay bản lưu trong ô ${slot}?`)) return;
    await switchCity(slot, file.name.replace(/\.json$/i, '').slice(0, 32) || 'Thành phố nhập', 0, 0, await file.text());
  };
  saves.forEach((save, index) => {
    const row = document.createElement('div');
    const slot = index + 1;
    row.className = `slot${slot === activeSlot ? ' active' : ''}`;
    row.innerHTML = '<div><strong></strong><span></span></div><button class="secondary" type="button">Tiếp tục</button>';
    row.querySelector('strong').textContent = `Ô ${slot} · ${save ? save.name : 'Trống'}`;
    row.querySelector('span').textContent = save ? `${number.format(save.population)} dân · ${new Date(save.savedAt).toLocaleDateString('vi-VN')}` : '';
    row.querySelector('button').hidden = !save;
    row.querySelector('button').onclick = () => { void switchCity(slot, save.name, 0, 0, save.snapshot); };
    $('slot-list').append(row);
  });
  $('new-city').onsubmit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const slot = Number(form.get('slot'));
    if (saves[slot - 1] && !confirm(`Thay bản lưu trong ô ${slot}?`)) return;
    await switchCity(slot, form.get('name').trim() || 'Thành phố mới', Number(form.get('style')), Number(form.get('seed')));
  };
}

function exportSave() {
  const url = URL.createObjectURL(new Blob([invoke('Save')], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${cityName.replace(/[\\/:*?"<>|]/g, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function switchCity(slot, name, style, seed, snapshot = null) {
  if (switching) return;
  switching = true;
  try {
    await saveCity();
    openCity(slot, name, style, seed, snapshot);
    $('modal').close();
    scheduleSave();
    notify(`Đã mở ${name}.`);
  } catch (error) {
    console.error(error);
    $('modal').close();
    notify('Không thể mở thành phố. Hãy kiểm tra tệp hoặc quyền lưu của trình duyệt.');
  } finally { switching = false; }
}

function budgetMenu() {
  if (!ready) return;
  const budget = read('Budget');
  const taxes = ['Dân cư', 'Thương mại', 'Công nghiệp'];
  const services = ['Giáo dục', 'Y tế', 'Cảnh sát', 'Cứu hỏa', 'Thu gom rác'];
  const spending = ['Đường', 'Điện', ...services, 'Chi phí khác', 'Hành chính', 'Trả nợ'];
  const lines = [
    ...taxes.map((name, i) => [`Thuế ${name.toLowerCase()}`, budget.taxIncome[i]]),
    ...spending.map((name, i) => [name, -budget.spendingLines[i]]),
  ];
  showModal('Ngân sách thành phố', `<div class="budget-values"><div><span>Thu mỗi lượt</span><strong>${formatMoney(budget.income)}</strong></div><div><span>Chi mỗi lượt</span><strong>${formatMoney(budget.spending)}</strong></div><div><span>Nợ còn lại</span><strong>${formatMoney(budget.loanBalance)}</strong></div></div>
  <div class="budget-fields modal-section"><fieldset><legend>Thuế</legend>${taxes.map((name, i) => rateControl(name, budget.taxRates[i], 0, 20, 'tax', i)).join('')}</fieldset>
  <fieldset><legend>Kinh phí dịch vụ</legend>${services.map((name, i) => rateControl(name, budget.funding[i], 50, 150, 'funding', i)).join('')}</fieldset></div>
  <details class="budget-breakdown modal-section"><summary>Chi tiết thu chi</summary><dl>${lines.map(([label, value]) => `<dt>${label}</dt><dd>${formatMoney(value)}</dd>`).join('')}</dl></details>
  <div class="modal-section"><button id="loan-button" class="secondary" type="button" ${budget.canTakeLoan ? '' : 'disabled'}>Vay ${formatMoney(budget.loanAmount)}</button></div>`);
  $('modal-content').querySelectorAll('input[type="range"]').forEach((input) => {
    input.oninput = () => { input.previousElementSibling.textContent = `${input.value}%`; };
    input.onchange = () => {
      invoke(input.dataset.rate === 'tax' ? 'SetTax' : 'SetFunding', Number(input.dataset.index), Number(input.value));
      scheduleSave();
    };
  });
  $('loan-button').onclick = () => {
    if (invoke('TakeLoan')) { updateCity(); scheduleSave(); budgetMenu(); notify(`Đã vay ${formatMoney(budget.loanAmount)}.`); }
  };
}

function rateControl(name, value, min, max, type, index) {
  return `<label>${name} <output>${value}%</output><input data-rate="${type}" data-index="${index}" type="range" min="${min}" max="${max}" value="${value}"></label>`;
}

function setOverlay(name) {
  overlay = name;
  $('layers').hidden = true;
  $('layer-button').setAttribute('aria-expanded', 'false');
  for (const button of $('layer-options').children) button.setAttribute('aria-pressed', button.dataset.layer === name);
  updateOverlay();
}

function wireControls() {
  document.querySelectorAll('[data-icon]').forEach((button) => { button.innerHTML = icon(button.dataset.icon); });
  $('tools').innerHTML = tools.map(([key, label, color]) => `<button class="tool-button" type="button" data-tool="${key}" aria-pressed="false" style="--tool-color:${color}">${icon(key)}<span>${label}</span></button>`).join('');
  $('tools').addEventListener('click', (event) => {
    const button = event.target.closest('[data-tool]');
    if (button && ready) chooseTool(button.dataset.tool);
  });
  $('layer-options').innerHTML = Object.entries(overlays).map(([name, label]) => `<button data-layer="${name}" type="button" aria-pressed="false">${label}</button>`).join('');
  $('layer-options').onclick = (event) => { if (event.target.dataset.layer) setOverlay(event.target.dataset.layer); };
  $('layer-button').onclick = () => { $('layers').hidden = !$('layers').hidden; $('layer-button').setAttribute('aria-expanded', !$('layers').hidden); };
  $('rotate-button').onclick = () => world.rotateBy(1);
  $('center-button').onclick = () => world.resetCamera();
  $('zoom-in').onclick = () => world.zoomBy(1.25);
  $('zoom-out').onclick = () => world.zoomBy(0.8);
  $('undo-button').onclick = undo;
  $('menu-button').onclick = cityMenu;
  $('budget-button').onclick = budgetMenu;
  $('save-button').onclick = () => { void saveCity(true).catch(() => {}); };
  $('close-tile').onclick = () => { inspected = null; world.setSelection(null, null); showTile(); };
  $('close-guide').onclick = () => { guideVisible = false; updateGuide(); };
  $('retry').onclick = () => location.reload();
  document.querySelectorAll('[data-speed]').forEach((button) => { button.onclick = () => setSpeed(Number(button.dataset.speed)); });
  document.addEventListener('keydown', (event) => {
    if (!ready || $('modal').open || event.target.matches('input, select, textarea')) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === 's') { event.preventDefault(); void saveCity(true).catch(() => {}); }
    else if ((event.ctrlKey || event.metaKey) && key === 'z') { event.preventDefault(); undo(); }
    else if (event.code === 'Space' && !event.target.closest('button')) { event.preventDefault(); setSpeed(speed ? 0 : previousSpeed); }
    else if (key === 'escape') { roadStart = null; $('catalog').hidden = true; world.setSelection(null, null); world.setPreview([]); showHint(); }
  });
}

async function start() {
  wireControls();
  try {
    if (!globalThis.Blazor) throw new Error('Blazor runtime could not be loaded');
    await Blazor.start();
    world = new CityWorld($('world'), {
      onPick: pick,
      onHover: hover,
      onDragMove: (first, last) => updatePreview(roadStart || first, last),
      onDragEnd: (first, last) => {
        if (ready && selectedBuild && first && last) place(roadStart || first, last);
        roadStart = null;
        world.setSelection(null, null);
        world.setPreview([]);
        showHint();
      },
    });
    let saved;
    try {
      saveDB = await openSaves();
      const slot = Number(localStorage.getItem('city-sky-slot'));
      activeSlot = slot >= 1 && slot <= 3 ? slot : 1;
      saved = await loadSlot(activeSlot);
    } catch (error) { console.warn('City saves are unavailable', error); }
    try {
      openCity(activeSlot, saved?.name || 'Thành phố mới', 1, 4, saved?.snapshot);
    } catch (error) {
      if (!saved) throw error;
      console.warn('Could not restore saved city', error);
      const untouchedSlot = await Promise.all([1, 2, 3].map(loadSlot));
      const empty = untouchedSlot.findIndex((entry) => !entry);
      if (empty < 0) saveDB = null;
      openCity(empty < 0 ? activeSlot : empty + 1, 'Thành phố mới', 1, 4);
      notify('Bản lưu lỗi. Đã mở một thành phố mới.');
    }
    ready = true;
    $('loading').hidden = true;
    setInterval(() => {
      if (speed && !switching && !document.hidden && !$('modal').open) {
        updateCity(read('Tick', speed));
        dirty = true;
      }
    }, 1500);
    setInterval(() => { void saveCity().catch(() => {}); }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void saveCity().catch(() => {});
    });
  } catch (error) {
    console.error(error);
    $('loading-text').textContent = 'Không thể khởi động trò chơi. Hãy dùng trình duyệt có hỗ trợ WebGL 2 và thử tải lại.';
    $('retry').hidden = false;
  }
}

void start();
