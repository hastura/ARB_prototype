import { gsap } from 'gsap';
import { reflectionBook, reflectionLink, sampleBooks } from './client-reflection';
import { copyText, language, localizedPath, t } from './i18n';
import './preview-l-books.css';

const arrow = '<span aria-hidden="true">↗</span>';
const anchor = (origin, id) => `title-${origin}-${id}`;

export function previewLBooks() {
  const origin = 'ebook';
  const heading = copyText('catalog.collection.title');
  const headingId = 'catalog-collection-title';
  const section = new URLSearchParams(location.hash.split('?')[1]).get('section');
  const selected = Math.max(0, sampleBooks.findIndex(({ id }) => anchor(origin, id) === section));

  const tabs = sampleBooks.map(({ id, artwork }, index) => {
    const { title } = reflectionBook(id);
    return `<button type="button" role="tab" id="${anchor(origin, id)}" data-reflection-title aria-selected="${index === selected}" aria-controls="book-panel-${origin}-${id}" aria-label="${title}" tabindex="${index === selected ? 0 : -1}">
      <span class="shelf-spine client-book-mark--${artwork}" aria-hidden="true"><span>${title}</span></span>
      <span class="client-book-cover shelf-cover" aria-hidden="true"><strong>${title}</strong><span class="client-book-mark client-book-mark--${artwork}"></span></span>
    </button>`;
  }).join('');

  const details = sampleBooks.map(({ id }, index) => {
    const book = reflectionBook(id);
    return `<div role="tabpanel" id="book-panel-${origin}-${id}" aria-labelledby="${anchor(origin, id)}"${index === selected ? '' : ' hidden'}>
      <span class="eyebrow" aria-hidden="true">${String(index + 1).padStart(2, '0')} / ${String(sampleBooks.length).padStart(2, '0')}</span>
      <h3>${book.title}</h3><p>${t('Judul dan sampul contoh untuk preview katalog.')}</p>
      <div class="featured-ebook-actions shelf-actions">
        <button type="button" class="button" data-state="purchase" data-book-id="${id}" aria-haspopup="dialog">${t('Beli')}${arrow}</button>
        <a class="button secondary" href="#${localizedPath(`/ebook/${id}`, 'L')}">${language === 'en' ? 'Discover' : 'Kenali kisahnya'}${arrow}</a>
        ${reflectionLink(book, 'L', origin)}
      </div>
    </div>`;
  }).join('');

  return `<section class="preview-l-books" data-preview-l-books="${origin}" aria-labelledby="${headingId}">
    <h2 id="${headingId}">${heading}</h2>
    <div class="shelf-layout">
      <div class="shelf-stage">
        <div class="shelf-rail" role="tablist" data-shelf-rail aria-labelledby="${headingId}">${tabs}</div>
        <div class="shelf-controls">
          <button type="button" class="icon-button" data-shelf-step="-1" aria-label="${t('Buku sebelumnya')}"><span aria-hidden="true">←</span></button>
          <span class="sr-only" role="status" data-shelf-status></span>
          <button type="button" class="icon-button" data-shelf-step="1" aria-label="${t('Buku berikutnya')}"><span aria-hidden="true">→</span></button>
        </div>
      </div>
      <div class="shelf-details">${details}</div>
    </div>
  </section>`;
}

export function mountPreviewLBooks(root, signal) {
  const shelf = root.querySelector('[data-preview-l-books]');
  if (!shelf) return;

  const rail = shelf.querySelector('[data-shelf-rail]');
  const tabs = [...rail.children];
  const panels = [...shelf.querySelectorAll('[role="tabpanel"]')];
  let selected = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
  const weights = tabs.map((_, index) => Number(index === selected));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let turn;

  function paint() {
    tabs.forEach((tab, index) => {
      const open = weights[index];
      const faceAngle = Math.acos(open) * 180 / Math.PI;
      const spineAngle = Math.acos(1 - open) * 180 / Math.PI;
      tab.style.setProperty('--book-open', open);
      tab.style.setProperty('--face-angle', `-${faceAngle}deg`);
      tab.style.setProperty('--spine-angle', `${spineAngle}deg`);
    });
  }

  function settle() {
    turn?.kill();
    weights.forEach((_, i) => { weights[i] = Number(i === selected); });
    paint();
  }

  function select(index) {
    if (index === selected) return;
    turn?.kill();
    selected = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (reduced.matches) {
      settle();
      return;
    }

    // Every hinge shares this clock. On interruption, restart from the visible
    // angles and widths, preserving the total space occupied by all five books.
    const start = weights.slice();
    const clock = { progress: 0 };
    turn = gsap.to(clock, {
      progress: 1,
      duration: .68,
      ease: 'power2.inOut',
      onUpdate() {
        start.forEach((initial, i) => {
          weights[i] = initial + (Number(i === index) - initial) * clock.progress;
        });
        paint();
      },
    });
  }

  paint();
  shelf.addEventListener('click', event => {
    const link = event.target.closest('.shelf-actions a.secondary');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    history.replaceState(history.state, '', `#${localizedPath(`/ebook?section=${tabs[selected].id}`, 'L')}`);
  }, { signal });
  const status = shelf.querySelector('[data-shelf-status]');
  function step(direction) {
    select((selected + direction + tabs.length) % tabs.length);
    status.textContent = tabs[selected].getAttribute('aria-label');
  }
  shelf.querySelectorAll('[data-shelf-step]').forEach(button => {
    button.addEventListener('click', () => step(Number(button.dataset.shelfStep)), { signal });
  });

  let swipeStart;
  rail.addEventListener('touchstart', event => {
    swipeStart = event.touches.length === 1 ? event.touches[0] : undefined;
  }, { passive: true, signal });
  rail.addEventListener('touchcancel', () => { swipeStart = undefined; }, { signal });
  rail.addEventListener('touchend', event => {
    if (!swipeStart) return;
    const touch = [...event.changedTouches].find(point => point.identifier === swipeStart.identifier);
    if (!touch) return;
    const x = touch.clientX - swipeStart.clientX;
    const y = touch.clientY - swipeStart.clientY;
    swipeStart = undefined;
    if (Math.abs(x) < 36 || Math.abs(x) < Math.abs(y) * 1.4) return;
    if (event.cancelable) event.preventDefault();
    step(x < 0 ? 1 : -1);
  }, { passive: false, signal });

  rail.addEventListener('click', event => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) select(tabs.indexOf(tab));
  }, { signal });
  rail.addEventListener('focusin', event => {
    const index = tabs.indexOf(event.target);
    if (index >= 0) select(index);
  }, { signal });
  rail.addEventListener('keydown', event => {
    const targets = {
      ArrowLeft: (selected - 1 + tabs.length) % tabs.length,
      ArrowRight: (selected + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    tabs[targets[event.key]].focus({ preventScroll: true });
  }, { signal });
  reduced.addEventListener('change', () => { if (reduced.matches) settle(); }, { signal });
  signal.addEventListener('abort', () => turn?.kill(), { once: true });
}
