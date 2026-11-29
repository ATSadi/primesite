(() => {
  'use strict';
  const root = document.documentElement;
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const config = window.PRIME_CONFIG || {};
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
  let motion = !reducedMotion.matches;
  try { if (localStorage.getItem('prime-motion') === 'off') motion = false; } catch {}
  root.dataset.motion = motion ? 'on' : 'off';
  root.classList.add('motion-ready');

  // Decorative entrance never traps focus, disables the document or blocks input.
  function finishIntro() {
    clearTimeout(window.primeIntroSafety);
    root.classList.remove('intro-playing');
    try { sessionStorage.setItem('prime-entered', '1'); } catch {}
  }
  if (!motion) finishIntro();
  else if (root.classList.contains('intro-playing')) {
    clearTimeout(window.primeIntroSafety);
    window.primeIntroSafety = setTimeout(finishIntro, 1250);
  }
  $('#replay-intro')?.addEventListener('click', () => {
    if (!motion || reducedMotion.matches) return;
    root.classList.remove('intro-playing');
    requestAnimationFrame(() => {
      root.classList.add('intro-playing');
      clearTimeout(window.primeIntroSafety);
      window.primeIntroSafety = setTimeout(finishIntro, 1300);
    });
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') finishIntro(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finishIntro(); });

  // Menu preserves native anchors, keyboard focus and the page's native scrolling.
  const menuButton = $('.menu-toggle');
  const menu = $('#mobile-nav');
  function closeMenu(restoreFocus = false) {
    menu.hidden = true;
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open navigation');
    if (restoreFocus) menuButton.focus();
  }
  menuButton.addEventListener('click', () => {
    const opening = menu.hidden;
    menu.hidden = !opening;
    menuButton.setAttribute('aria-expanded', String(opening));
    menuButton.setAttribute('aria-label', opening ? 'Close navigation' : 'Open navigation');
  });
  menu.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) closeMenu(true); });
  document.addEventListener('click', event => { if (!menu.hidden && !event.target.closest('.site-header')) closeMenu(); });

  // One scroll source supports touch, wheel, keyboard, scrollbar dragging and anchors.
  // Only transforms/opacity change inside the three prepared hero compositions.
  const thread = $('.hero-thread');
  const stage = $('.hero-stage');
  const scenes = $$('.hero-scene');
  const sceneCopies = scenes.map(scene => $('.hero-copy', scene));
  const bottleStages = scenes.map(scene => $('.bottle-stage', scene));
  const primaryBottles = scenes.map(scene => $('.bottle-main', scene));
  const leftBottles = scenes.map(scene => $('.bottle-left', scene));
  const rightBottles = scenes.map(scene => $('.bottle-right', scene));
  const signatures = scenes.map(scene => $('.scene-signature', scene));
  const slices = scenes.map(scene => $('.scene-slice', scene));
  const ghosts = scenes.map(scene => $('.hero-ghost', scene));
  const sceneButtons = $$('[data-scene-jump]');
  const progressBar = $('.hero-progress span');
  const stickyBuy = $('.mobile-buy-bar');
  let geometry = {top: 0, distance: 1, height: 1, compact: false};
  let target = 0, current = 0, frame = 0, lastFrame = 0, active = -1;
  let inHero = true;
  function measure() {
    if (window.innerWidth >= 801 && !menu.hidden) {
      const wasFocused = menu.contains(document.activeElement);
      closeMenu();
      if (wasFocused) $('.desktop-nav a')?.focus();
    }
    const header = $('.site-header').offsetHeight;
    geometry.top = thread.getBoundingClientRect().top + window.scrollY - header;
    geometry.height = thread.offsetHeight;
    geometry.distance = Math.max(1, geometry.height - stage.offsetHeight);
    geometry.compact = window.innerWidth <= 600;
    onScroll();
  }
  function paint(p) {
    // Hold each finished composition, then make a short, reversible transition.
    // The native scroll position remains the sole source of truth for every input method.
    let x = p < .19 ? 0 : p < .36 ? (p - .19) / .17 : p < .64 ? 1 : p < .81 ? 1 + (p - .64) / .17 : 2;
    if (reducedMotion.matches) x = 0;
    const selected = Math.round(x);
    scenes.forEach((scene, i) => {
      const delta = x - i;
      const linear = clamp(1 - Math.abs(delta));
      const weight = motion ? linear * linear * (3 - 2 * linear) : (selected === i ? 1 : 0);
      scene.style.opacity = String(weight);
      scene.style.visibility = weight < .001 ? 'hidden' : 'visible';
      scene.style.willChange = motion && inHero && weight > .001 ? 'opacity' : 'auto';
      if (weight < .001) return;
      const drift = Math.sin(p * Math.PI * 2) * (geometry.compact ? 5 : 10);
      const copyOpacity = motion ? String(clamp((linear - .45) / .55)) : '1';
      sceneCopies[i].style.opacity = copyOpacity;
      sceneCopies[i].style.transform = motion ? `translate3d(0,${-delta * 24}px,0)` : '';
      signatures[i].style.opacity = copyOpacity;
      signatures[i].style.transform = motion ? `translate3d(0,${delta * 12}px,0)` : '';
      bottleStages[i].style.transform = motion ? `translate3d(${delta * (geometry.compact ? -18 : -42)}px,${Math.abs(delta) * 12}px,0) rotate(${delta * -3}deg)` : '';
      primaryBottles[i].style.transform = motion ? `translate3d(0,${-drift}px,0) rotate(${-11 + delta * 13 + drift * .12}deg)` : '';
      leftBottles[i].style.transform = motion ? `translate3d(${-delta * 13}px,${drift * .65}px,0) rotate(${-25 - delta * 12}deg)` : '';
      rightBottles[i].style.transform = motion ? `translate3d(${delta * 13}px,${drift * -.5}px,0) rotate(${16 + delta * 14}deg)` : '';
      ghosts[i].style.transform = motion ? `translate3d(${delta * -80 + drift}px,0,0)` : '';
      slices[i].style.transform = `translate3d(${motion ? delta * -40 : 0}px,0,0) skewX(${geometry.compact ? -22 : -18}deg)`;
    });
    progressBar.style.transform = `scaleX(${p})`;
    if (selected !== active) {
      active = selected;
      sceneButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === active)));
      scenes.forEach((scene, i) => {
        scene.classList.toggle('is-active', i === active);
        if (i === active) scene.removeAttribute('aria-hidden'); else scene.setAttribute('aria-hidden', 'true');
      });
    }
  }
  function tick(time) {
    frame = 0;
    const elapsed = lastFrame ? Math.min(time - lastFrame, 50) : 16;
    lastFrame = time;
    const mix = motion && inHero ? 1 - Math.exp(-elapsed / 62) : 1;
    current += (target - current) * mix;
    if (Math.abs(target - current) < .0003) current = target;
    paint(current);
    if (current !== target && !document.hidden) frame = requestAnimationFrame(tick);
    else lastFrame = 0;
  }
  function requestPaint() { if (!frame) frame = requestAnimationFrame(tick); }
  function onScroll() {
    target = reducedMotion.matches ? 0 : clamp((window.scrollY - geometry.top) / geometry.distance);
    inHero = window.scrollY >= geometry.top - window.innerHeight && window.scrollY <= geometry.top + geometry.height;
    if (stickyBuy) {
      const visible = geometry.compact && window.scrollY >= geometry.top + geometry.height;
      stickyBuy.classList.toggle('is-visible', visible);
      stickyBuy.inert = !visible;
      stickyBuy.tabIndex = visible ? 0 : -1;
      stickyBuy.setAttribute('aria-hidden', String(!visible));
    }
    requestPaint();
  }
  window.addEventListener('scroll', onScroll, {passive: true});
  window.addEventListener('resize', measure, {passive: true});
  window.addEventListener('pageshow', event => { if (event.persisted) finishIntro(); measure(); current = target; paint(current); });
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(stage);
  document.fonts?.ready.then(measure);
  sceneButtons.forEach(button => button.addEventListener('click', () => {
    const index = Number(button.dataset.sceneJump);
    window.scrollTo({top: geometry.top + geometry.distance * index / 2, behavior: motion ? 'smooth' : 'instant'});
  }));
  const motionButton = $('.motion-toggle');
  function updateMotionControl() {
    root.dataset.motion = motion ? 'on' : 'off';
    motionButton.setAttribute('aria-pressed', String(!motion));
    $('span', motionButton).textContent = motion ? 'MOTION ON' : 'MOTION OFF';
    motionButton.setAttribute('aria-label', motion ? 'Turn decorative motion off' : 'Turn decorative motion on');
    requestPaint();
  }
  motionButton.addEventListener('click', () => {
    motion = !motion;
    try { localStorage.setItem('prime-motion', motion ? 'on' : 'off'); } catch {}
    if (!motion) finishIntro();
    updateMotionControl();
  });
  reducedMotion.addEventListener('change', () => { motion = !reducedMotion.matches; finishIntro(); updateMotionControl(); measure(); });
  updateMotionControl();
  measure();

  // Sale tabs: the complete tab keyboard pattern, without hiding focusable content.
  const tabs = $$('.sale-tabs [role=tab]');
  function activateTab(tab, focus = false) {
    tabs.forEach(item => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
    });
    if (focus) tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('keydown', event => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (i + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      activateTab(tabs[next], true);
    });
  });
  const quickInput = $('#quick-amount');
  const quickOutput = $('#quick-token-output');
  const quickLink = $('#quick-buy');
  const quickPresets = $$('[data-amount]');
  const quickHelp = $('#quick-help');
  const defaultQuickHelp = quickHelp.textContent;
  const quoteEngine = window.PRIME_CHECKOUT;
  let quickQuote = {ok: false};
  const price = Number(config.tokenPriceUSD || .005);
  $('[data-token-price]').textContent = '$' + price.toLocaleString('en-US', {maximumFractionDigits: 8});
  quickHelp.setAttribute('aria-live', 'polite');
  function formatExactDecimal(value) {
    const [whole, fraction] = String(value).split('.');
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction ? '.' + fraction : '');
  }
  function updateQuick() {
    const raw = quickInput.value.trim();
    quickQuote = quoteEngine ? quoteEngine.quote(raw, 'USDC', config) : {ok:false,error:'The calculator is temporarily unavailable. Please reload the page.'};
    quickOutput.textContent = quickQuote.ok ? formatExactDecimal(quickQuote.tokens) : '—';
    quickLink.href = quickQuote.ok ? `buy/?amount=${encodeURIComponent(quickQuote.amount)}&asset=USDC` : 'buy/';
    quickLink.setAttribute('aria-disabled', String(!quickQuote.ok));
    quickInput.setAttribute('aria-invalid', String(!quickQuote.ok));
    quickHelp.textContent = quickQuote.ok ? defaultQuickHelp : quickQuote.error;
    quickPresets.forEach(button => button.setAttribute('aria-pressed', String(quickQuote.ok && Number(button.dataset.amount) === Number(quickQuote.amount))));
  }
  quickLink.addEventListener('click', event => { if (!quickQuote.ok) { event.preventDefault(); quickInput.focus(); } });
  quickInput.addEventListener('input', updateQuick);
  quickPresets.forEach(button => button.addEventListener('click', () => { quickInput.value = button.dataset.amount; updateQuick(); }));
  updateQuick();

  const flavourCards = $$('.flavour-card');
  if (flavourCards.length) {
    const flavourDescriptions = {
      lime: ['LIME WAVE.', 'Signature colour for the $PRIME identity.'],
      blue: ['BLUE CHARGE.', 'A cooler signal for the same crypto attitude.'],
      pink: ['PINK PULSE.', 'A bold accent for a token that stands out.'],
      ice: ['ICE SHIFT.', 'Fresh edge for the next side of $PRIME.']
    };
    flavourCards.forEach(card => card.addEventListener('click', () => {
      flavourCards.forEach(item => { item.classList.toggle('is-selected', item === card); item.setAttribute('aria-pressed', String(item === card)); });
      const description = flavourDescriptions[card.dataset.flavour];
      const flavourColors = {lime:'#d5f82c',blue:'#95def3',pink:'#f4a6ca',ice:'#bedcf4'};
      const energy = $('#energy');
      if (energy) energy.style.setProperty('--flavour-accent', flavourColors[card.dataset.flavour]);
      const caption = $('#flavour-caption');
      if (!caption || !description) return;
      caption.replaceChildren();
      const label = document.createElement('strong'); label.textContent = description[0];
      caption.append(label, document.createTextNode(' ' + description[1]));
    }));
  }

  // SVG hit targets have explicit tap-highlight suppression; explanatory text stays selectable.
  const allocationColors = ['#d7f726','#83d8f3','#f39ac0','#ebe9de','#959c94'];
  const allocations = config.allocations || [{name:'Presale',percent:40},{name:'Liquidity',percent:25},{name:'Ecosystem',percent:20},{name:'Team',percent:10},{name:'Reserve',percent:5}];
  const allocationDescriptions = {
    presale: 'The proposed public presale allocation. Final sale terms, eligibility and distribution timing will be published before launch.',
    liquidity: 'Proposed provision for market liquidity. Venues, deployment timing and any liquidity-lock terms are still to be confirmed.',
    ecosystem: 'Proposed support for long-term project development, creative initiatives and ecosystem activity.',
    team: 'Proposed allocation for contributors and development. Vesting and unlock conditions must be approved and published.',
    reserve: 'A proposed reserve for future project needs. Its custody, release conditions and use require final approval.'
  };
  const totalSupply = Number(config.totalSupply ?? 1000000000);
  const ticker = config.ticker || '$PRIME';
  const total = $('.allocation-total>strong');
  const totalTicker = document.createElement('small');
  totalTicker.textContent = ticker;
  total.replaceChildren(document.createTextNode(totalSupply.toLocaleString('en-US') + ' '), totalTicker);
  $('#token-chart').setAttribute('aria-label', 'Illustrative token allocation: ' + allocations.map(allocation => `${allocation.name} ${allocation.percent}%`).join(', '));
  const allocationList = $('.allocation-list');
  const sectorGroup = $('#token-chart-sectors');
  allocationList.replaceChildren();
  sectorGroup.replaceChildren();
  const sectors = [];
  const rows = [];
  let offset = 0;
  const radius = 166;
  const circumference = Math.PI * 2 * radius;
  allocations.forEach((allocation, i) => {
    const color = allocation.color || allocationColors[i % allocationColors.length];
    const row = document.createElement('button');
    row.className = 'allocation-row';
    row.type = 'button';
    row.dataset.allocation = String(i);
    row.style.setProperty('--allocation-color', color);
    row.style.setProperty('--allocation-width', allocation.percent + '%');
    const dot = document.createElement('i');
    dot.style.setProperty('--allocation-color', color);
    dot.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = allocation.name;
    const proportion = document.createElement('strong');
    proportion.textContent = allocation.percent + '%';
    const plus = document.createElement('span');
    plus.className = 'allocation-plus';
    plus.setAttribute('aria-hidden', 'true');
    row.append(dot, label, proportion, plus);
    row.addEventListener('click', () => selectAllocation(i));
    allocationList.append(row);
    rows.push(row);
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('class', 'chart-sector' + (i === 0 ? ' is-active' : ''));
    circle.setAttribute('cx', '200'); circle.setAttribute('cy', '200'); circle.setAttribute('r', String(radius));
    circle.setAttribute('stroke', color);
    const length = circumference * allocation.percent / 100;
    circle.setAttribute('stroke-dasharray', `${Math.max(0, length - 9)} ${circumference - length + 9}`);
    circle.setAttribute('stroke-dashoffset', String(-offset - 4.5));
    circle.addEventListener('click', () => selectAllocation(i));
    sectorGroup.append(circle); sectors.push(circle); offset += length;
  });
  function selectAllocation(index) {
    rows.forEach((row, i) => { row.classList.toggle('is-active', i === index); row.setAttribute('aria-pressed', String(i === index)); $('.allocation-plus', row).textContent = i === index ? '−' : '+'; });
    sectors.forEach((sector, i) => sector.classList.toggle('is-active', i === index));
    const allocation = allocations[index];
    $('#tokenomics').style.setProperty('--allocation-accent', allocation.color || allocationColors[index % allocationColors.length]);
    $('#chart-label').textContent = allocation.name.toUpperCase();
    $('#chart-percent').replaceChildren(document.createTextNode(String(allocation.percent)));
    const percent = document.createElement('span'); percent.textContent = '%'; $('#chart-percent').append(percent);
    $('#chart-amount').textContent = (totalSupply * allocation.percent / 100).toLocaleString('en-US') + ' ' + ticker;
    $('#allocation-note-label').textContent = allocation.name.toUpperCase() + ' ALLOCATION';
    $('#allocation-note-amount').textContent = $('#chart-amount').textContent;
    $('#allocation-description').textContent = allocation.description || allocationDescriptions[String(allocation.name).toLowerCase()] || 'Proposed allocation. Its purpose, release conditions and use will be confirmed before launch.';
  }
  if (allocations.length) selectAllocation(0);

  // Native disclosures also work without JavaScript; the fallback keeps one phase open.
  const roadmapPhases = $$('.roadmap-phase');
  roadmapPhases.forEach(phase => phase.addEventListener('toggle', () => {
    if (phase.open) roadmapPhases.forEach(other => { if (other !== phase) other.open = false; });
  }));

  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); } });
    }, {threshold:.09, rootMargin:'0px 0px -20px 0px'});
    $$('.reveal,.roadmap-track').forEach(element => revealObserver.observe(element));
  } else $$('.reveal,.roadmap-track').forEach(element => element.classList.add('is-visible'));
  $$('[data-year]').forEach(element => element.textContent = String(new Date().getFullYear()));
})();
