'use strict';
const $ = id => document.getElementById(id);
const root = document.documentElement;
const stage = $('stage');
const visual = $('visual');
const sheets = [...visual.querySelectorAll('.sheet')];
const reader = $('reader');
const picker = $('picker');
const total = slides.length;
const pad = n => String(n).padStart(2, '0');

const portrait = matchMedia('(orientation:portrait) and (max-width:950px)');
let current = 0;
let reading = portrait.matches;
let beforeFull;
let idleTimer;
let touch;
function fitSheet(sheet, width, height) {
  sheet.style.transform = 'scale(' + Math.min(width / 1280, height / 720) + ')';
  if (!sheet.dataset.ready && sheet.offsetWidth) {
    for (const text of sheet.querySelectorAll(':scope > [style]')) {
      if (!text.matches('h1,h2,p,a')) continue;
      const size = parseFloat(text.style.fontSize);
      for (let z = size; z > size * .82 && (text.scrollHeight > text.clientHeight + 2 || text.scrollWidth > text.clientWidth + 2); z -= .5) {
        text.style.fontSize = z - .5 + 'px';
      }
    }
    sheet.dataset.ready = 'true';
  }
}
function resizeSlide() {
  if (!reading && current) fitSheet(sheets[current - 1], visual.clientWidth, visual.clientHeight);
}
const resize = new ResizeObserver(entries => {
  for (const {target, contentRect} of entries) {
    if (target === visual) resizeSlide();
    else if (contentRect.width) fitSheet(target.firstElementChild, contentRect.width, contentRect.height);
  }
});
resize.observe(visual);
document.fonts.ready.then(() => {
  sheets.forEach(s => delete s.dataset.ready);
  resizeSlide();
});

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function makeTable(rows, label) {
  const frame = element('div', undefined, 'table');
  frame.tabIndex = 0;
  frame.setAttribute('role', 'region');
  frame.setAttribute('aria-label', label);
  const table = element('table');
  const head = table.createTHead();
  const body = table.createTBody();
  rows.forEach((cells, r) => {
    const row = (r ? body : head).insertRow();
    cells.forEach((text, c) => {
      const cell = element(r && c ? 'td' : 'th', text);
      if (!r || !c) cell.scope = r ? 'row' : 'col';
      else cell.className = /[а-яa-z]{2}/i.test(text) ? 'words' : 'value';
      row.append(cell);
    });
  });
  frame.append(table);
  return frame;
}

