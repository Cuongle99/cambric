(() => {
  'use strict';

  const modal = document.getElementById('searchModal');
  const configNode = document.getElementById('searchModalConfig');
  if (!modal || !configNode) return;

  const modalContainer = modal.querySelector('.search-modal__container');
  const reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  const prefersReducedMotion = () => Boolean(reducedMotionQuery && reducedMotionQuery.matches);

  const getTransitionDurationMs = (el) => {
    if (!el) return 0;
    const styles = window.getComputedStyle(el);
    const durations = (styles.transitionDuration || '0s').split(',');
    const delays = (styles.transitionDelay || '0s').split(',');
    let maxMs = 0;

    durations.forEach((dur, idx) => {
      const d = dur.trim();
      const delay = (delays[idx] || delays[0] || '0s').trim();
      const dMs = d.endsWith('ms') ? parseFloat(d) : parseFloat(d) * 1000;
      const delayMs = delay.endsWith('ms') ? parseFloat(delay) : parseFloat(delay) * 1000;
      const total = (Number.isFinite(dMs) ? dMs : 0) + (Number.isFinite(delayMs) ? delayMs : 0);
      if (total > maxMs) maxMs = total;
    });

    return maxMs;
  };

  const config = JSON.parse(configNode.textContent || '{}');
  let placeholderSerial = 0;
  const uniquePlaceholderHtml = (html) => {
    if (!html) return '';
    const prefix = `apparel-search-${++placeholderSerial}-`;
    return html.replaceAll('id="', `id="${prefix}`)
      .replaceAll('url(#', `url(#${prefix}`)
      .replaceAll('href="#', `href="#${prefix}`);
  };
  const strings = config.strings || {};
  const form = document.getElementById('searchModalForm');
  const input = document.getElementById('searchModalInput');
  const clearBtn = document.getElementById('searchClearBtn');
  const voiceBtn = document.getElementById('searchVoiceBtn');
  const categoryBtn = document.getElementById('searchCategoryBtn');
  const categoryMenu = document.getElementById('searchCategoryMenu');
  const categoryCurrent = document.getElementById('searchCategoryCurrent');
  const categoryInput = document.getElementById('searchCategoryInput');
  const initialState = document.getElementById('searchInitialState');
  const recentWrapper = document.getElementById('searchRecentWrapper');
  const recentPills = document.getElementById('searchRecentPills');
  const clearRecentBtn = document.getElementById('searchClearRecent');
  const loading = document.getElementById('searchModalLoading');
  const results = document.getElementById('searchModalResults');
  const empty = document.getElementById('searchModalEmpty');
  const emptyText = document.getElementById('searchEmptyText');
  const footer = document.getElementById('searchModalFooter');
  const viewAll = document.getElementById('searchViewAll');
  const viewAllText = document.getElementById('searchViewAllText');
  const status = document.getElementById('searchModalStatus');

  let lastActiveTrigger = null;
  let abortController = null;
  let debounceTimer = null;
  let focusTimer = null;
  let closeTimer = null;
  let closeTransitionHandler = null;
  let selectedIndex = -1;
  let isClosing = false;
  const RECENT_KEY = 'shopify_theme_recent_searches';

  // Money formatting helper
  const formatMoney = (cents) => {
    if (typeof window.formatMoney === 'function') {
      return window.formatMoney(cents);
    }
    try {
      const currency = config.currency || 'USD';
      return new Intl.NumberFormat(document.documentElement.lang || 'en', {
        style: 'currency',
        currency: currency,
      }).format(Number(cents || 0) / 100);
    } catch (_) {
      return `${(Number(cents || 0) / 100).toFixed(2)} ${config.currency || ''}`;
    }
  };

  const escapeHtml = (str) => {
    const span = document.createElement('span');
    span.textContent = str == null ? '' : String(str);
    return span.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  // Recent searches management
  const getRecentSearches = () => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    } catch (_) {
      return [];
    }
  };

  const saveRecentSearch = (query) => {
    const term = (query || '').trim();
    if (!term || term.length < 2) return;
    try {
      let searches = getRecentSearches().filter((t) => t.toLowerCase() !== term.toLowerCase());
      searches.unshift(term);
      if (searches.length > 6) searches = searches.slice(0, 6);
      localStorage.setItem(RECENT_KEY, JSON.stringify(searches));
      renderRecentSearches();
    } catch (_) {
      // Storage unavailable
    }
  };

  const renderRecentSearches = () => {
    if (!recentWrapper || !recentPills) return;
    const searches = getRecentSearches();
    if (!searches.length) {
      recentWrapper.hidden = true;
      recentPills.innerHTML = '';
      return;
    }
    recentWrapper.hidden = false;
    recentPills.innerHTML = searches
      .map(
        (term) =>
          `<button type="button" class="search-modal__pill" data-recent-term="${escapeHtml(
            term
          )}">${escapeHtml(term)}</button>`
      )
      .join('');
  };

  if (clearRecentBtn) {
    clearRecentBtn.addEventListener('click', () => {
      try {
        localStorage.removeItem(RECENT_KEY);
      } catch (_) {}
      renderRecentSearches();
    });
  }

  if (recentPills) {
    recentPills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-recent-term]');
      if (!btn) return;
      const term = btn.getAttribute('data-recent-term');
      if (term && input) {
        input.value = term;
        handleInputChange();
      }
    });
  }

  // Open and Close Modal
  const clearPendingClose = () => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (modalContainer && closeTransitionHandler) {
      modalContainer.removeEventListener('transitionend', closeTransitionHandler);
      closeTransitionHandler = null;
    }
  };

  const openModal = (triggerElement = null) => {
    if (!modal.hidden && !isClosing) return;

    clearPendingClose();
    clearTimeout(focusTimer);
    isClosing = false;
    modal.classList.remove('is-closing');

    lastActiveTrigger = triggerElement || lastActiveTrigger || document.activeElement;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    renderRecentSearches();

    if (prefersReducedMotion()) {
      modal.classList.add('is-open');
    } else {
      // Commit initial hidden-state styles before applying .is-open so CSS transitions run
      void modal.offsetWidth;
      modal.classList.add('is-open');
    }

    focusTimer = setTimeout(() => {
      if (!modal.hidden && !isClosing && input) {
        input.focus();
        input.select();
      }
    }, 50);

    announceToScreenReader('Search modal opened.');
  };

  const closeModal = () => {
    if (modal.hidden || isClosing) return;
    isClosing = true;
    clearTimeout(focusTimer);
    closeCategoryMenu();

    if (abortController) {
      abortController.abort();
      abortController = null;
    }

    const triggerToRestore = lastActiveTrigger;
    lastActiveTrigger = null;
    if (triggerToRestore && typeof triggerToRestore.focus === 'function') {
      try {
        triggerToRestore.focus({ preventScroll: true });
      } catch (_) {}
    }
    announceToScreenReader('Search modal closed.');

    const finishClose = () => {
      clearPendingClose();
      modal.classList.remove('is-open', 'is-closing');
      modal.hidden = true;
      document.body.style.overflow = '';
      isClosing = false;
    };

    modal.classList.remove('is-open');
    modal.classList.add('is-closing');

    const durationMs = prefersReducedMotion() ? 0 : getTransitionDurationMs(modalContainer);
    if (!modalContainer || durationMs <= 1) {
      finishClose();
      return;
    }

    closeTransitionHandler = (e) => {
      if (e.target !== modalContainer) return;
      if (e.propertyName !== 'opacity' && e.propertyName !== 'transform') return;
      finishClose();
    };

    modalContainer.addEventListener('transitionend', closeTransitionHandler);
    closeTimer = setTimeout(finishClose, durationMs + 50);
  };

  const announceToScreenReader = (msg) => {
    if (status) status.textContent = msg;
  };

  // Category menu dropdown
  const toggleCategoryMenu = () => {
    if (!categoryMenu || !categoryBtn) return;
    const isExpanded = categoryBtn.getAttribute('aria-expanded') === 'true';
    if (isExpanded) {
      closeCategoryMenu();
    } else {
      categoryMenu.hidden = false;
      categoryBtn.setAttribute('aria-expanded', 'true');
    }
  };

  const closeCategoryMenu = () => {
    if (!categoryMenu || !categoryBtn) return;
    categoryMenu.hidden = true;
    categoryBtn.setAttribute('aria-expanded', 'false');
  };

  if (categoryBtn) {
    categoryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleCategoryMenu();
    });
  }

  if (categoryMenu) {
    categoryMenu.addEventListener('click', (e) => {
      const item = e.target.closest('.search-modal__category-item');
      if (!item) return;

      const val = item.getAttribute('data-value') || '';
      const title = item.getAttribute('data-title') || strings.allCategories;

      if (categoryInput) categoryInput.value = val;
      if (categoryCurrent) categoryCurrent.textContent = title;

      categoryMenu.querySelectorAll('.search-modal__category-item').forEach((el) => {
        el.classList.remove('is-selected');
        el.setAttribute('aria-selected', 'false');
      });
      item.classList.add('is-selected');
      item.setAttribute('aria-selected', 'true');

      closeCategoryMenu();

      // Re-trigger search if query exists
      if (input && input.value.trim().length >= 2) {
        performSearch(input.value.trim());
      }
    });
  }

  // Predictive search query execution
  const performSearch = async (query) => {
    const q = query.trim();
    if (q.length < 2) {
      showInitialState();
      return;
    }

    if (initialState) initialState.hidden = true;
    if (empty) empty.hidden = true;
    if (results) results.hidden = true;
    if (footer) footer.hidden = true;
    if (loading) loading.hidden = false;

    if (abortController) {
      abortController.abort();
    }
    abortController = new AbortController();

    try {
      const selectedCategory = categoryInput ? categoryInput.value.trim() : '';
      const categoryTitle = (categoryCurrent && categoryCurrent.textContent.trim()) || strings.allCategories;
      let displayProducts = [];

      if (selectedCategory) {
        // Scoped search within the selected collection
        const colEndpoint = `${config.rootUrl.replace(/\/$/, '')}/collections/${encodeURIComponent(
          selectedCategory
        )}/products.json?limit=50`;

        const res = await fetch(colEndpoint, { signal: abortController.signal });
        if (!res.ok) throw new Error('Collection search failed');

        const colData = await res.json();
        const terms = q.toLowerCase().split(/\s+/).filter(Boolean);

        const matched = (colData.products || []).filter((p) => {
          const content = `${p.title || ''} ${p.vendor || ''} ${p.body_html || ''} ${p.product_type || ''}`.toLowerCase();
          return terms.every((t) => content.includes(t));
        });

        displayProducts = matched.slice(0, 6).map((p) => {
          const variant = (p.variants && p.variants[0]) || {};
          const priceCents = variant.price ? Math.round(Number(variant.price) * 100) : 0;
          const compareCents = variant.compare_at_price
            ? Math.round(Number(variant.compare_at_price) * 100)
            : 0;
          const imgSrc = (p.images && p.images[0] && p.images[0].src) || '';

          return {
            id: p.id,
            title: p.title,
            vendor: p.vendor || '',
            url: `${config.rootUrl.replace(/\/$/, '')}/products/${p.handle}`,
            image: imgSrc,
            price: priceCents,
            compare_at_price: compareCents,
          };
        });
      } else {
        // Global store search across all categories
        const endpoint = `${config.predictiveSearchUrl || '/search/suggest'}.json`;
        const url = `${endpoint}?q=${encodeURIComponent(
          q
        )}&resources[type]=product,collection,page,article&resources[limit]=6&resources[options][unavailable_products]=show`;

        const res = await fetch(url, { signal: abortController.signal });
        if (!res.ok) throw new Error('Search failed');

        const data = await res.json();
        const rawProducts =
          (data.resources && data.resources.results && data.resources.results.products) || [];

        displayProducts = rawProducts.map((p) => ({
          id: p.id,
          title: p.title,
          vendor: p.vendor || '',
          url: p.url,
          image: p.image || '',
          price: p.price ? Math.round(Number(p.price) * 100) : 0,
          compare_at_price: p.compare_at_price ? Math.round(Number(p.compare_at_price) * 100) : 0,
        }));
      }

      loading.hidden = true;

      if (!displayProducts.length) {
        if (empty) {
          empty.hidden = false;
          if (emptyText) {
            if (selectedCategory) {
              emptyText.innerHTML = `No products found for "<strong>${escapeHtml(
                q
              )}</strong>" in <strong>${escapeHtml(categoryTitle)}</strong>.`;
            } else {
              emptyText.textContent = strings.noResults || 'No results found.';
            }
          }
        }
        announceToScreenReader(
          selectedCategory
            ? `No products found for ${q} in ${categoryTitle}.`
            : strings.noResults || 'No results found.'
        );
        return;
      }

      // Render product items
      renderProducts(displayProducts, q, selectedCategory, categoryTitle);
    } catch (err) {
      if (err.name !== 'AbortError') {
        if (loading) loading.hidden = true;
        if (empty) {
          empty.hidden = false;
          if (emptyText) emptyText.textContent = strings.noResults || 'No results found.';
        }
      }
    }
  };

  const renderProducts = (products, query, selectedCategory = '', categoryTitle = '') => {
    if (!results) return;

    selectedIndex = -1;
    let html = '';

    products.forEach((prod, index) => {
      const img = prod.image
        ? `<img class="search-modal__item-img" src="${escapeHtml(
            prod.image
          )}" alt="${escapeHtml(prod.title)}" width="54" height="72" loading="lazy">`
        : `<div class="search-modal__item-placeholder" aria-hidden="true">${uniquePlaceholderHtml(config.placeholderHtml)}</div>`;

      const vendor = prod.vendor
        ? `<span class="search-modal__item-vendor">${escapeHtml(prod.vendor)}</span>`
        : '';

      const priceVal = Number(prod.price || 0);
      const compareVal = Number(prod.compare_at_price || 0);
      const isSale = compareVal > priceVal;

      let priceHtml = '';
      if (priceVal > 0) {
        priceHtml = `
          <div class="search-modal__item-pricing">
            <span class="search-modal__item-price ${isSale ? 'search-modal__item-price--sale' : ''}">
              ${formatMoney(priceVal)}
            </span>
            ${
              isSale
                ? `<span class="search-modal__item-compare-price">${formatMoney(compareVal)}</span>`
                : ''
            }
          </div>
        `;
      }

      html += `
        <a href="${escapeHtml(prod.url)}" class="search-modal__item" role="option" id="searchResult-${index}" data-product-title="${escapeHtml(prod.title)}">
          <div class="search-modal__item-media">
            ${img}
          </div>
          <div class="search-modal__item-content">
            ${vendor}
            <span class="search-modal__item-title">${escapeHtml(prod.title)}</span>
            ${priceHtml}
          </div>
        </a>
      `;
    });

    results.innerHTML = html;
    results.hidden = false;

    // View all link
    if (footer && viewAll) {
      let targetUrl = '';
      if (selectedCategory) {
        targetUrl = `${config.rootUrl.replace(/\/$/, '')}/collections/${encodeURIComponent(selectedCategory)}`;
        if (viewAllText) {
          viewAllText.textContent = `View all in ${categoryTitle} (${products.length})`;
        }
      } else {
        targetUrl = `${config.searchUrl || '/search'}?q=${encodeURIComponent(query)}`;
        if (viewAllText) {
          viewAllText.textContent = `${strings.viewAllResults || 'View all results'} (${products.length}+)`;
        }
      }
      viewAll.setAttribute('href', targetUrl);
      footer.hidden = false;
    }

    announceToScreenReader(`${products.length} products found for ${query}.`);
  };

  const showInitialState = () => {
    if (loading) loading.hidden = true;
    if (results) {
      results.hidden = true;
      results.innerHTML = '';
    }
    if (empty) empty.hidden = true;
    if (footer) footer.hidden = true;
    if (initialState) initialState.hidden = false;
    renderRecentSearches();
  };

  const handleInputChange = () => {
    if (!input) return;
    const val = input.value;
    if (clearBtn) clearBtn.hidden = !val;

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      performSearch(val);
    }, 250);
  };

  if (input) {
    input.addEventListener('input', handleInputChange);

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeModal();
        return;
      }

      const items = results ? results.querySelectorAll('.search-modal__item') : [];
      if (!items.length) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIndex = (selectedIndex + 1) % items.length;
        updateItemFocus(items);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIndex = (selectedIndex - 1 + items.length) % items.length;
        updateItemFocus(items);
      } else if (e.key === 'Enter' && selectedIndex >= 0 && items[selectedIndex]) {
        e.preventDefault();
        saveRecentSearch(input.value);
        items[selectedIndex].click();
      }
    });
  }

  const updateItemFocus = (items) => {
    items.forEach((item, idx) => {
      if (idx === selectedIndex) {
        item.classList.add('is-focused');
        item.scrollIntoView({ block: 'nearest' });
        input.setAttribute('aria-activedescendant', item.id);
      } else {
        item.classList.remove('is-focused');
      }
    });
  };

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (input) {
        input.value = '';
        input.focus();
        showInitialState();
        clearBtn.hidden = true;
      }
    });
  }

  if (form) {
    form.addEventListener('submit', () => {
      if (input && input.value) {
        saveRecentSearch(input.value);
      }
    });
  }

  if (results) {
    results.addEventListener('click', (e) => {
      const item = e.target.closest('.search-modal__item');
      if (item && input && input.value) {
        saveRecentSearch(input.value);
      }
    });
  }

  // Voice Search Web Speech API
  const setupVoiceSearch = () => {
    if (!voiceBtn) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      voiceBtn.hidden = true;
      return;
    }

    let recognition = null;
    let isListening = false;

    voiceBtn.addEventListener('click', () => {
      if (isListening && recognition) {
        recognition.stop();
        return;
      }

      try {
        recognition = new SpeechRecognition();
        recognition.lang = document.documentElement.lang || 'en-US';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
          isListening = true;
          voiceBtn.classList.add('is-listening');
          voiceBtn.setAttribute('aria-label', strings.voiceListening || 'Listening...');
          announceToScreenReader(strings.voiceListening || 'Listening...');
        };

        recognition.onresult = (event) => {
          const transcript = event.results[0][0].transcript;
          if (transcript && input) {
            input.value = transcript;
            handleInputChange();
          }
        };

        recognition.onerror = () => {
          announceToScreenReader(strings.voiceError || 'Voice search error');
        };

        recognition.onend = () => {
          isListening = false;
          voiceBtn.classList.remove('is-listening');
          voiceBtn.setAttribute('aria-label', strings.voiceSearch || 'Voice search');
        };

        recognition.start();
      } catch (_) {
        voiceBtn.classList.remove('is-listening');
      }
    });
  };

  setupVoiceSearch();

  // Modal element click handler: close button or clicking outside the card (overlay / backdrop)
  modal.addEventListener('click', (e) => {
    if (modal.hidden) return;
    const isCloseBtn = e.target.closest('[data-search-close]');
    const isInsideCard = e.target.closest('.search-modal__card');
    if (isCloseBtn || !isInsideCard) {
      e.preventDefault();
      closeModal();
    }
  });

  // Global listeners & Triggers
  document.addEventListener('click', (e) => {
    if (isClosing) return;

    // Check if clicked a trigger to open search
    const trigger = e.target.closest(
      '[data-search-trigger], #headerSearchInput, #mobileSearchTrigger, #headerSearchBtn, .drawer-search-form input, .header-search__input'
    );
    if (trigger && modal.hidden) {
      e.preventDefault();
      openModal(trigger);
      return;
    }

    // Check if clicked close trigger anywhere
    if (e.target.closest('[data-search-close]')) {
      e.preventDefault();
      closeModal();
      return;
    }

    // Close when clicking outside modal card (overlay / backdrop) while modal is open
    if (!modal.hidden && !e.target.closest('.search-modal__card')) {
      e.preventDefault();
      closeModal();
      return;
    }

    // Close category dropdown if clicked outside
    if (categoryMenu && !categoryMenu.hidden && !e.target.closest('#searchModalCategory')) {
      closeCategoryMenu();
    }
  });

  // Keyboard navigation & shortcuts
  document.addEventListener('keydown', (e) => {
    // Open with Ctrl+K or Cmd+K
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.hidden || isClosing) openModal();
      else closeModal();
      return;
    }

    // Trigger opening when navigating on search input via keyboard
    if (modal.hidden || isClosing) {
      if (isClosing) return;

      const searchTriggerInput = e.target.closest('#headerSearchInput, .header-search__input');
      if (searchTriggerInput) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openModal(searchTriggerInput);
          return;
        }
      }

      if (e.key === '/') {
        const activeTag = (document.activeElement && document.activeElement.tagName) || '';
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          e.preventDefault();
          openModal();
          return;
        }
      }
      return;
    }

    // When modal is open:
    // Close with Escape
    if (e.key === 'Escape') {
      e.preventDefault();
      if (categoryMenu && !categoryMenu.hidden) {
        closeCategoryMenu();
      } else {
        closeModal();
      }
      return;
    }

    // Focus trap inside modal for accessibility
    if (e.key === 'Tab') {
      const focusable = Array.from(
        modal.querySelectorAll(
          'button:not([disabled]):not([hidden]), a[href]:not([hidden]), input:not([disabled]):not([hidden]), [tabindex="0"]'
        )
      ).filter((el) => el.offsetParent !== null);

      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
})();
