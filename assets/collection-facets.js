/**
 * Collection Facets, Sorting, View Toggle, Drawer & AJAX Section Rendering
 */
if (!customElements.get('collection-facets')) {
  class CollectionFacets extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;
      this.sectionId = this.dataset.sectionId;
      this.cache = new Map();
      this.abortController = null;
      this.priceDebounceTimer = null;
      this.lastTrigger = null;
      this.events = new AbortController();
      const { signal } = this.events;

      this.bindEvents(signal);
      this.restoreViewMode();

      window.addEventListener('popstate', (event) => {
        const search = window.location.search.slice(1);
        this.renderPage(search, event, false);
      }, { signal });
    }

    disconnectedCallback() {
      this.events?.abort();
      this.abortController?.abort();
      clearTimeout(this.priceDebounceTimer);
      document.documentElement.classList.remove('collection-drawer-open');
      this.initialized = false;
    }

    bindEvents(signal) {
      this.addEventListener('change', (event) => {
        const target = event.target;
        if (target.matches('.facets-checkbox__input')) {
          if (target.type === 'radio' && target.name) {
            const scope = target.closest('[data-facets-form]') || this;
            scope.querySelectorAll(`input[type="radio"][name="${CSS.escape(target.name)}"]`).forEach((radio) => {
              radio.closest('.facets-checkbox')?.classList.toggle('is-checked', radio.checked);
            });
          } else {
            target.closest('.facets-checkbox')?.classList.toggle('is-checked', target.checked);
          }
          if (target.matches('[data-facet-sort]')) {
            this.syncSortSelects(target.value);
          }
          const form = target.closest('[data-facets-form]');
          if (form) this.submitForm(form);
          return;
        }
        if (target.matches('[data-facet-sort]')) {
          this.syncSortSelects(target.value);
          const form = target.closest('[data-facets-form]') || this.querySelector('[data-facets-form="desktop"]') || this.querySelector('[data-facets-form="drawer"]');
          if (form) {
            this.submitForm(form);
          } else {
            const params = new URLSearchParams(window.location.search);
            params.set('sort_by', target.value);
            params.delete('page');
            this.renderPage(params.toString(), event);
          }
        }
      }, { signal });

      this.addEventListener('input', (event) => {
        const target = event.target;
        if (!target.matches('.facets-price__input')) return;
        const form = target.closest('[data-facets-form]');
        if (!form) return;
        clearTimeout(this.priceDebounceTimer);
        this.priceDebounceTimer = setTimeout(() => {
          this.submitForm(form);
        }, 450);
      }, { signal });

      this.addEventListener('submit', (event) => {
        const form = event.target.closest('[data-facets-form]');
        if (!form) return;
        event.preventDefault();
        clearTimeout(this.priceDebounceTimer);
        this.submitForm(form);
      }, { signal });

      this.addEventListener('click', (event) => {
        const removeLink = event.target.closest('[data-facet-remove], [data-facet-clear]');
        if (removeLink) {
          event.preventDefault();
          const url = new URL(removeLink.href, window.location.origin);
          this.renderPage(url.searchParams.toString(), event);
          return;
        }

        const pageLink = event.target.closest('[data-pagination-link]');
        if (pageLink) {
          event.preventDefault();
          const url = new URL(pageLink.href, window.location.origin);
          this.renderPage(url.searchParams.toString(), event, true, true);
          return;
        }

        const viewBtn = event.target.closest('[data-view-mode]');
        if (viewBtn) {
          this.setViewMode(viewBtn.dataset.viewMode);
          return;
        }

        const openTrigger = event.target.closest('[data-facets-drawer-open]');
        if (openTrigger) {
          this.openDrawer(openTrigger);
          return;
        }

        const closeTrigger = event.target.closest('[data-facets-drawer-close], [data-facets-drawer-backdrop]');
        if (closeTrigger) {
          this.closeDrawer();
          return;
        }

        const summary = event.target.closest('.facets__disclosure--drawer > .facets__summary, .facets__disclosure--vertical > .facets__summary');
        if (summary) {
          const details = summary.parentElement;
          if (details) {
            this.toggleDisclosure(event, details);
          }
        }
      }, { signal });

      // Horizontal disclosure management (one open at a time, close on outside click)
      this.addEventListener('toggle', (event) => {
        const details = event.target;
        if (!details.matches('.facets__disclosure--horizontal') || !details.open) return;
        this.querySelectorAll('.facets__disclosure--horizontal[open]').forEach((other) => {
          if (other !== details) other.open = false;
        });
      }, { capture: true, signal });

      document.addEventListener('click', (event) => {
        if (!this.contains(event.target) || !event.target.closest('.facets__disclosure--horizontal')) {
          this.querySelectorAll('.facets__disclosure--horizontal[open]').forEach((details) => {
            details.open = false;
          });
        }
      }, { signal });

      document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        const drawer = this.querySelector(`#FacetsDrawer-${this.sectionId}`);
        if (drawer && !drawer.hidden) {
          this.closeDrawer();
          return;
        }
        this.querySelectorAll('.facets__disclosure--horizontal[open]').forEach((details) => {
          details.open = false;
        });
      }, { signal });
    }

    syncSortSelects(value) {
      this.querySelectorAll('[data-facet-sort]').forEach((control) => {
        if (control.type === 'radio') {
          const isMatch = control.value === value;
          control.checked = isMatch;
          control.closest('.facets-checkbox')?.classList.toggle('is-checked', isMatch);
        } else if (control.value !== value) {
          control.value = value;
        }
      });
    }

    buildSearchParams(form) {
      const formData = new FormData(form);
      const params = new URLSearchParams();
      for (const [key, value] of formData.entries()) {
        if (value !== '') {
          params.append(key, value);
        }
      }
      if (!params.has('sort_by')) {
        const sortControl = this.querySelector('input[data-facet-sort]:checked') || this.querySelector('select[data-facet-sort]');
        if (sortControl && sortControl.value) {
          params.set('sort_by', sortControl.value);
        }
      }
      return params.toString();
    }

    submitForm(form) {
      const searchParams = this.buildSearchParams(form);
      this.renderPage(searchParams, null);
    }

    startLoadingBar(gridContainer) {
      const bar = gridContainer?.querySelector('.collection-loading-bar');
      if (!gridContainer || !bar) return null;

      gridContainer.classList.add('is-loading');
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        bar.style.transition = 'none';
        bar.style.transform = 'scaleX(1)';
        return { bar, startedAt: performance.now(), reducedMotion: true };
      }

      bar.style.transition = 'none';
      bar.style.transform = 'scaleX(0)';
      void bar.offsetWidth;
      bar.style.transition = 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)';
      bar.style.transform = 'scaleX(0.85)';

      return { bar, startedAt: performance.now(), reducedMotion: false };
    }

    finishLoadingBar(loadingState, requestId) {
      if (!loadingState || loadingState.reducedMotion || requestId !== this.activeRequestId) {
        return Promise.resolve();
      }

      const { bar, startedAt } = loadingState;
      const elapsed = performance.now() - startedAt;
      const duration = elapsed < 120 ? 320 : 220;

      return new Promise((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          clearTimeout(fallbackTimer);
          bar.removeEventListener('transitionend', onEnd);
          resolve();
        };

        const onEnd = (e) => {
          if (e.target === bar && e.propertyName === 'transform') {
            done();
          }
        };

        const fallbackTimer = setTimeout(done, duration + 60);
        bar.addEventListener('transitionend', onEnd);
        bar.style.transition = `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        bar.style.transform = 'scaleX(1)';
      });
    }

    async renderPage(searchParams, event = null, updateHistory = true, scrollToGrid = false) {
      this.activeRequestId = (this.activeRequestId || 0) + 1;
      const requestId = this.activeRequestId;

      const gridContainer = this.querySelector('[data-collection-grid-container]');
      const loadingState = this.startLoadingBar(gridContainer);

      const url = `${window.location.pathname}?section_id=${this.sectionId}${searchParams ? '&' + searchParams : ''}`;

      try {
        let html;
        if (this.cache.has(url)) {
          html = this.cache.get(url);
        } else {
          this.abortController?.abort();
          this.abortController = new AbortController();
          const response = await fetch(url, { signal: this.abortController.signal });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          html = await response.text();
          this.cache.set(url, html);
        }

        if (requestId !== this.activeRequestId) return;

        await this.finishLoadingBar(loadingState, requestId);

        if (requestId !== this.activeRequestId) return;

        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const nextRoot = parsed.getElementById(`CollectionSection-${this.sectionId}`);
        if (!nextRoot) return;

        const openDesktopDetails = this.captureOpenDetails('[data-facets-form="desktop"]');
        const openDrawerDetails = this.captureOpenDetails('[data-facets-form="drawer"]');
        const focusId = document.activeElement?.id || '';

        this.swapRegion(`#CollectionToolbar-${this.sectionId}`, nextRoot);
        this.swapRegion(`#CollectionActiveFacets-${this.sectionId}`, nextRoot);
        this.swapRegion(`#CollectionFacetsHorizontal-${this.sectionId}`, nextRoot);
        this.swapRegion(`#CollectionSidebar-${this.sectionId}`, nextRoot);
        this.swapRegion(`#CollectionProductGridContainer-${this.sectionId}`, nextRoot);
        this.swapRegion(`#CollectionDrawerContent-${this.sectionId}`, nextRoot);

        const nextDrawerFooter = nextRoot.querySelector('.facets-drawer__footer');
        const currentDrawerFooter = this.querySelector('.facets-drawer__footer');
        if (nextDrawerFooter && currentDrawerFooter) {
          currentDrawerFooter.innerHTML = nextDrawerFooter.innerHTML;
        }

        const nextDrawerCount = nextRoot.querySelector('[data-drawer-count]');
        const currentDrawerCount = this.querySelector('[data-drawer-count]');
        if (nextDrawerCount && currentDrawerCount) {
          currentDrawerCount.textContent = nextDrawerCount.textContent;
        }

        this.restoreOpenDetails('[data-facets-form="desktop"]', openDesktopDetails);
        this.restoreOpenDetails('[data-facets-form="drawer"]', openDrawerDetails);
        this.restoreViewMode();
        this.refreshAnimations();

        if (updateHistory) {
          const cleanUrl = `${window.location.pathname}${searchParams ? '?' + searchParams : ''}`;
          window.history.pushState({ searchParams }, '', cleanUrl);
        }

        if (focusId) {
          const focusTarget = document.getElementById(focusId);
          if (focusTarget && !focusTarget.disabled) {
            focusTarget.focus({ preventScroll: true });
          }
        }

        if (scrollToGrid) {
          const toolbar = this.querySelector(`#CollectionToolbar-${this.sectionId}`);
          const offset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-navigation-height')) || 64;
          if (toolbar) {
            const top = toolbar.getBoundingClientRect().top + window.scrollY - offset - 16;
            window.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          }
        }
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('Collection facets fetch error:', error);
        const fallbackUrl = `${window.location.pathname}${searchParams ? '?' + searchParams : ''}`;
        if (event) window.location.assign(fallbackUrl);
      } finally {
        if (requestId === this.activeRequestId) {
          const updatedGrid = this.querySelector('[data-collection-grid-container]');
          if (updatedGrid) updatedGrid.classList.remove('is-loading');
        }
      }
    }

    swapRegion(selector, nextRoot) {
      const current = this.querySelector(selector);
      const next = nextRoot.querySelector(selector);
      if (!current || !next) return;
      current.replaceWith(next);
    }

    captureOpenDetails(formSelector) {
      if (!this.querySelector(formSelector)) return null;
      const set = new Set();
      this.querySelectorAll(`${formSelector} details[open]`).forEach((details) => {
        if (details.dataset.filterParam) set.add(details.dataset.filterParam);
      });
      return set;
    }

    restoreOpenDetails(formSelector, openSet) {
      if (!openSet) return;
      this.querySelectorAll(`${formSelector} details`).forEach((details) => {
        if (details.dataset.filterParam && !details.classList.contains('facets__disclosure--horizontal')) {
          details.open = openSet.has(details.dataset.filterParam);
        }
      });
    }

    refreshAnimations() {
      const gridContainer = this.querySelector('[data-collection-grid-container]');
      if (!gridContainer) return;
      gridContainer.querySelectorAll('[data-animate]').forEach((el) => {
        el.classList.add('is-animated');
      });
      if (window.ThemeAnimations && typeof window.ThemeAnimations.initSection === 'function') {
        window.ThemeAnimations.initSection(gridContainer);
      }
    }

    setViewMode(mode) {
      const grid = this.querySelector(`#CollectionProductGrid-${this.sectionId}`);
      const isList = mode === 'list';
      if (grid) {
        grid.classList.toggle('collection-grid--list', isList);
      }
      this.querySelectorAll('[data-view-mode]').forEach((btn) => {
        const active = btn.dataset.viewMode === mode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      try {
        sessionStorage.setItem('nexora-collection-view', mode);
      } catch (_) {
        /* ignore storage errors */
      }
    }

    restoreViewMode() {
      let savedMode = 'grid';
      try {
        savedMode = sessionStorage.getItem('nexora-collection-view') || 'grid';
      } catch (_) {
        savedMode = 'grid';
      }
      if (savedMode === 'list' && this.querySelector('[data-view-mode="list"]')) {
        this.setViewMode('list');
      }
    }

    toggleDisclosure(event, details) {
      const panel = details.querySelector('.facets__panel');
      if (!panel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      event.preventDefault();

      if (details._disclosureCleanup) {
        details._disclosureCleanup();
      }

      const isClosing = details.open;
      details.classList.toggle('is-closing', isClosing);
      panel.style.overflow = 'hidden';

      const finish = () => {
        if (details._disclosureTimer) {
          clearTimeout(details._disclosureTimer);
          details._disclosureTimer = null;
        }
        panel.removeEventListener('transitionend', onEnd);
        details._disclosureCleanup = null;
        if (isClosing) {
          details.open = false;
        }
        details.classList.remove('is-closing');
        panel.style.height = '';
        panel.style.opacity = '';
        panel.style.overflow = '';
        panel.style.transition = '';
      };

      const onEnd = (e) => {
        if (e.target === panel && e.propertyName === 'height') {
          finish();
        }
      };

      details._disclosureCleanup = finish;
      panel.addEventListener('transitionend', onEnd);
      details._disclosureTimer = setTimeout(finish, 340);

      if (isClosing) {
        const startHeight = panel.getBoundingClientRect().height;
        panel.style.height = `${startHeight}px`;
        panel.style.opacity = '1';
        void panel.offsetHeight;
        panel.style.transition = 'height 0.28s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.2s ease';
        panel.style.height = '0px';
        panel.style.opacity = '0';
      } else {
        details.open = true;
        const targetHeight = panel.scrollHeight;
        panel.style.height = '0px';
        panel.style.opacity = '0';
        void panel.offsetHeight;
        panel.style.transition = 'height 0.28s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.24s ease';
        panel.style.height = `${targetHeight}px`;
        panel.style.opacity = '1';
      }
    }

    openDrawer(trigger) {
      const drawer = this.querySelector(`#FacetsDrawer-${this.sectionId}`);
      const backdrop = this.querySelector('[data-facets-drawer-backdrop]');
      if (!drawer) return;

      clearTimeout(this.drawerCloseTimer);
      this.lastTrigger = trigger;
      trigger?.setAttribute('aria-expanded', 'true');
      document.documentElement.classList.add('collection-drawer-open');

      if (backdrop) {
        backdrop.hidden = false;
      }
      drawer.hidden = false;
      void drawer.offsetWidth;

      requestAnimationFrame(() => {
        backdrop?.classList.add('is-open');
        drawer.classList.add('is-open');
        const closeBtn = drawer.querySelector('[data-facets-drawer-close]');
        closeBtn?.focus({ preventScroll: true });
      });
    }

    closeDrawer() {
      const drawer = this.querySelector(`#FacetsDrawer-${this.sectionId}`);
      const backdrop = this.querySelector('[data-facets-drawer-backdrop]');
      if (!drawer || drawer.hidden) return;

      drawer.classList.remove('is-open');
      backdrop?.classList.remove('is-open');
      document.documentElement.classList.remove('collection-drawer-open');
      this.lastTrigger?.setAttribute('aria-expanded', 'false');

      const finishClose = () => {
        clearTimeout(this.drawerCloseTimer);
        drawer.removeEventListener('transitionend', onTransitionEnd);
        drawer.hidden = true;
        if (backdrop) backdrop.hidden = true;
        this.lastTrigger?.focus({ preventScroll: true });
      };

      const onTransitionEnd = (e) => {
        if (e.target === drawer && e.propertyName === 'transform') {
          finishClose();
        }
      };

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) {
        finishClose();
      } else {
        drawer.addEventListener('transitionend', onTransitionEnd);
        this.drawerCloseTimer = setTimeout(finishClose, 420);
      }
    }
  }

  customElements.define('collection-facets', CollectionFacets);
}