function renderReader({title, blocks}) {
  const heading = element('h1', title);
  heading.id = 'slide-title';
  reader.replaceChildren(heading);
  reader.classList.toggle("cover", current === 1);
  for (const [type, value] of blocks) {
    if (type === 'table') reader.append(makeTable(value, title));
    else if (type === 'pair' || type === 'link') {
      const isLink = type === 'link';
      const line = element(isLink ? 'a' : 'div', undefined, isLink ? 'jump' : 'pair');
      if (isLink) {
        line.href = '#' + value[0];
        line.addEventListener('click', e => {
          if (e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          show(value[0]);
        });
      }
      line.append(element('span', isLink ? value[2] || pad(value[0]) : value[0]), element('span', value[1]));
      reader.append(line);
    } else reader.append(element(type === 'h' ? 'h2' : 'p', value, type));
  }
}

function setReading(value) {
  reading = value;
  root.classList.toggle('reading', reading);
  reader.hidden = !reading;
  visual.hidden = reading;
  resizeSlide();
  $('text-toggle').setAttribute('aria-pressed', reading);
  if (reading) renderReader(slides[current - 1]);
  stage.scrollTop = 0;
}
function show(n) {
  current = Math.min(total, Math.max(1, n));
  const content = slides[current - 1];
  if (location.hash !== '#' + current) history.replaceState(null, '', '#' + current);
  document.title = content.title + ' · iGaming · ' + current + '/' + total;
  $('index').textContent = pad(current);
  $('overview').setAttribute('aria-label', 'Все слайды. Слайд ' + current + ' из ' + total);
  $('prev').disabled = current === 1;
  $('next').disabled = current === total;
  $('progress').style.transform = 'scaleX(' + current / total + ')';
  $('status').textContent = 'Слайд ' + current + ' из ' + total + '. ' + content.title;
  sheets.forEach((s, i) => { s.hidden = i !== current - 1 });
  resizeSlide();
  if (reading) renderReader(content);
  stage.scrollTop = 0;

}
function route() {
  if (picker.open) picker.close();
  const value = location.hash.slice(1);
  show(/^\d+$/.test(value) ? Number(value) : 1);
}

function overview() {
  const grid = $('grid');
  if (!grid.children.length) {
    slides.forEach(({title}, i) => {
      const button = element('button', undefined, 'thumb');
      const preview = element('div', undefined, 'preview');
      preview.setAttribute('aria-hidden', 'true');
      preview.inert = true;
      const copy = sheets[i].cloneNode(true);
      copy.hidden = false;
      preview.append(copy);
      resize.observe(preview);
      button.append(preview, element('span', pad(i + 1)), element('span', title));
      button.addEventListener('click', () => { picker.close(); show(i + 1) });
      grid.append(button);
    });
  }
  grid.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const active = grid.children[current - 1];
  active.setAttribute('aria-current', 'page');
  picker.showModal();
  active.focus({preventScroll: true});
  active.scrollIntoView({block: 'center'});
}

function wake() {
  clearTimeout(idleTimer);
  root.classList.remove('idle');
  if (root.classList.contains('full') && !picker.open) {
    idleTimer = setTimeout(() => root.classList.add('idle'), 2300);
  }
}
function fullChanged(active) {
  if (root.classList.contains('full') === active) return;
  root.classList.toggle('full', active);
  const name = active ? 'Выйти из полноэкранного режима' : 'На весь экран';
  $('expand').title = name + ' (F)';
  $('expand').setAttribute('aria-label', name);
  if (active) {
    beforeFull = reading;
    setReading(false);
    $('expand').blur();
  } else setReading(beforeFull);
  wake();
}
async function toggleFull() {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else if (root.classList.contains('full')) fullChanged(false);
  else {
    // Browsers without the Fullscreen API still get an edge-to-edge slide.
    try { await root.requestFullscreen() }
    catch { fullChanged(true) }
  }
}
$('prev').onclick = () => show(current - 1);
$('next').onclick = () => show(current + 1);
$('overview').onclick = overview;
$('close').onclick = () => picker.close();
$('text-toggle').onclick = () => setReading(!reading);
$('expand').onclick = toggleFull;
$('total').textContent = total;
picker.addEventListener('close', wake);

document.addEventListener('fullscreenchange', () => fullChanged(!!document.fullscreenElement));
document.addEventListener('pointermove', wake, {passive: true});
document.addEventListener('pointerdown', wake, {passive: true});
document.addEventListener('click', e => {
  if (e.detail && e.target.closest('#controls button')) e.target.closest('button').blur();
});
document.addEventListener('keydown', e => {
  if (picker.open || e.ctrlKey || e.altKey || e.metaKey) return;
  wake();
  const key = e.key.toLowerCase();
  if (e.target.closest('button,a') && (key === ' ' || key === 'enter')) return;
  if (e.target.closest('.table') && key.startsWith('arrow')) return;
  if (reading && ['arrowdown', 'arrowup'].includes(key)) return;
  switch (key) {
    case 'arrowright': case 'arrowdown': case 'pagedown': case ' ': show(current + 1); break;
    case 'arrowleft': case 'arrowup': case 'pageup': show(current - 1); break;
    case 'home': show(1); break;
    case 'end': show(total); break;
    case 'g': overview(); break;
    case 't': setReading(!reading); break;
    case 'f': toggleFull(); break;
    case 'escape':
      if (root.classList.contains('full')) toggleFull();
      else if (reading) setReading(false);
      else return;
      break;
    default: return;
  }
  e.preventDefault();
});
stage.addEventListener('touchstart', e => {
  touch = !e.target.closest('.table') && e.touches.length === 1 ? e.touches[0] : null;
}, {passive:true});
stage.addEventListener('touchcancel', () => { touch = null });
stage.addEventListener('touchend', e => {
  if (!touch || !window.getSelection().isCollapsed || e.touches.length || window.visualViewport?.scale > 1.02) return;
  const dx = e.changedTouches[0].clientX - touch.clientX;
  const dy = e.changedTouches[0].clientY - touch.clientY;
  touch = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > 1.6 * Math.abs(dy)) show(current - Math.sign(dx));
}, {passive:true});
portrait.addEventListener('change', () => {
  if (!root.classList.contains('full')) setReading(portrait.matches);
});
window.addEventListener('hashchange', route);
route();
setReading(reading);
