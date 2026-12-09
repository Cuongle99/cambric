/**
 * FAQ Section & Help Center Controller
 * Smoothly animates <details> open/close transitions, provides instant search and
 * category filtering, supports Expand/Collapse all and #hash deep-linking,
 * wraps RTE tables for keyboard scrolling, and handles Theme Editor events.
 */
if (!customElements.get('faq-section')) {
  class FaqSection extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;

      this.events = new AbortController();
      const { signal } = this.events;

      this.allowMultiple = this.dataset.allowMultiple !== 'false';
      this.animations = new WeakMap();
      this.duration = 260;
      this.easing = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
      this.activeCategory = 'all';
      this.searchQuery = '';
      this.isDesignMode = Boolean(window.Shopify && window.Shopify.designMode);

      this.searchInput = this.querySelector('[data-faq-search]');
      this.searchClearBtn = this.querySelector('[data-faq-search-clear]');
      this.statusEl = this.querySelector('[data-faq-status]');
      this.toggleAllBtn = this.querySelector('[data-faq-toggle-all]');
      this.listEl = this.querySelector('[data-faq-list]');
      this.emptyEl = this.querySelector('[data-faq-empty]');
      this.resetBtn = this.querySelector('[data-faq-reset]');
      this.mainEl = this.querySelector('.faq-section__main');
      this.groups = Array.from(this.querySelectorAll('[data-faq-group]'));
      this.buildCategoryNavigation();
      this.categoryButtons = Array.from(this.querySelectorAll('[data-faq-category-btn]'));

      this.items = Array.from(this.querySelectorAll('[data-faq-item][data-faq-valid="true"]')).map((element) => {
        const questionText = element.querySelector('.faq-section__question')?.textContent || '';
        const answerText = element.querySelector('[data-faq-answer]')?.textContent || '';
        const groupEl = element.closest('[data-faq-group]');
        const categoryTitle = groupEl?.dataset.faqCategoryTitle || '';

        return {
          element,
          groupId: groupEl?.dataset.faqGroup || 'general',
          searchText: this.normalizeText(`${questionText} ${answerText} ${categoryTitle}`)
        };
      });

      this.wrapResponsiveTables();
      this.bindAccordionBehavior(signal);
      this.bindSearchAndFilters(signal);
      this.bindDeepLinks(signal);
      this.bindEditorLifecycle(signal);

      this.syncToggleAllState();
      this.handleHashNavigation();
    }

    disconnectedCallback() {
      this.events?.abort();
      this.initialized = false;
    }

    prefersReducedMotion() {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    normalizeText(value) {
      return (value || '')
        .toString()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    }

    buildCategoryNavigation() {
      const placeholder = this.querySelector('[data-faq-category-links]');
      if (!placeholder) return;

      const buttons = this.groups.map((group) => {
        const button = document.createElement('button');
        const label = document.createElement('span');
        const count = document.createElement('span');
        const groupId = group.dataset.faqGroup;

        button.type = 'button';
        button.className = 'faq-section__nav-btn';
        button.dataset.faqCategoryBtn = '';
        button.dataset.faqTarget = groupId;
        button.setAttribute('aria-pressed', 'false');
        label.className = 'faq-section__nav-label';
        label.textContent = group.dataset.faqCategoryTitle || '';
        count.className = 'faq-section__nav-count';
        count.dataset.faqNavCount = groupId;
        count.textContent = String(group.querySelectorAll('[data-faq-item][data-faq-valid="true"]').length);
        button.append(label, count);
        return button;
      });

      placeholder.replaceWith(...buttons);
    }

    bindAccordionBehavior(signal) {
      this.items.forEach(({ element: item }) => {
        const summary = item.querySelector('.faq-section__summary');
        const panel = item.querySelector('.faq-section__panel');
        if (!summary || !panel) return;

        summary.addEventListener(
          'click',
          (event) => {
            if (this.prefersReducedMotion()) {
              if (!this.allowMultiple && !item.open) {
                this.closeSiblings(item, true);
              }
              requestAnimationFrame(() => this.syncToggleAllState());
              return;
            }

            event.preventDefault();

            if (item.dataset.closing === 'true' || !item.open) {
              this.openItem(item);
            } else {
              this.closeItem(item);
            }
          },
          { signal }
        );
      });
    }

    bindSearchAndFilters(signal) {
      if (this.searchInput) {
        this.searchInput.addEventListener(
          'input',
          () => {
            this.searchQuery = this.searchInput.value;
            this.updateClearButton();
            this.applyFilters();
          },
          { signal }
        );
      }

      if (this.searchClearBtn && this.searchInput) {
        this.searchClearBtn.addEventListener(
          'click',
          () => {
            this.searchInput.value = '';
            this.searchQuery = '';
            this.updateClearButton();
            this.applyFilters();
            this.searchInput.focus();
          },
          { signal }
        );
      }

      this.categoryButtons.forEach((btn) => {
        btn.addEventListener(
          'click',
          () => {
            const target = btn.dataset.faqTarget || 'all';
            this.selectCategory(target, { scroll: true });
          },
          { signal }
        );
      });

      if (this.toggleAllBtn && this.allowMultiple) {
        this.toggleAllBtn.addEventListener(
          'click',
          () => {
            const visibleItems = this.getVisibleItems();
            if (visibleItems.length === 0) return;

            const shouldOpen = !visibleItems.every((item) => item.open && item.dataset.closing !== 'true');
            const instant = this.prefersReducedMotion();

            visibleItems.forEach((item) => {
              if (shouldOpen) {
                if (!item.open || item.dataset.closing === 'true') {
                  if (instant) {
                    item.open = true;
                  } else {
                    this.openItem(item, true);
                  }
                }
              } else if (item.open) {
                if (instant) {
                  item.open = false;
                } else {
                  this.closeItem(item);
                }
              }
            });

            this.syncToggleAllState(shouldOpen);
          },
          { signal }
        );
      }

      if (this.resetBtn) {
        this.resetBtn.addEventListener(
          'click',
          () => {
            this.resetFilters();
            if (this.searchInput) {
              this.searchInput.focus();
            }
          },
          { signal }
        );
      }
    }

    bindDeepLinks(signal) {
      window.addEventListener(
        'hashchange',
        () => {
          this.handleHashNavigation();
        },
        { signal }
      );
    }

    handleHashNavigation() {
      const rawHash = window.location.hash ? window.location.hash.slice(1) : '';
      if (!rawHash) return;

      let decodedId = rawHash;
      try {
        decodedId = decodeURIComponent(rawHash);
      } catch (_) {
        decodedId = rawHash;
      }

      const target = document.getElementById(decodedId);
      if (!target || !this.contains(target)) return;

      const isItem = target.hasAttribute('data-faq-item');
      const isGroup = target.hasAttribute('data-faq-group');
      if (!isItem && !isGroup) return;

      if (target.hidden || this.searchQuery.trim() !== '' || this.activeCategory !== 'all') {
        this.resetFilters({ keepScroll: true });
      }

      if (isItem) {
        if (this.prefersReducedMotion()) {
          this.closeSiblings(target, true);
          target.open = true;
        } else {
          this.openItem(target);
        }
      }

      requestAnimationFrame(() => {
        target.scrollIntoView({
          behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
          block: isItem ? 'center' : 'start'
        });
      });
    }

    resetFilters({ keepScroll = false } = {}) {
      if (this.searchInput) {
        this.searchInput.value = '';
      }
      this.searchQuery = '';
      this.updateClearButton();
      this.selectCategory('all', { scroll: !keepScroll });
    }

    updateClearButton() {
      if (!this.searchClearBtn || !this.searchInput) return;
      this.searchClearBtn.hidden = this.searchInput.value.length === 0;
    }

    selectCategory(targetId, { scroll = false } = {}) {
      this.activeCategory = targetId || 'all';

      this.categoryButtons.forEach((btn) => {
        const isSelected = (btn.dataset.faqTarget || 'all') === this.activeCategory;
        btn.classList.toggle('is-active', isSelected);
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });

      this.applyFilters();

      if (scroll && this.mainEl) {
        const rect = this.mainEl.getBoundingClientRect();
        const headerOffset =
          Number.parseFloat(getComputedStyle(this).getPropertyValue('--faq-header-offset')) || 88;
        if (rect.top < headerOffset || rect.top > window.innerHeight * 0.75) {
          this.mainEl.scrollIntoView({
            behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start'
          });
        }
      }
    }

    applyFilters() {
      const normalizedQuery = this.normalizeText(this.searchQuery);
      const tokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];
      const hasSearch = tokens.length > 0;

      let totalVisible = 0;
      let totalSearchMatches = 0;
      const groupMatchCounts = new Map();

      this.items.forEach((item) => {
        const matchesSearch = !hasSearch || tokens.every((token) => item.searchText.includes(token));
        if (matchesSearch) {
          totalSearchMatches += 1;
          groupMatchCounts.set(item.groupId, (groupMatchCounts.get(item.groupId) || 0) + 1);
        }

        const matchesCategory = this.activeCategory === 'all' || item.groupId === this.activeCategory;
        const isVisible = matchesSearch && matchesCategory;
        item.element.hidden = !isVisible;
        if (isVisible) {
          totalVisible += 1;
        }
      });

      this.groups.forEach((groupEl) => {
        const groupId = groupEl.dataset.faqGroup || 'general';
        const matchesCategory = this.activeCategory === 'all' || groupId === this.activeCategory;
        const hasVisibleChild = Boolean(groupEl.querySelector('[data-faq-item]:not([hidden])'));
        const hasDesignModePlaceholder =
          this.isDesignMode && !hasSearch && matchesCategory && groupEl.querySelector('.faq-section__editor-notice');

        groupEl.hidden = !(hasVisibleChild || hasDesignModePlaceholder);
      });

      this.categoryButtons.forEach((btn) => {
        const target = btn.dataset.faqTarget || 'all';
        const countEl = btn.querySelector('[data-faq-nav-count]');
        if (!countEl) return;
        const count = target === 'all' ? totalSearchMatches : groupMatchCounts.get(target) || 0;
        countEl.textContent = String(count);
      });

      if (this.listEl) {
        const showEmptyDesignState = this.isDesignMode && this.items.length === 0;
        this.listEl.hidden = totalVisible === 0 && !showEmptyDesignState;
      }

      if (this.emptyEl) {
        this.emptyEl.hidden = !(totalVisible === 0 && this.items.length > 0);
      }

      this.updateStatusText(totalVisible, hasSearch);
      this.syncToggleAllState();

      if (window.ThemeAnimations && typeof window.ThemeAnimations.refresh === 'function') {
        window.ThemeAnimations.refresh();
      }
    }

    updateStatusText(count, hasSearch) {
      if (!this.statusEl) return;

      if (hasSearch) {
        const one = this.dataset.searchCountOne || '1 result found';
        const other = this.dataset.searchCountOther || '__COUNT__ results found';
        this.statusEl.textContent = count === 1 ? one : other.replace('__COUNT__', String(count));
      } else {
        const one = this.dataset.countOne || '1 question';
        const other = this.dataset.countOther || '__COUNT__ questions';
        this.statusEl.textContent = count === 1 ? one : other.replace('__COUNT__', String(count));
      }
    }

    getVisibleItems() {
      return this.items.map((item) => item.element).filter((el) => !el.hidden);
    }

    syncToggleAllState(forcedState) {
      if (!this.toggleAllBtn) return;

      const visibleItems = this.getVisibleItems();
      this.toggleAllBtn.hidden = visibleItems.length <= 1;

      const allOpen =
        typeof forcedState === 'boolean'
          ? forcedState
          : visibleItems.length > 0 && visibleItems.every((item) => item.open && item.dataset.closing !== 'true');

      this.toggleAllBtn.setAttribute('aria-expanded', allOpen ? 'true' : 'false');
      this.toggleAllBtn.textContent = allOpen
        ? this.dataset.labelCollapseAll || 'Collapse all'
        : this.dataset.labelExpandAll || 'Expand all';
    }

    closeSiblings(activeItem, instant = false) {
      if (this.allowMultiple) return;

      this.querySelectorAll('[data-faq-item][open]').forEach((other) => {
        if (other === activeItem) return;
        if (instant) {
          other.open = false;
        } else {
          this.closeItem(other);
        }
      });
    }

    cancelAnimation(item) {
      const running = this.animations.get(item);
      if (running) {
        running.forEach((anim) => anim.cancel());
        this.animations.delete(item);
      }
    }

    openItem(item, skipSiblingClose = false) {
      const panel = item.querySelector('.faq-section__panel');
      const inner = item.querySelector('.faq-section__panel-inner');
      if (!panel || !inner) {
        item.open = true;
        if (!skipSiblingClose) {
          this.closeSiblings(item);
        }
        this.syncToggleAllState();
        return;
      }

      const startHeight = item.open ? panel.getBoundingClientRect().height : 0;
      const startOpacity = item.open ? Number.parseFloat(getComputedStyle(panel).opacity) || 0 : 0;

      if (!skipSiblingClose) {
        this.closeSiblings(item);
      }
      this.cancelAnimation(item);

      delete item.dataset.closing;
      item.classList.remove('is-closing');
      item.dataset.opening = 'true';
      item.open = true;
      this.syncToggleAllState();

      panel.style.height = `${startHeight}px`;
      panel.style.overflow = 'hidden';

      const targetHeight = inner.getBoundingClientRect().height;
      const anims = [];

      const panelAnim = panel.animate(
        [
          { height: `${startHeight}px`, opacity: startOpacity },
          { height: `${targetHeight}px`, opacity: 1 }
        ],
        { duration: this.duration, easing: this.easing }
      );
      anims.push(panelAnim);

      const innerAnim = inner.animate(
        [
          { transform: startHeight === 0 ? 'translateY(-6px)' : 'translateY(0)' },
          { transform: 'translateY(0)' }
        ],
        { duration: this.duration, easing: this.easing }
      );
      anims.push(innerAnim);

      this.animations.set(item, anims);

      panelAnim.onfinish = () => {
        panel.style.height = '';
        panel.style.overflow = '';
        delete item.dataset.opening;
        this.animations.delete(item);
        this.syncToggleAllState();
      };
      panelAnim.oncancel = () => {
        delete item.dataset.opening;
      };
    }

    closeItem(item) {
      const panel = item.querySelector('.faq-section__panel');
      const inner = item.querySelector('.faq-section__panel-inner');
      if (!panel || !inner) {
        item.open = false;
        this.syncToggleAllState();
        return;
      }

      const startHeight = panel.getBoundingClientRect().height;
      const startOpacity = Number.parseFloat(getComputedStyle(panel).opacity) || 1;

      this.cancelAnimation(item);

      delete item.dataset.opening;
      item.dataset.closing = 'true';
      item.classList.add('is-closing');
      this.syncToggleAllState();

      panel.style.height = `${startHeight}px`;
      panel.style.overflow = 'hidden';

      const anims = [];

      const panelAnim = panel.animate(
        [
          { height: `${startHeight}px`, opacity: startOpacity },
          { height: '0px', opacity: 0 }
        ],
        { duration: this.duration, easing: this.easing }
      );
      anims.push(panelAnim);

      const innerAnim = inner.animate(
        [{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }],
        { duration: this.duration, easing: this.easing }
      );
      anims.push(innerAnim);

      this.animations.set(item, anims);

      panelAnim.onfinish = () => {
        item.open = false;
        item.classList.remove('is-closing');
        panel.style.height = '';
        panel.style.overflow = '';
        delete item.dataset.closing;
        this.animations.delete(item);
        this.syncToggleAllState();
      };
      panelAnim.oncancel = () => {
        item.classList.remove('is-closing');
        delete item.dataset.closing;
      };
    }

    wrapResponsiveTables() {
      const regionLabel = this.dataset.tableRegionLabel || 'Table';
      this.querySelectorAll('[data-faq-answer] table').forEach((table) => {
        if (table.closest('.faq-section__table-wrap')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'faq-section__table-wrap';
        wrapper.setAttribute('role', 'region');
        wrapper.setAttribute('tabindex', '0');
        wrapper.setAttribute('aria-label', regionLabel);
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
      });
    }

    bindEditorLifecycle(signal) {
      document.addEventListener(
        'shopify:block:select',
        (event) => {
          if (!this.contains(event.target)) return;

          const item = event.target.closest('[data-faq-item]');
          if (item) {
            if (item.hidden || this.searchQuery.trim() !== '' || this.activeCategory !== 'all') {
              this.resetFilters({ keepScroll: true });
            }

            if (this.prefersReducedMotion()) {
              this.closeSiblings(item, true);
              item.open = true;
              this.syncToggleAllState();
            } else {
              this.openItem(item);
            }

            item.scrollIntoView({
              behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
              block: 'center'
            });
            return;
          }

          const group = event.target.closest('[data-faq-group]');
          if (group) {
            if (group.hidden || this.searchQuery.trim() !== '' || this.activeCategory !== 'all') {
              this.resetFilters({ keepScroll: true });
            }

            group.scrollIntoView({
              behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
              block: 'start'
            });
          }
        },
        { signal }
      );
    }
  }

  customElements.define('faq-section', FaqSection);
}
