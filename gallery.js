/* Native-scroll gallery. The larger photos are requested only when the viewer is opened. */
(() => {
  'use strict';
  const gallery = document.getElementById('gallery');
  if (!gallery) return;
  const track = gallery.querySelector('#gallery-track');
  const cards = track ? Array.from(track.querySelectorAll('.gallery-card')) : [];
  const filters = Array.from(gallery.querySelectorAll('[data-gallery-filter]'));
  const previous = gallery.querySelector('#gallery-prev');
  const next = gallery.querySelector('#gallery-next');
  const position = gallery.querySelector('#gallery-position');
  const dialog = document.getElementById('gallery-dialog');
  if (!track || !cards.length || !previous || !next || !position || !dialog) return;
  const fullImage = dialog.querySelector('#gallery-full-image');
  const fullCaption = dialog.querySelector('#gallery-full-caption');
  const fullCredit = dialog.querySelector('#gallery-full-credit');
  const fullOrigin = dialog.querySelector('#gallery-full-origin');
  const fullPosition = dialog.querySelector('#gallery-full-position');
  const imageError = dialog.querySelector('#gallery-image-error');
  const closeButton = dialog.querySelector('#gallery-close');
  const modalPrevious = dialog.querySelector('#gallery-modal-prev');
  const modalNext = dialog.querySelector('#gallery-modal-next');
  if (!fullImage || !fullCaption || !fullCredit || !fullOrigin || !fullPosition || !imageError || !closeButton || !modalPrevious || !modalNext) return;

  position.setAttribute('aria-live', 'polite');
  position.setAttribute('aria-atomic', 'true');
  fullPosition.setAttribute('aria-live', 'polite');
  fullPosition.setAttribute('aria-atomic', 'true');
  imageError.setAttribute('role', 'status');
  if (!dialog.hasAttribute('aria-label') && !dialog.hasAttribute('aria-labelledby')) dialog.setAttribute('aria-label', 'Image gallery');
  const root = document.documentElement;
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visibleCards = [];
  let offsets = [];
  let widths = [];
  let viewportWidth = 0;
  let viewportInset = 0;
  let maxScroll = 0;
  let frame = 0;
  let needsMeasure = false;
  let activeIndex = -1;
  let openingTrigger = null;
  let scrollLock = null;
  let imageGeneration = 0;
  let pendingImage = null;
  let backdropPressed = false;
  let currentFilter = 'all';
  const canAnimate = () => !motionPreference.matches && root.dataset.motion !== 'off';
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function measure() {
    if (!visibleCards.length) { offsets = []; widths = []; viewportWidth = 0; viewportInset = 0; maxScroll = 0; return; }
    const rects = visibleCards.map(card => card.getBoundingClientRect());
    const firstLeft = rects[0].left;
    const railRect = track.getBoundingClientRect();
    offsets = rects.map(rect => rect.left - firstLeft);
    widths = rects.map(rect => rect.width);
    viewportWidth = track.clientWidth;
    // Account for any native rail padding without reading layout on scroll frames.
    viewportInset = firstLeft - railRect.left - track.clientLeft + track.scrollLeft;
    maxScroll = Math.max(0, track.scrollWidth - viewportWidth);
  }

  function updateRail() {
    const left = clamp(track.scrollLeft, 0, maxScroll);
    const viewLeft = left - viewportInset;
    const viewRight = viewLeft + viewportWidth;
    const shown = [];
    let bestIndex = 0;
    let bestIntersection = -1;
    offsets.forEach((offset, index) => {
      const width = widths[index];
      const intersection = Math.max(0, Math.min(offset + width, viewRight) - Math.max(offset, viewLeft));
      if (intersection > bestIntersection) { bestIntersection = intersection; bestIndex = index; }
      if (width > 0 && intersection >= width * 0.5) shown.push(index);
    });
    // An oversized card or a position between snaps still has a meaningful current image.
    if (!shown.length && visibleCards.length) shown.push(bestIndex);
    const first = shown[0] + 1;
    const last = shown[shown.length - 1] + 1;
    const label = !shown.length ? '0 / 0' : first === last ? `${first} / ${visibleCards.length}` : `${first}–${last} / ${visibleCards.length}`;
    if (position.textContent !== label) position.textContent = label;
    previous.disabled = !visibleCards.length || left <= 1;
    next.disabled = !visibleCards.length || maxScroll - left <= 1;
  }

  function scheduleUpdate(remeasure = false) {
    needsMeasure = needsMeasure || remeasure;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (needsMeasure) { needsMeasure = false; measure(); }
      updateRail();
    });
  }

  function scrollRail(left, animate = canAnimate()) {
    const target = clamp(left, 0, maxScroll);
    if (animate) track.scrollTo({ left: target, behavior: 'smooth' });
    else {
      const oldValue = track.style.getPropertyValue('scroll-behavior');
      const oldPriority = track.style.getPropertyPriority('scroll-behavior');
      track.style.setProperty('scroll-behavior', 'auto', 'important');
      track.scrollTo({ left: target, behavior: 'instant' });
      if (oldValue) track.style.setProperty('scroll-behavior', oldValue, oldPriority);
      else track.style.removeProperty('scroll-behavior');
    }
    scheduleUpdate();
  }

  function moveRail(direction) {
    if (dialog.open || !visibleCards.length) return;
    const left = clamp(track.scrollLeft, 0, maxScroll);
    let target;
    if (direction > 0) target = offsets.find(offset => offset > left + 2) ?? maxScroll;
    else target = offsets.slice().reverse().find(offset => offset < left - 2) ?? 0;
    scrollRail(target);
  }

  function applyFilter(filter) {
    if (dialog.open || !['all', 'prime', 'beast'].includes(filter)) return;
    currentFilter = filter;
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.galleryFilter === filter)));
    cards.forEach(card => { card.hidden = filter !== 'all' && card.dataset.gallerySource !== filter; });
    visibleCards = cards.filter(card => !card.hidden);
    // A filter change needs one fresh layout; ordinary rail scrolling only reads scrollLeft.
    measure();
    scrollRail(0, false);
    updateRail();
  }

  function rememberStyles(element, properties) {
    return properties.map(property => [property, element.style.getPropertyValue(property), element.style.getPropertyPriority(property)]);
  }

  function restoreStyles(element, saved) {
    saved.forEach(([property, value, priority]) => {
      if (value) element.style.setProperty(property, value, priority);
      else element.style.removeProperty(property);
    });
  }

  function lockDocument() {
    if (scrollLock) return;
    const body = document.body;
    const scrollbar = Math.max(0, window.innerWidth - root.clientWidth);
    const existingPadding = parseFloat(getComputedStyle(body).paddingRight) || 0;
    scrollLock = {
      x: window.scrollX, y: window.scrollY,
      body: rememberStyles(body, ['position', 'top', 'left', 'right', 'width', 'overflow', 'overflow-x', 'overflow-y', 'padding-right']),
      root: rememberStyles(root, ['overflow', 'overflow-x', 'overflow-y', 'scroll-behavior'])
    };
    root.style.setProperty('overflow', 'hidden');
    body.style.setProperty('position', 'fixed');
    body.style.setProperty('top', `${-scrollLock.y}px`);
    body.style.setProperty('left', `${-scrollLock.x}px`);
    body.style.setProperty('right', '0');
    body.style.setProperty('width', '100%');
    body.style.setProperty('overflow', 'hidden');
    if (scrollbar) body.style.setProperty('padding-right', `${existingPadding + scrollbar}px`);
  }

  function unlockDocument() {
    if (!scrollLock) return;
    const saved = scrollLock;
    scrollLock = null;
    restoreStyles(document.body, saved.body);
    restoreStyles(root, saved.root);
    const oldBehavior = root.style.getPropertyValue('scroll-behavior');
    const oldPriority = root.style.getPropertyPriority('scroll-behavior');
    root.style.setProperty('scroll-behavior', 'auto', 'important');
    window.scrollTo({ left: saved.x, top: saved.y, behavior: 'instant' });
    if (oldBehavior) root.style.setProperty('scroll-behavior', oldBehavior, oldPriority);
    else root.style.removeProperty('scroll-behavior');
    scheduleUpdate(true);
  }

  function stopImageLoad() {
    imageGeneration += 1;
    if (pendingImage) {
      pendingImage.onload = null;
      pendingImage.onerror = null;
      pendingImage.removeAttribute('src');
      pendingImage = null;
    }
  }

  function imageURL(value) {
    if (!value) return null;
    try {
      const url = new URL(value, document.baseURI);
      return ['https:', 'http:', 'file:'].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  }

  function renderFullImage() {
    const card = visibleCards[activeIndex];
    if (!card || !dialog.open) return;
    stopImageLoad();
    const generation = imageGeneration;
    const thumbnail = card.querySelector('img');
    const thumbnailURL = imageURL(thumbnail?.currentSrc || thumbnail?.getAttribute('src'));
    const largeURL = imageURL(card.dataset.galleryLarge);
    fullCaption.textContent = card.dataset.galleryCaption || thumbnail?.alt || 'Gallery image';
    fullCredit.textContent = card.dataset.galleryCredit || '';
    fullPosition.textContent = `${activeIndex + 1} / ${visibleCards.length}`;
    fullImage.alt = thumbnail?.alt || card.dataset.galleryCaption || 'Gallery image';
    fullImage.hidden = !thumbnailURL;
    if (thumbnailURL) fullImage.src = thumbnailURL;
    else fullImage.removeAttribute('src');
    fullImage.setAttribute('aria-busy', 'true');
    imageError.hidden = true;
    imageError.textContent = '';
    modalPrevious.disabled = visibleCards.length < 2;
    modalNext.disabled = visibleCards.length < 2;
    let originURL = null;
    try {
      const candidate = new URL(card.dataset.galleryOrigin || '');
      if (candidate.protocol === 'https:') originURL = candidate.href;
    } catch { /* A missing credit URL is not an image-load failure. */ }
    fullOrigin.hidden = !originURL;
    if (originURL) {
      fullOrigin.href = originURL;
      fullOrigin.target = '_blank';
      fullOrigin.rel = 'noopener noreferrer';
    } else fullOrigin.removeAttribute('href');
    if (!largeURL) {
      fullImage.removeAttribute('aria-busy');
      imageError.textContent = 'The full-size image is not available.';
      imageError.hidden = false;
      return;
    }
    const loader = new Image();
    pendingImage = loader;
    loader.decoding = 'async';
    loader.onload = () => {
      if (generation !== imageGeneration || !dialog.open) return;
      fullImage.src = largeURL;
      fullImage.hidden = false;
      fullImage.removeAttribute('aria-busy');
      imageError.hidden = true;
      pendingImage = null;
    };
    loader.onerror = () => {
      if (generation !== imageGeneration || !dialog.open) return;
      fullImage.removeAttribute('aria-busy');
      imageError.textContent = 'The full-size image could not be loaded. Try another image or open the original source.';
      imageError.hidden = false;
      pendingImage = null;
    };
    loader.src = largeURL;
  }

  function finishClose(restoreFocus = true) {
    stopImageLoad();
    fullImage.removeAttribute('src');
    fullImage.removeAttribute('aria-busy');
    fullImage.hidden = true;
    imageError.hidden = true;
    backdropPressed = false;
    activeIndex = -1;
    unlockDocument();
    const trigger = openingTrigger;
    openingTrigger = null;
    if (restoreFocus && trigger?.isConnected && !trigger.hidden) trigger.focus({ preventScroll: true });
  }

  function closeDialog(restoreFocus = true) {
    if (dialog.open) dialog.close();
    finishClose(restoreFocus);
  }

  function openDialog(card) {
    if (dialog.open) return;
    const index = visibleCards.indexOf(card);
    if (index < 0) return;
    // Native dialog is available in current browsers. Older browsers can still open the image.
    if (typeof dialog.showModal !== 'function') {
      const url = imageURL(card.dataset.galleryLarge);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    openingTrigger = card;
    activeIndex = index;
    lockDocument();
    try { dialog.showModal(); }
    catch { finishClose(); return; }
    renderFullImage();
    closeButton.focus({ preventScroll: true });
  }

  function moveFullImage(direction) {
    if (!dialog.open || visibleCards.length < 2) return;
    activeIndex = (activeIndex + direction + visibleCards.length) % visibleCards.length;
    renderFullImage();
  }

  function outsideDialog(event) {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }

  filters.forEach(button => button.addEventListener('click', () => applyFilter(button.dataset.galleryFilter)));
  cards.forEach(card => card.addEventListener('click', () => openDialog(card)));
  previous.addEventListener('click', () => moveRail(-1));
  next.addEventListener('click', () => moveRail(1));
  track.addEventListener('scroll', () => scheduleUpdate(), { passive: true });
  fullImage.addEventListener('error', () => {
    if (!dialog.open) return;
    fullImage.hidden = true;
    if (pendingImage) return;
    fullImage.removeAttribute('aria-busy');
    imageError.textContent = 'This image could not be loaded. Try another image or open the original source.';
    imageError.hidden = false;
  });
  closeButton.addEventListener('click', () => closeDialog());
  modalPrevious.addEventListener('click', () => moveFullImage(-1));
  modalNext.addEventListener('click', () => moveFullImage(1));
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
  dialog.addEventListener('close', () => { if (!dialog.open) finishClose(); });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !dialog.open) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      moveFullImage(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  dialog.addEventListener('pointerdown', event => { backdropPressed = event.target === dialog && outsideDialog(event); });
  dialog.addEventListener('click', event => {
    if (backdropPressed && event.target === dialog && outsideDialog(event)) closeDialog();
    backdropPressed = false;
  });
  if (typeof ResizeObserver === 'function') {
    const resizeObserver = new ResizeObserver(() => scheduleUpdate(true));
    resizeObserver.observe(track);
    cards.forEach(card => resizeObserver.observe(card));
  } else window.addEventListener('resize', () => scheduleUpdate(true), { passive: true });
  const stopRailMotion = () => { if (!canAnimate()) scrollRail(track.scrollLeft, false); };
  motionPreference.addEventListener?.('change', stopRailMotion);
  if (typeof MutationObserver === 'function') new MutationObserver(stopRailMotion).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  window.addEventListener('pagehide', () => { if (dialog.open || scrollLock) closeDialog(false); });
  const initialFilter = filters.find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.galleryFilter;
  applyFilter(['all', 'prime', 'beast'].includes(initialFilter) ? initialFilter : currentFilter);
})();
