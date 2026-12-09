/**
 * Search Results Page Controller
 * Handles live search (300ms debounce, IME composition), Section Rendering API,
 * request versioning, TTL memory cache (20 entries / 60s), typing-turn history,
 * error recovery with Retry, focus management, and progressive enhancement.
 */
if (!customElements.get('search-results-page')) {
  const LIVE_SEARCH_DEBOUNCE_MS = 300;
  const CACHE_MAX_ENTRIES = 20;
  const CACHE_TTL_MS = 60 * 1000;
  const DEFAULT_TYPE = 'product,article,page';

  class SearchResultsPage extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;
      this.sectionId = this.dataset.sectionId;
      this.searchPath = this.dataset.searchUrl || window.location.pathname;
      this.cache = new Map();
      this.requestVersion = 0;
      this.activeRequest = null;
      this.liveDebounceTimer = null;
      this.priceDebounceTimer = null;
      this.drawerCloseTimer = null;
      this.lastTrigger = null;
      this.isComposing = false;
      this.lastCompositionEndAt = 0;
      this.lastFailedRequest = null;
      this.typingTurn = { active: false, pushed: false };

      const initialParams = new URLSearchParams(window.location.search);
      const initialQuery = (this.dataset.renderedTerms ?? initialParams.get('q') ?? '').trim();
      const initialType = this.dataset.currentType || initialParams.get('type') || DEFAULT_TYPE;
      this.renderedState = {
        query: initialQuery,
        type: initialType,
        searchParams: this.normalizeParamsString(window.location.search.slice(1) || this.buildSearchParams({ query: initialQuery, type: initialType }))
      };

      this.events = new AbortController();
      const { signal } = this.events;

      this.bindEvents(signal);
      this.scrollActiveTabIntoView(false);

      window.addEventListener('popstate', () => {
        this.cancelLiveDebounce();
        this.invalidatePendingRequest();
        this.endTypingTurn();
        const search = window.location.search.slice(1);
        this.syncInputFromParams(new URLSearchParams(search));
        this.renderPage(search, {
          source: 'popstate',
          historyMode: 'none',
          scrollToTop: false,
          fallbackOnError: true
        });
      }, { signal });

      document.addEventListener('shopify:section:unload', (event) => {
        if (event.target && event.target.contains(this)) {
          this.cleanupAsync();
        }
      }, { signal });
    }

    disconnectedCallback() {
      this.events?.abort();
      this.cleanupAsync();
      document.documentElement.classList.remove('collection-drawer-open');
      this.initialized = false;
    }

    cleanupAsync() {
      this.cancelLiveDebounce();
      clearTimeout(this.priceDebounceTimer);
      clearTimeout(this.drawerCloseTimer);
      this.invalidatePendingRequest();
    }

    cancelLiveDebounce() {
      clearTimeout(this.liveDebounceTimer);
      this.liveDebounceTimer = null;
    }

    invalidatePendingRequest() {
      this.requestVersion += 1;
      if (this.activeRequest?.abortController) {
        this.activeRequest.abortController.abort();
      }
      this.activeRequest = null;
    }

    endTypingTurn() {
      this.typingTurn.active = false;
      this.typingTurn.pushed = false;
    }

    getDraftQuery() {
      const input = this.querySelector('[data-search-input]');
      return input ? input.value.trim() : '';
    }

    getCurrentType() {
      return this.dataset.currentType || this.renderedState?.type || DEFAULT_TYPE;
    }

    buildSearchParams({ query = '', type = DEFAULT_TYPE } = {}) {
      const normalizedQuery = String(query || '').trim();
      const normalizedType = type || DEFAULT_TYPE;
      const params = new URLSearchParams();
      if (normalizedQuery) {
        params.set('q', normalizedQuery);
        params.set('type', normalizedType);
        params.set('options[prefix]', 'last');
      } else {
        params.set('type', normalizedType);
      }
      return params.toString();
    }

    normalizeParamsString(searchParams) {
      const params = new URLSearchParams(searchParams || '');
      if (!params.get('type')) {
        params.set('type', DEFAULT_TYPE);
      }
      return params.toString();
    }

    bindEvents(signal) {
      this.addEventListener('compositionstart', (event) => {
        if (!event.target.matches('[data-search-input]')) return;
        this.isComposing = true;
        this.cancelLiveDebounce();
        this.invalidatePendingRequest();
      }, { signal });

      this.addEventListener('compositionend', (event) => {
        if (!event.target.matches('[data-search-input]')) return;
        this.isComposing = false;
        this.lastCompositionEndAt = performance.now();
        this.handleSearchInputChange(event.target, false);
      }, { signal });

      this.addEventListener('focusout', (event) => {
        if (event.target.matches('[data-search-input]')) {
          this.endTypingTurn();
        }
      }, { signal });

      this.addEventListener('keydown', (event) => {
        if (!event.target.matches('[data-search-input]')) return;
        if (event.key === 'Enter' && (this.isComposing || event.isComposing || event.keyCode === 229)) {
          event.preventDefault();
        }
      }, { signal });

      this.addEventListener('input', (event) => {
        const target = event.target;
        if (target.matches('[data-search-input]')) {
          const isNativeClear = target.value === '';
          this.handleSearchInputChange(target, event.isComposing || this.isComposing, isNativeClear);
          return;
        }

        if (target.matches('.facets-price__input')) {
          const form = target.closest('[data-facets-form]');
          if (!form) return;
          clearTimeout(this.priceDebounceTimer);
          this.priceDebounceTimer = setTimeout(() => {
            this.submitFacetsForm(form);
          }, 450);
        }
      }, { signal });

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
          const form = target.closest('[data-facets-form]');
          if (form) this.submitFacetsForm(form);
          return;
        }

        if (target.matches('[data-facet-sort]')) {
          this.endTypingTurn();
          const form = target.closest('[data-facets-form]');
          if (form) {
            this.submitFacetsForm(form);
          } else {
            const params = new URLSearchParams(this.renderedState.searchParams);
            params.set('sort_by', target.value);
            params.delete('page');
            this.renderPage(params.toString(), {
              source: 'filter',
              historyMode: 'push',
              scrollToTop: false,
              fallbackOnError: true
            });
          }
        }
      }, { signal });

      this.addEventListener('submit', (event) => {
        const searchForm = event.target.closest('[data-search-form]');
        if (searchForm) {
          event.preventDefault();
          if (this.isComposing || performance.now() - this.lastCompositionEndAt < 50) {
            return;
          }
          this.submitSearchForm();
          return;
        }

        const facetsForm = event.target.closest('[data-facets-form]');
        if (facetsForm) {
          event.preventDefault();
          clearTimeout(this.priceDebounceTimer);
          this.submitFacetsForm(facetsForm);
        }
      }, { signal });

      this.addEventListener('click', (event) => {
        const clearBtn = event.target.closest('[data-search-clear]');
        if (clearBtn) {
          this.clearSearchInput();
          return;
        }

        const retryBtn = event.target.closest('[data-search-retry]');
        if (retryBtn) {
          this.retryLastSearch();
          return;
        }

        const tabLink = event.target.closest('[data-search-tab]');
        if (tabLink) {
          event.preventDefault();
          this.cancelLiveDebounce();
          this.endTypingTurn();
          const nextType = tabLink.dataset.searchTab || DEFAULT_TYPE;
          this.dataset.currentType = nextType;
          const typeInput = this.querySelector('[data-search-form] input[name="type"]');
          if (typeInput) typeInput.value = nextType;

          const nextParams = this.buildSearchParams({
            query: this.getDraftQuery(),
            type: nextType
          });
          this.renderPage(nextParams, {
            source: 'tab',
            historyMode: 'push',
            scrollToTop: false,
            fallbackOnError: true
          });
          return;
        }

        if (this.classList.contains('is-searching')) {
          if (event.target.closest('[data-facet-remove], [data-facet-clear], [data-pagination-link]')) {
            event.preventDefault();
            return;
          }
        }

        const removeLink = event.target.closest('[data-facet-remove], [data-facet-clear]');
        if (removeLink) {
          event.preventDefault();
          this.cancelLiveDebounce();
          this.endTypingTurn();
          const url = new URL(removeLink.href, window.location.origin);
          this.renderPage(url.searchParams.toString(), {
            source: 'filter',
            historyMode: 'push',
            scrollToTop: false,
            fallbackOnError: true
          });
          return;
        }

        const pageLink = event.target.closest('[data-pagination-link]');
        if (pageLink) {
          event.preventDefault();
          this.cancelLiveDebounce();
          this.endTypingTurn();
          const url = new URL(pageLink.href, window.location.origin);
          this.renderPage(url.searchParams.toString(), {
            source: 'pagination',
            historyMode: 'push',
            scrollToTop: true,
            fallbackOnError: true
          });
          return;
        }

        const openTrigger = event.target.closest('[data-facets-drawer-open]');
        if (openTrigger) {
          if (this.classList.contains('is-searching')) return;
          this.openDrawer(openTrigger);
          return;
        }

        const closeTrigger = event.target.closest('[data-facets-drawer-close], [data-facets-drawer-backdrop]');
        if (closeTrigger) {
          this.closeDrawer();
          return;
        }

        const summary = event.target.closest('.facets__disclosure--drawer > .facets__summary');
        if (summary) {
          const details = summary.parentElement;
          if (details) {
            this.toggleDisclosure(event, details);
          }
        }
      }, { signal });

      document.addEventListener('keydown', (event) => {
        const drawer = this.querySelector(`#FacetsDrawer-${this.sectionId}`);
        if (!drawer || drawer.hidden) return;

        if (event.key === 'Escape') {
          event.preventDefault();
          this.closeDrawer();
          return;
        }

        if (event.key === 'Tab') {
          this.trapDrawerFocus(event, drawer);
        }
      }, { signal });
    }

    handleSearchInputChange(input, composing, immediateEmpty = false) {
      const clearBtn = this.querySelector('[data-search-clear]');
      const trimmed = input.value.trim();
      if (clearBtn) {
        clearBtn.hidden = trimmed.length === 0;
      }

      if (composing) return;

      this.cancelLiveDebounce();
      this.invalidatePendingRequest();
      this.setLoadingState(false);

      if (!this.typingTurn.active) {
        this.typingTurn.active = true;
        this.typingTurn.pushed = false;
      }

      const nextParams = this.buildSearchParams({
        query: trimmed,
        type: this.getCurrentType()
      });

      if (trimmed.length === 0) {
        this.hideError();
        if (this.renderedState.query === '' && this.renderedState.searchParams === nextParams) {
          return;
        }
        const runClear = () => {
          this.executeLiveSearch(nextParams);
        };
        if (immediateEmpty) {
          runClear();
        } else {
          this.liveDebounceTimer = setTimeout(runClear, LIVE_SEARCH_DEBOUNCE_MS);
        }
        return;
      }

      if (nextParams === this.renderedState.searchParams && this.isErrorHidden()) {
        return;
      }

      this.liveDebounceTimer = setTimeout(() => {
        this.executeLiveSearch(nextParams);
      }, LIVE_SEARCH_DEBOUNCE_MS);
    }

    clearSearchInput() {
      const input = this.querySelector('[data-search-input]');
      const clearBtn = this.querySelector('[data-search-clear]');
      if (!input) return;

      this.isComposing = false;
      this.cancelLiveDebounce();
      this.invalidatePendingRequest();
      this.setLoadingState(false);
      this.hideError();

      input.value = '';
      if (clearBtn) clearBtn.hidden = true;
      input.focus({ preventScroll: true });

      const nextParams = this.buildSearchParams({
        query: '',
        type: this.getCurrentType()
      });

      if (this.renderedState.query !== '' || this.renderedState.searchParams !== nextParams) {
        this.executeLiveSearch(nextParams);
      }
    }

    executeLiveSearch(searchParams) {
      const historyMode = this.typingTurn.pushed ? 'replace' : 'push';
      this.renderPage(searchParams, {
        source: 'input',
        historyMode,
        scrollToTop: false,
        fallbackOnError: false
      });
    }

    retryLastSearch() {
      if (!this.lastFailedRequest) return;
      const { searchParams, options } = this.lastFailedRequest;
      this.renderPage(searchParams, {
        ...options,
        source: 'retry',
        fallbackOnError: false
      });
    }

    syncInputFromParams(params) {
      const input = this.querySelector('[data-search-input]');
      const clearBtn = this.querySelector('[data-search-clear]');
      const typeInput = this.querySelector('[data-search-form] input[name="type"]');
      const q = params.get('q') || '';
      const type = params.get('type') || DEFAULT_TYPE;

      if (input && input.value !== q) {
        input.value = q;
      }
      if (clearBtn) {
        clearBtn.hidden = q.trim().length === 0;
      }
      this.dataset.currentType = type;
      if (typeInput) {
        typeInput.value = type;
      }
    }

    submitSearchForm() {
      this.cancelLiveDebounce();
      this.endTypingTurn();
      const nextParams = this.buildSearchParams({
        query: this.getDraftQuery(),
        type: this.getCurrentType()
      });

      if (this.activeRequest && this.activeRequest.params === nextParams) {
        this.activeRequest.fallbackOnError = true;
        return;
      }

      if (nextParams === this.renderedState.searchParams && this.isErrorHidden()) {
        return;
      }

      this.renderPage(nextParams, {
        source: 'submit',
        historyMode: 'push',
        scrollToTop: false,
        fallbackOnError: true
      });
    }

    submitFacetsForm(form) {
      this.cancelLiveDebounce();
      this.endTypingTurn();

      const qInput = form.querySelector('input[name="q"]');
      const typeInput = form.querySelector('input[name="type"]');
      if (qInput) qInput.value = this.renderedState.query;
      if (typeInput) typeInput.value = this.renderedState.type;

      const formData = new FormData(form);
      const params = new URLSearchParams();
      for (const [key, value] of formData.entries()) {
        if (value !== '') {
          params.append(key, value);
        }
      }
      params.delete('page');
      this.renderPage(params.toString(), {
        source: 'filter',
        historyMode: 'push',
        scrollToTop: false,
        fallbackOnError: true
      });
    }

    getCachedHtml(url) {
      const entry = this.cache.get(url);
      if (!entry) return null;
      if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
        this.cache.delete(url);
        return null;
      }
      this.cache.delete(url);
      this.cache.set(url, entry);
      return entry.html;
    }

    setCachedHtml(url, html) {
      if (this.cache.has(url)) {
        this.cache.delete(url);
      } else if (this.cache.size >= CACHE_MAX_ENTRIES) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey !== undefined) {
          this.cache.delete(oldestKey);
        }
      }
      this.cache.set(url, { html, timestamp: Date.now() });
    }

    setLoadingState(isLoading) {
      this.classList.toggle('is-searching', isLoading);
      const container = this.querySelector('[data-search-results-container]');
      if (container) {
        container.classList.toggle('is-loading', isLoading);
        if (isLoading) {
          container.setAttribute('aria-busy', 'true');
        } else {
          container.removeAttribute('aria-busy');
        }
      }

      const filterTrigger = this.querySelector('[data-facets-drawer-open]');
      if (filterTrigger) {
        filterTrigger.disabled = isLoading;
        filterTrigger.setAttribute('aria-disabled', String(isLoading));
      }

      this.querySelectorAll('[data-facet-remove], [data-facet-clear], [data-pagination-link]').forEach((el) => {
        if (isLoading) {
          el.setAttribute('aria-disabled', 'true');
          el.setAttribute('tabindex', '-1');
        } else {
          el.removeAttribute('aria-disabled');
          el.removeAttribute('tabindex');
        }
      });
    }

    announceLiveStatus(message) {
      const liveRegion = this.querySelector('[data-search-live-status]');
      if (!liveRegion || !message) return;
      liveRegion.textContent = '';
      requestAnimationFrame(() => {
        liveRegion.textContent = message;
      });
    }

    isErrorHidden() {
      const errorBox = this.querySelector('[data-search-error]');
      return !errorBox || errorBox.hidden;
    }

    showError(query) {
      const errorBox = this.querySelector('[data-search-error]');
      const errorText = this.querySelector('[data-search-error-text]');
      if (!errorBox || !errorText) return;

      const template = query
        ? (this.dataset.errorText || 'Could not update search results for "__TERMS__".')
        : (this.dataset.errorGenericText || 'Could not update search results.');
      const message = template.replace('__TERMS__', query);

      errorText.textContent = message;
      errorBox.hidden = false;
      this.announceLiveStatus(message);
    }

    hideError() {
      const errorBox = this.querySelector('[data-search-error]');
      const errorText = this.querySelector('[data-search-error-text]');
      if (errorBox) errorBox.hidden = true;
      if (errorText) errorText.textContent = '';
      this.lastFailedRequest = null;
    }

    startLoadingBar(container) {
      const bar = container?.querySelector('.collection-loading-bar');
      this.setLoadingState(true);
      if (!bar) return null;

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
      if (!loadingState || loadingState.reducedMotion || requestId !== this.requestVersion) {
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

    async renderPage(searchParams, options = {}) {
      const {
        source = 'submit',
        historyMode = 'push',
        scrollToTop = false,
        fallbackOnError = true
      } = options;

      const normalizedParams = this.normalizeParamsString(searchParams);
      this.invalidatePendingRequest();
      const requestId = this.requestVersion;
      const abortController = new AbortController();
      this.activeRequest = {
        id: requestId,
        params: normalizedParams,
        abortController,
        fallbackOnError
      };

      const resultsContainer = this.querySelector('[data-search-results-container]');
      const loadingState = this.startLoadingBar(resultsContainer);
      const url = `${this.searchPath}?section_id=${this.sectionId}${normalizedParams ? '&' + normalizedParams : ''}`;

      try {
        let html = this.getCachedHtml(url);
        if (!html) {
          const response = await fetch(url, { signal: abortController.signal });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          html = await response.text();
          if (requestId !== this.requestVersion) return;
          this.setCachedHtml(url, html);
        }

        if (requestId !== this.requestVersion) return;

        await this.finishLoadingBar(loadingState, requestId);

        if (requestId !== this.requestVersion) return;

        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const nextRoot = parsed.getElementById(`SearchSection-${this.sectionId}`);
        if (!nextRoot) throw new Error('Search section root missing in response');

        this.hideError();

        const drawer = this.querySelector(`#FacetsDrawer-${this.sectionId}`);
        const isDrawerOpen = Boolean(drawer && !drawer.hidden);
        const openDrawerDetails = this.captureOpenDetails('[data-facets-form="drawer"]');
        const activeElement = document.activeElement;
        const isInputFocused = Boolean(activeElement && activeElement.matches('[data-search-input]'));
        const focusId = !isInputFocused ? (activeElement?.id || '') : '';
        const prevTabsList = this.querySelector('.main-search__tabs-list');
        const prevTabsScrollLeft = prevTabsList ? prevTabsList.scrollLeft : 0;

        this.swapRegion(`#SearchStatus-${this.sectionId}`, nextRoot);
        this.swapRegion(`#SearchTabs-${this.sectionId}`, nextRoot);
        const nextTabsList = this.querySelector('.main-search__tabs-list');
        if (nextTabsList && prevTabsScrollLeft > 0) {
          nextTabsList.scrollLeft = prevTabsScrollLeft;
        }
        this.scrollActiveTabIntoView(true);
        this.swapRegion(`#SearchToolbar-${this.sectionId}`, nextRoot);
        this.swapRegion(`#SearchActiveFacets-${this.sectionId}`, nextRoot);
        this.swapRegion(`#SearchResultsContainer-${this.sectionId}`, nextRoot);

        if (isDrawerOpen && nextRoot.querySelector(`#FacetsDrawer-${this.sectionId}`)) {
          this.swapRegion(`#SearchDrawerContent-${this.sectionId}`, nextRoot);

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

          this.restoreOpenDetails('[data-facets-form="drawer"]', openDrawerDetails);
        } else {
          if (isDrawerOpen) {
            document.documentElement.classList.remove('collection-drawer-open');
          }
          this.swapRegion(`#SearchDrawerHost-${this.sectionId}`, nextRoot);
        }

        const nextParamsObj = new URLSearchParams(normalizedParams);
        const nextQuery = (nextRoot.dataset.renderedTerms ?? nextParamsObj.get('q') ?? '').trim();
        const nextType = nextRoot.dataset.currentType || nextParamsObj.get('type') || DEFAULT_TYPE;
        this.dataset.currentType = nextType;
        this.dataset.renderedTerms = nextQuery;
        this.renderedState = {
          query: nextQuery,
          type: nextType,
          searchParams: normalizedParams
        };

        this.refreshAnimations();
        this.updateHistory(normalizedParams, historyMode);

        const summaryText = this.querySelector(`#SearchStatus-${this.sectionId}`)?.textContent?.trim();
        if (summaryText) {
          this.announceLiveStatus(summaryText);
        }

        if (focusId) {
          const focusTarget = document.getElementById(focusId);
          if (focusTarget && !focusTarget.disabled) {
            focusTarget.focus({ preventScroll: true });
          }
        }

        if (scrollToTop) {
          const anchor = this.querySelector(`#SearchTabs-${this.sectionId}`) || this.querySelector(`#SearchToolbar-${this.sectionId}`) || this;
          const styles = getComputedStyle(document.documentElement);
          const navHeight = parseFloat(styles.getPropertyValue('--header-navigation-height')) || 64;
          const barHeight = parseFloat(styles.getPropertyValue('--announcement-bar-height')) || 0;
          const top = anchor.getBoundingClientRect().top + window.scrollY - navHeight - barHeight - 16;
          window.scrollTo({
            top: Math.max(0, top),
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
          });
        }
      } catch (error) {
        if (error.name === 'AbortError' || requestId !== this.requestVersion) return;
        console.error('Search fetch error:', error);

        const shouldFallback = this.activeRequest?.fallbackOnError ?? fallbackOnError;
        if (shouldFallback) {
          const fallbackUrl = `${this.searchPath}${normalizedParams ? '?' + normalizedParams : ''}`;
          window.location.assign(fallbackUrl);
          return;
        }

        const failedQuery = new URLSearchParams(normalizedParams).get('q') || '';
        this.lastFailedRequest = {
          searchParams: normalizedParams,
          options: { source, historyMode, scrollToTop, fallbackOnError: false }
        };
        this.showError(failedQuery);
      } finally {
        if (requestId === this.requestVersion) {
          this.activeRequest = null;
          this.setLoadingState(false);
        }
      }
    }

    updateHistory(searchParams, historyMode) {
      if (historyMode === 'none') return;
      const cleanUrl = `${this.searchPath}${searchParams ? '?' + searchParams : ''}`;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (cleanUrl === currentUrl) return;

      if (historyMode === 'replace') {
        window.history.replaceState({ searchParams }, '', cleanUrl);
      } else {
        window.history.pushState({ searchParams }, '', cleanUrl);
        if (this.typingTurn.active) {
          this.typingTurn.pushed = true;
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
        if (details.dataset.filterParam) {
          details.open = openSet.has(details.dataset.filterParam);
        }
      });
    }

    refreshAnimations() {
      const resultsContainer = this.querySelector('[data-search-results-container]');
      if (!resultsContainer) return;
      resultsContainer.querySelectorAll('[data-animate]').forEach((el) => {
        el.classList.add('is-animated');
      });
      if (window.ThemeAnimations && typeof window.ThemeAnimations.initSection === 'function') {
        window.ThemeAnimations.initSection(resultsContainer);
      }
    }

    scrollActiveTabIntoView(smooth = true) {
      const list = this.querySelector('.main-search__tabs-list');
      const activeTab = list?.querySelector('.main-search__tab.is-active, .main-search__tab[aria-current="page"]');
      if (!list || !activeTab || list.scrollWidth <= list.clientWidth) return;

      const behavior = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto';
      activeTab.scrollIntoView({ behavior, block: 'nearest', inline: 'center' });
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

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finishClose();
      } else {
        drawer.addEventListener('transitionend', onTransitionEnd);
        this.drawerCloseTimer = setTimeout(finishClose, 420);
      }
    }

    trapDrawerFocus(event, drawer) {
      const focusable = Array.from(
        drawer.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')
      ).filter((el) => !el.hidden && el.offsetParent !== null);

      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  customElements.define('search-results-page', SearchResultsPage);
}
