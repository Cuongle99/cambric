(() => {
  'use strict';

  const STORAGE_KEY = 'theme_size_guide_unit';
  const CM_PER_INCH = 2.54;
  const CM_HEADER_RE = /\(\s*cm\s*\)|\[\s*cm\s*\]|\bcm\b/i;
  const INCH_HEADER_RE = /\(\s*in(?:ch(?:es)?)?\s*\)|\[\s*in(?:ch(?:es)?)?\s*\]|\binch(?:es)?\b/i;

  const getStoredUnit = (fallback = 'cm') => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'cm' || saved === 'inch') return saved;
    } catch (_) {}
    return fallback === 'inch' ? 'inch' : 'cm';
  };

  const setStoredUnit = (unit) => {
    try {
      localStorage.setItem(STORAGE_KEY, unit);
    } catch (_) {}
  };

  const normalizeSizeToken = (value) =>
    String(value || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const stripSizePrefix = (value) =>
    normalizeSizeToken(value).replace(/^(?:size|cỡ|kích\s*cỡ|eu|us|uk)\s*[:\-]?\s*/i, '').trim();

  const formatConvertedNumber = (num) => {
    const rounded = Math.round(num * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };

  const convertCellText = (text, fromUnit, toUnit) => {
    if (!text || fromUnit === toUnit) return text;
    const normalized = String(text).replace(/(\d),(\d)/g, '$1.$2');
    const converted = normalized.replace(/\d+(?:\.\d+)?/g, (rawNum) => {
      const val = Number.parseFloat(rawNum);
      if (!Number.isFinite(val)) return rawNum;
      const next = fromUnit === 'cm' ? val / CM_PER_INCH : val * CM_PER_INCH;
      return formatConvertedNumber(next);
    });
    return toUnit === 'inch'
      ? converted.replace(/\bcm\b/gi, 'in')
      : converted.replace(/\b(?:inch|inches|in)\b/gi, 'cm');
  };

  const convertHeaderText = (text, fromUnit, toUnit) => {
    if (!text || fromUnit === toUnit) return text;
    if (toUnit === 'inch') {
      return text
        .replace(/(\(\s*)cm(\s*\))/gi, '$1inch$2')
        .replace(/(\[\s*)cm(\s*\])/gi, '$1inch$2')
        .replace(/\bCM\b/g, 'INCH')
        .replace(/\bcm\b/gi, 'inch');
    }
    return text
      .replace(/(\(\s*)(?:inch|inches|in)(\s*\))/gi, '$1cm$2')
      .replace(/(\[\s*)(?:inch|inches|in)(\s*\])/gi, '$1cm$2')
      .replace(/\b(?:INCH|INCHES)\b/g, 'CM')
      .replace(/\b(?:inch|inches)\b/gi, 'cm');
  };

  const detectHeaderUnit = (text) => {
    const value = String(text || '').trim();
    if (!value) return null;
    if (CM_HEADER_RE.test(value)) return 'cm';
    if (INCH_HEADER_RE.test(value)) return 'inch';
    return null;
  };

  const parseDelimitedLines = (rawText) => {
    if (!rawText) return [];
    const lines = String(rawText).replace(/\r\n?/g, '\n').split('\n');
    const rows = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (!line.replace(/[|\-:+\s]/g, '')) continue;
      let cells;
      if (line.includes('|')) {
        let trimmed = line;
        if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
        if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
        cells = trimmed.split('|').map((c) => c.trim());
      } else if (line.includes('\t')) {
        cells = line.split('\t').map((c) => c.trim());
      } else {
        cells = line.split(',').map((c) => c.trim());
      }
      if (cells.length) rows.push(cells);
    }
    return rows;
  };

  const parseRecommenderRules = (rawRules) => {
    const rows = parseDelimitedLines(rawRules);
    if (!rows.length) return { mode: 'apparel', rules: [] };

    const firstRow = rows[0].map((c) => c.toLowerCase());
    const hasHeader = firstRow.some((cell) =>
      /size|height|weight|foot|chiều|cân|bàn chân|min|max/.test(cell)
    );
    const dataRows = hasHeader ? rows.slice(1) : rows;
    const headerText = firstRow.join(' ');
    const isFootwear =
      /foot|bàn\s*chân|chân|sole/.test(headerText) ||
      (!hasHeader && dataRows[0] && dataRows[0].length <= 4 && !/height|weight/.test(headerText));

    const toNum = (val) => {
      if (val == null || val === '') return NaN;
      const n = Number.parseFloat(String(val).replace(',', '.'));
      return Number.isFinite(n) ? n : NaN;
    };

    const rules = [];
    for (const row of dataRows) {
      const size = (row[0] || '').trim();
      if (!size) continue;
      if (isFootwear) {
        const footMin = toNum(row[1]);
        const footMax = toNum(row[2]);
        if (!Number.isFinite(footMin) || !Number.isFinite(footMax)) continue;
        rules.push({
          size,
          footMin: Math.min(footMin, footMax),
          footMax: Math.max(footMin, footMax),
          note: (row[3] || '').trim()
        });
      } else {
        const heightMin = toNum(row[1]);
        const heightMax = toNum(row[2]);
        const weightMin = toNum(row[3]);
        const weightMax = toNum(row[4]);
        if (![heightMin, heightMax, weightMin, weightMax].every(Number.isFinite)) continue;
        rules.push({
          size,
          heightMin: Math.min(heightMin, heightMax),
          heightMax: Math.max(heightMin, heightMax),
          weightMin: Math.min(weightMin, weightMax),
          weightMax: Math.max(weightMin, weightMax),
          note: (row[5] || '').trim()
        });
      }
    }

    return { mode: isFootwear ? 'footwear' : 'apparel', rules };
  };

  const recommendApparelSize = (rules, heightCm, weightKg) => {
    if (!rules.length) return null;
    const exactMatches = rules.filter(
      (r) =>
        heightCm >= r.heightMin &&
        heightCm <= r.heightMax &&
        weightKg >= r.weightMin &&
        weightKg <= r.weightMax
    );

    if (exactMatches.length === 1) {
      return { primary: exactMatches[0], secondary: null };
    }

    const scoreRule = (rule) => {
      const hSpan = Math.max(1, rule.heightMax - rule.heightMin);
      const wSpan = Math.max(1, rule.weightMax - rule.weightMin);
      const hOut =
        heightCm < rule.heightMin
          ? (rule.heightMin - heightCm) / hSpan
          : heightCm > rule.heightMax
          ? (heightCm - rule.heightMax) / hSpan
          : 0;
      const wOut =
        weightKg < rule.weightMin
          ? (rule.weightMin - weightKg) / wSpan
          : weightKg > rule.weightMax
          ? (weightKg - rule.weightMax) / wSpan
          : 0;
      const hCenterDist = Math.abs(heightCm - (rule.heightMin + rule.heightMax) / 2) / hSpan;
      const wCenterDist = Math.abs(weightKg - (rule.weightMin + rule.weightMax) / 2) / wSpan;
      return hOut * 10 + wOut * 12 + hCenterDist * 0.4 + wCenterDist * 0.6;
    };

    const pool = exactMatches.length > 1 ? exactMatches : rules;
    const ranked = [...pool].sort((a, b) => scoreRule(a) - scoreRule(b));
    const primary = ranked[0];
    const secondary =
      ranked.length > 1 && Math.abs(scoreRule(ranked[1]) - scoreRule(primary)) < 0.35
        ? ranked[1]
        : null;
    return { primary, secondary };
  };

  const recommendFootwearSize = (rules, footCm) => {
    if (!rules.length) return null;
    const exact = rules.find((r) => footCm >= r.footMin && footCm <= r.footMax);
    if (exact) return { primary: exact, secondary: null };

    const sorted = [...rules].sort((a, b) => a.footMin - b.footMin);
    if (footCm < sorted[0].footMin) return { primary: sorted[0], secondary: null };
    if (footCm > sorted[sorted.length - 1].footMax) {
      return { primary: sorted[sorted.length - 1], secondary: null };
    }
    const nextUp = sorted.find((r) => footCm <= r.footMax);
    return { primary: nextUp || sorted[sorted.length - 1], secondary: null };
  };

  const findMatchingSizeOption = (rawSize, options) => {
    if (!rawSize || !options.length) return null;
    const normTarget = normalizeSizeToken(rawSize);
    const exact = options.find((opt) => normalizeSizeToken(opt.value) === normTarget);
    if (exact) return exact;

    const strippedTarget = stripSizePrefix(rawSize);
    if (!strippedTarget) return null;
    const strippedMatches = options.filter((opt) => stripSizePrefix(opt.value) === strippedTarget);
    return strippedMatches.length === 1 ? strippedMatches[0] : null;
  };

  const mountSizeFinder = ({
    formEl,
    resultEl,
    rawRules,
    i18n = {},
    idPrefix = 'sg',
    getUnit = () => 'cm',
    getOptions = () => [],
    onSelectSize = () => {},
    onRecommended = () => {}
  }) => {
    if (!formEl || !resultEl || !rawRules) return null;
    const parsed = parseRecommenderRules(rawRules);
    if (!parsed.rules.length) return null;

    formEl.replaceChildren();
    const fieldsWrap = document.createElement('div');
    fieldsWrap.className = 'sg-finder__fields';

    let heightInput = null;
    let weightInput = null;
    let footInput = null;
    let footLabel = null;
    let updateUnitUI = null;

    if (parsed.mode === 'footwear') {
      const field = document.createElement('div');
      field.className = 'sg-finder__field';
      footLabel = document.createElement('label');
      footLabel.className = 'sg-finder__label';
      footLabel.htmlFor = `SgFoot-${idPrefix}`;
      footInput = document.createElement('input');
      footInput.id = `SgFoot-${idPrefix}`;
      footInput.className = 'sg-finder__input';
      footInput.type = 'number';
      footInput.inputMode = 'decimal';
      footInput.step = '0.1';
      field.append(footLabel, footInput);
      fieldsWrap.append(field);

      updateUnitUI = () => {
        const unit = getUnit();
        const unitLabel = unit === 'inch' ? (i18n.unitInch || 'inch') : (i18n.unitCm || 'cm');
        footLabel.textContent = (i18n.finderFootLabel || 'Foot length (__UNIT__)').replace('__UNIT__', unitLabel);
        footInput.placeholder = unit === 'inch' ? '10.0' : (i18n.finderFootPlaceholder || '25.5');
      };
      updateUnitUI();
    } else {
      const hField = document.createElement('div');
      hField.className = 'sg-finder__field';
      const hLabel = document.createElement('label');
      hLabel.className = 'sg-finder__label';
      hLabel.htmlFor = `SgHeight-${idPrefix}`;
      hLabel.textContent = i18n.finderHeightLabel || 'Height (cm)';
      heightInput = document.createElement('input');
      heightInput.id = `SgHeight-${idPrefix}`;
      heightInput.className = 'sg-finder__input';
      heightInput.type = 'number';
      heightInput.inputMode = 'decimal';
      heightInput.min = '40';
      heightInput.max = '230';
      heightInput.step = '1';
      heightInput.placeholder = i18n.finderHeightPlaceholder || '170';
      hField.append(hLabel, heightInput);

      const wField = document.createElement('div');
      wField.className = 'sg-finder__field';
      const wLabel = document.createElement('label');
      wLabel.className = 'sg-finder__label';
      wLabel.htmlFor = `SgWeight-${idPrefix}`;
      wLabel.textContent = i18n.finderWeightLabel || 'Weight (kg)';
      weightInput = document.createElement('input');
      weightInput.id = `SgWeight-${idPrefix}`;
      weightInput.className = 'sg-finder__input';
      weightInput.type = 'number';
      weightInput.inputMode = 'decimal';
      weightInput.min = '2';
      weightInput.max = '200';
      weightInput.step = '0.5';
      weightInput.placeholder = i18n.finderWeightPlaceholder || '64';
      wField.append(wLabel, weightInput);

      fieldsWrap.append(hField, wField);
    }

    const actions = document.createElement('div');
    actions.className = 'sg-finder__actions';

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'sg-finder__submit';
    submitBtn.textContent = i18n.finderSubmit || 'Recommend size';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'sg-finder__reset';
    resetBtn.textContent = i18n.finderReset || 'Reset';

    actions.append(submitBtn, resetBtn);
    formEl.append(fieldsWrap, actions);

    const showError = (message) => {
      resultEl.hidden = false;
      resultEl.className = 'sg-finder__result sg-finder__result--error';
      resultEl.textContent = message;
    };

    const renderRecommendation = (recommendation) => {
      if (!recommendation?.primary) return;
      const { primary, secondary } = recommendation;
      onRecommended(primary.size);

      const options = getOptions();
      const match = findMatchingSizeOption(primary.size, options);

      resultEl.hidden = false;
      resultEl.className = 'sg-finder__result';
      resultEl.replaceChildren();

      const head = document.createElement('div');
      head.className = 'sg-finder__result-head';

      const headline = document.createElement('div');
      const prefix = document.createElement('span');
      prefix.textContent = i18n.finderResultPrefix || 'Recommended size:';
      const badge = document.createElement('strong');
      badge.className = 'sg-finder__size-badge';
      badge.textContent = primary.size;
      headline.append(prefix, badge);
      head.append(headline);

      if (match) {
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'sg-finder__apply';
        applyBtn.textContent = (i18n.finderApply || 'Select size __SIZE__').replace('__SIZE__', match.value);
        applyBtn.addEventListener('click', () => onSelectSize(match.value));
        head.append(applyBtn);
      }

      resultEl.append(head);

      const notes = [];
      if (primary.note) notes.push(primary.note);
      if (secondary) {
        notes.push(
          (i18n.finderBetween || 'Between __PRIMARY__ and __SECONDARY__.')
            .replace('__PRIMARY__', primary.size)
            .replace('__SECONDARY__', secondary.size)
        );
      }
      if (match) {
        notes.push(match.available ? (i18n.finderInStock || 'In stock') : (i18n.finderSoldOut || 'Currently sold out'));
      }

      if (notes.length) {
        const meta = document.createElement('p');
        meta.className = 'sg-finder__meta';
        meta.textContent = notes.join(' · ');
        resultEl.append(meta);
      }
    };

    const calculate = () => {
      const unit = getUnit();
      if (parsed.mode === 'footwear') {
        const rawVal = Number.parseFloat(String(footInput.value || '').replace(',', '.'));
        const minAllowed = unit === 'inch' ? 2.8 : 7;
        const maxAllowed = unit === 'inch' ? 14 : 35;
        if (!Number.isFinite(rawVal) || rawVal < minAllowed || rawVal > maxAllowed) {
          const unitLabel = unit === 'inch' ? (i18n.unitInch || 'inch') : (i18n.unitCm || 'cm');
          showError(
            (i18n.finderInvalidFoot || 'Please enter a valid foot length (__MIN__–__MAX__ __UNIT__).')
              .replace('__MIN__', String(minAllowed))
              .replace('__MAX__', String(maxAllowed))
              .replace('__UNIT__', unitLabel)
          );
          return;
        }
        const footCm = unit === 'inch' ? rawVal * CM_PER_INCH : rawVal;
        renderRecommendation(recommendFootwearSize(parsed.rules, footCm));
      } else {
        const h = Number.parseFloat(String(heightInput.value || '').replace(',', '.'));
        const w = Number.parseFloat(String(weightInput.value || '').replace(',', '.'));
        if (!Number.isFinite(h) || h < 40 || h > 230 || !Number.isFinite(w) || w < 2 || w > 200) {
          showError(i18n.finderInvalidApparel || 'Please enter a valid height (40–230 cm) and weight (2–200 kg).');
          return;
        }
        renderRecommendation(recommendApparelSize(parsed.rules, h, w));
      }
    };

    submitBtn.addEventListener('click', calculate);
    [heightInput, weightInput, footInput].filter(Boolean).forEach((input) => {
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          calculate();
        }
      });
    });

    resetBtn.addEventListener('click', () => {
      if (heightInput) heightInput.value = '';
      if (weightInput) weightInput.value = '';
      if (footInput) footInput.value = '';
      resultEl.hidden = true;
      resultEl.replaceChildren();
      onRecommended('');
    });

    return { updateUnitUI };
  };

  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(', ');

  class SizeGuideModal extends HTMLElement {
    connectedCallback() {
      this.sectionId = this.dataset.sectionId || '';
      this.dialog = this.querySelector('[data-sg-dialog]');
      this.panel = this.querySelector('[data-sg-panel]');
      this.tableHost = this.querySelector('[data-sg-table-host]');
      this.unitGroup = this.querySelector('[data-sg-unit-group]');
      this.liveNode = this.querySelector('[data-sg-live]');
      this.finderForm = this.querySelector('[data-sg-finder-form]');
      this.finderResult = this.querySelector('[data-sg-finder-result]');
      this.i18n = this.readJson('[data-sg-i18n]', {});
      this.rawRules = this.readJson('[data-sg-rules]', '');
      this.unit = getStoredUnit(this.dataset.defaultUnit || 'cm');
      this.opener = null;
      this.isClosing = false;
      this.recommendedSize = '';
      this.convertibleCols = [];

      if (!this.dialog || !this.panel) return;

      this.setupTabs();
      this.setupTable();
      this.setupUnitSwitch();
      this.setupFinder();
      this.bindEvents();
      this.applyUnit(this.unit, { persist: false });
      this.syncVariantRows();
    }

    disconnectedCallback() {
      document.removeEventListener('click', this.onDocumentClick);
      this.productInfo?.removeEventListener('product:variant-change', this.onVariantChange);
      this.resizeObserver?.disconnect();
      if (this.dialog?.open) this.unlockScroll();
    }

    readJson(selector, fallback) {
      const node = this.querySelector(selector);
      if (!node) return fallback;
      try {
        return JSON.parse(node.textContent || '');
      } catch (_) {
        return fallback;
      }
    }

    get productInfo() {
      return (
        this.closest('product-info, [data-quick-view-root]') ||
        (this.sectionId
          ? document.querySelector(`product-info[data-section-id="${CSS.escape(this.sectionId)}"], [data-quick-view-root][data-section-id="${CSS.escape(this.sectionId)}"]`)
          : null)
      );
    }

    bindEvents() {
      this.onDocumentClick = (event) => {
        const trigger = event.target.closest('[data-size-guide-open]');
        if (!trigger) return;
        const targetId = trigger.getAttribute('data-size-guide-open');
        if (this.sectionId && targetId !== this.sectionId) return;
        if (!this.sectionId && !this.contains(trigger) && trigger.closest('.pdp') !== this.closest('.pdp')) return;
        event.preventDefault();
        this.open(trigger);
      };
      document.addEventListener('click', this.onDocumentClick);

      this.onVariantChange = () => this.syncVariantRows();
      this.productInfo?.addEventListener('product:variant-change', this.onVariantChange);

      this.querySelectorAll('[data-sg-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });

      this.dialog.addEventListener('click', (event) => {
        if (event.target === this.dialog) this.close();
      });

      this.dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        this.close();
      });

      this.dialog.addEventListener('keydown', (event) => this.onKeydown(event));

      this.dialog.addEventListener('close', () => {
        this.dialog.removeAttribute('scroll-lock');
        this.dialog.classList.remove('is-open');
        this.unlockScroll();
        this.isClosing = false;
        const opener = this.opener;
        this.opener = null;
        if (opener?.isConnected) {
          opener.focus({ preventScroll: true });
        }
      });

      this.tableHost?.addEventListener('scroll', () => this.updateTableScrollShadows(), { passive: true });
      if ('ResizeObserver' in window && this.tableHost) {
        this.resizeObserver = new ResizeObserver(() => this.updateTableScrollShadows());
        this.resizeObserver.observe(this.tableHost);
      }
    }

    lockScroll() {
      const quickAddOpen = Boolean(document.querySelector('quick-add-modal[open], quick-add-modal:not([hidden])'));
      if (!quickAddOpen) {
        this.prevHtmlOverflow = document.documentElement.style.overflow;
        this.prevBodyOverflow = document.body.style.overflow;
      }
      document.documentElement.classList.add('sg-scroll-locked');
      document.body.classList.add('sg-scroll-locked');
    }

    unlockScroll() {
      document.documentElement.classList.remove('sg-scroll-locked');
      document.body.classList.remove('sg-scroll-locked');
      if (this.prevHtmlOverflow !== undefined) {
        document.documentElement.style.overflow = this.prevHtmlOverflow;
        delete this.prevHtmlOverflow;
      }
      if (this.prevBodyOverflow !== undefined) {
        document.body.style.overflow = this.prevBodyOverflow;
        delete this.prevBodyOverflow;
      }
    }

    open(trigger = null) {
      if (this.dialog.open || this.isClosing) return;
      this.opener = trigger || document.activeElement;
      this.unit = getStoredUnit(this.dataset.defaultUnit || 'cm');
      this.applyUnit(this.unit, { persist: false });
      this.syncVariantRows();

      this.dialog.setAttribute('scroll-lock', '');
      this.lockScroll();

      if (typeof this.dialog.showModal === 'function') {
        this.dialog.showModal();
      } else {
        this.dialog.setAttribute('open', '');
      }

      requestAnimationFrame(() => {
        this.dialog.classList.add('is-open');
        this.updateTableScrollShadows();
        const closeBtn = this.querySelector('[data-sg-close]');
        (closeBtn || this.panel).focus({ preventScroll: true });
      });
    }

    close() {
      if (!this.dialog.open || this.isClosing) return;
      this.isClosing = true;
      this.dialog.classList.remove('is-open');

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        this.finishClose();
        return;
      }

      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        this.panel.removeEventListener('transitionend', onEnd);
        clearTimeout(timer);
        this.finishClose();
      };
      const onEnd = (event) => {
        if (event.target === this.panel) done();
      };
      this.panel.addEventListener('transitionend', onEnd);
      const timer = setTimeout(done, 340);
    }

    finishClose() {
      if (typeof this.dialog.close === 'function') {
        this.dialog.close();
      } else {
        this.dialog.removeAttribute('open');
        this.dialog.dispatchEvent(new Event('close'));
      }
    }

    getFocusableElements() {
      return [...this.panel.querySelectorAll(FOCUSABLE_SELECTOR)].filter((el) => {
        if (el.closest('[hidden]')) return false;
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
      });
    }

    onKeydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.close();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = this.getFocusableElements();
      if (!focusable.length) {
        event.preventDefault();
        this.panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === this.panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    setupTabs() {
      const tablist = this.querySelector('[data-sg-tablist]');
      if (!tablist) return;
      const tabs = [...tablist.querySelectorAll('[data-sg-tab]')];
      const panels = [...this.querySelectorAll('[data-sg-tabpanel]')];

      const activateTab = (tab, moveFocus = false) => {
        const target = tab.dataset.sgTab;
        tabs.forEach((t) => {
          const isMatch = t === tab;
          t.classList.toggle('is-active', isMatch);
          t.setAttribute('aria-selected', String(isMatch));
          t.tabIndex = isMatch ? 0 : -1;
        });
        panels.forEach((p) => {
          p.hidden = p.dataset.sgTabpanel !== target;
        });
        if (target === 'chart') {
          requestAnimationFrame(() => this.updateTableScrollShadows());
        }
        if (moveFocus) tab.focus();
      };

      tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => activateTab(tab));
        tab.addEventListener('keydown', (event) => {
          let nextIdx = -1;
          if (event.key === 'ArrowRight') nextIdx = (index + 1) % tabs.length;
          else if (event.key === 'ArrowLeft') nextIdx = (index - 1 + tabs.length) % tabs.length;
          else if (event.key === 'Home') nextIdx = 0;
          else if (event.key === 'End') nextIdx = tabs.length - 1;
          if (nextIdx >= 0) {
            event.preventDefault();
            activateTab(tabs[nextIdx], true);
          }
        });
      });

      this.activateTabByName = (name) => {
        const target = tabs.find((t) => t.dataset.sgTab === name);
        if (target) activateTab(target);
      };
    }

    setupTable() {
      const table = this.tableHost?.querySelector('table');
      if (!table || !table.rows.length) return;
      this.table = table;

      const headerRow = table.tHead?.rows[0] || table.rows[0];
      if (!table.tHead && headerRow) {
        headerRow.classList.add('sg-table__header-row');
      }

      this.convertibleCols = [];
      [...headerRow.cells].forEach((cell, idx) => {
        const baseUnit = detectHeaderUnit(cell.textContent);
        if (baseUnit) {
          cell.dataset.sgBaseHeader = cell.textContent;
          cell.dataset.sgBaseUnit = baseUnit;
          this.convertibleCols.push({ index: idx, baseUnit });
        }
      });

      const bodyRows = table.tHead
        ? [...table.tBodies].flatMap((tb) => [...tb.rows])
        : [...table.rows].slice(1);
      this.bodyRows = bodyRows;

      bodyRows.forEach((row) => {
        this.convertibleCols.forEach(({ index, baseUnit }) => {
          const cell = row.cells[index];
          if (!cell) return;
          cell.dataset.sgBaseValue = cell.textContent.trim();
          cell.dataset.sgBaseUnit = baseUnit;
        });

        const firstCell = row.cells[0];
        if (firstCell) {
          const rawSize = firstCell.textContent.trim();
          if (rawSize) {
            row.dataset.sgRawSize = rawSize;
          }
        }
      });

      if (this.unitGroup) {
        this.unitGroup.hidden = this.convertibleCols.length === 0;
      }
    }

    setupUnitSwitch() {
      if (!this.unitGroup) return;
      this.unitGroup.querySelectorAll('[data-sg-unit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextUnit = btn.dataset.sgUnit === 'inch' ? 'inch' : 'cm';
          this.applyUnit(nextUnit, { persist: true });
        });
      });
    }

    applyUnit(targetUnit, { persist = true } = {}) {
      this.unit = targetUnit === 'inch' ? 'inch' : 'cm';
      if (persist) setStoredUnit(this.unit);

      this.unitGroup?.querySelectorAll('[data-sg-unit]').forEach((btn) => {
        const active = btn.dataset.sgUnit === this.unit;
        btn.setAttribute('aria-pressed', String(active));
      });

      if (this.table && this.convertibleCols.length) {
        const headerRow = this.table.tHead?.rows[0] || this.table.rows[0];
        this.convertibleCols.forEach(({ index, baseUnit }) => {
          const hCell = headerRow?.cells[index];
          if (hCell && hCell.dataset.sgBaseHeader) {
            hCell.textContent = convertHeaderText(hCell.dataset.sgBaseHeader, baseUnit, this.unit);
          }
        });

        (this.bodyRows || []).forEach((row) => {
          this.convertibleCols.forEach(({ index, baseUnit }) => {
            const cell = row.cells[index];
            if (!cell || cell.dataset.sgBaseValue == null) return;
            cell.textContent = convertCellText(cell.dataset.sgBaseValue, baseUnit, this.unit);
          });
        });
      }

      this.updateFinderUnitUI?.();
      requestAnimationFrame(() => this.updateTableScrollShadows());
    }

    updateTableScrollShadows() {
      if (!this.tableHost) return;
      const canScrollLeft = this.tableHost.scrollLeft > 2;
      const canScrollRight =
        this.tableHost.scrollLeft + this.tableHost.clientWidth < this.tableHost.scrollWidth - 2;
      this.tableHost.classList.toggle('has-scroll-left', canScrollLeft);
      this.tableHost.classList.toggle('has-scroll-right', canScrollRight);
    }

    getProductSizeOptions() {
      const container = this.productInfo;
      if (!container) return [];
      const sizeFieldset = container.querySelector('[data-option-kind="size"]');
      if (!sizeFieldset) return [];
      return [...sizeFieldset.querySelectorAll('input[data-option-value-id]')].map((input) => ({
        input,
        value: input.value,
        checked: input.checked,
        available: input.dataset.unavailable !== 'true'
      }));
    }

    findMatchingOption(rawSize, options) {
      return findMatchingSizeOption(rawSize, options);
    }

    syncVariantRows() {
      if (!this.bodyRows?.length) return;
      const options = this.getProductSizeOptions();

      this.bodyRows.forEach((row) => {
        const firstCell = row.cells[0];
        const rawSize = row.dataset.sgRawSize;
        if (!firstCell || !rawSize) return;

        const match = this.findMatchingOption(rawSize, options);
        row.classList.toggle('is-recommended', Boolean(this.recommendedSize && normalizeSizeToken(rawSize) === normalizeSizeToken(this.recommendedSize)));

        if (!match) {
          row.removeAttribute('data-sg-size-row');
          row.classList.remove('is-current', 'is-unavailable');
          return;
        }

        row.dataset.sgSizeRow = match.value;
        row.classList.toggle('is-current', match.checked);
        row.classList.toggle('is-unavailable', !match.available);

        if (!firstCell.querySelector('[data-sg-select-btn]')) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sg-size-btn';
          btn.dataset.sgSelectBtn = match.value;
          btn.textContent = rawSize;
          firstCell.replaceChildren(btn);

          btn.addEventListener('click', (event) => {
            event.stopPropagation();
            this.selectSizeVariant(match.value);
          });

          if (!row.dataset.sgClickBound) {
            row.dataset.sgClickBound = 'true';
            row.addEventListener('click', () => {
              if (window.getSelection?.()?.toString()) return;
              const currentTarget = row.dataset.sgSizeRow;
              if (currentTarget) this.selectSizeVariant(currentTarget);
            });
          }
        }

        const btn = firstCell.querySelector('[data-sg-select-btn]');
        if (btn) {
          btn.dataset.sgSelectBtn = match.value;
          btn.setAttribute(
            'aria-label',
            (this.i18n.selectSize || 'Select size __SIZE__').replace('__SIZE__', match.value)
          );
        }

        let badge = firstCell.querySelector('.sg-row-badge');
        if (!match.available) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'sg-row-badge sg-row-badge--soldout';
            firstCell.append(badge);
          }
          badge.className = 'sg-row-badge sg-row-badge--soldout';
          badge.textContent = this.i18n.soldOutSize || 'Sold out';
        } else if (match.checked) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'sg-row-badge';
            firstCell.append(badge);
          }
          badge.className = 'sg-row-badge';
          badge.textContent = this.i18n.selectedSize || 'Selected';
        } else if (badge) {
          badge.remove();
        }
      });
    }

    selectSizeVariant(sizeValue) {
      const options = this.getProductSizeOptions();
      const match = this.findMatchingOption(sizeValue, options);
      if (!match) return;

      if (!match.input.checked) {
        match.input.checked = true;
        match.input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      this.syncVariantRows();

      const msg = (
        match.available
          ? this.i18n.variantSelected || 'Size __SIZE__ selected.'
          : this.i18n.variantUnavailable || 'Size __SIZE__ is currently unavailable.'
      ).replace('__SIZE__', match.value);
      if (this.liveNode) this.liveNode.textContent = msg;

      if (match.available) {
        setTimeout(() => this.close(), 120);
      }
    }

    setupFinder() {
      const api = mountSizeFinder({
        formEl: this.finderForm,
        resultEl: this.finderResult,
        rawRules: this.rawRules,
        i18n: this.i18n,
        idPrefix: this.sectionId || 'pdp',
        getUnit: () => this.unit,
        getOptions: () => this.getProductSizeOptions(),
        onSelectSize: (sizeVal) => this.selectSizeVariant(sizeVal),
        onRecommended: (sizeVal) => {
          this.recommendedSize = sizeVal;
          this.syncVariantRows();
        }
      });
      if (api?.updateUnitUI) {
        this.updateFinderUnitUI = api.updateUnitUI;
      }
    }
  }

  if (!customElements.get('size-guide-modal')) {
    customElements.define('size-guide-modal', SizeGuideModal);
  }

  window.ThemeSizeGuide = {
    parseDelimitedLines,
    parseRecommenderRules,
    recommendApparelSize,
    recommendFootwearSize,
    findMatchingSizeOption,
    mountSizeFinder,
    convertCellText,
    convertHeaderText,
    detectHeaderUnit,
    getStoredUnit,
    setStoredUnit
  };
})();
