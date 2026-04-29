(() => {
  const ROOT_SELECTOR = '[data-header-root]';
  const OPEN_CLASS = 'is-open';
  const SCROLL_LOCK_CLASS = 'header-scroll-lock';
  const DRAWER_TRANSITION_MS = 260;
  const PREDICTIVE_MIN_CHARS_DEFAULT = 3;

  const PREDICTIVE_GROUPS = [
    { datasetKey: null, type: 'product', key: 'products', label: 'Products' },
    { datasetKey: 'predictiveShowCollections', type: 'collection', key: 'collections', label: 'Collections' },
    { datasetKey: 'predictiveShowArticles', type: 'article', key: 'articles', label: 'Blog posts' },
    { datasetKey: 'predictiveShowPages', type: 'page', key: 'pages', label: 'Pages' },
  ];

  let openOverlayCount = 0;
  let scrollbarCompensation = 0;

  const setScrollbarCompensation = () => {
    const width = window.innerWidth - document.documentElement.clientWidth;
    scrollbarCompensation = Math.max(width, 0);
    document.documentElement.style.setProperty('--header-scrollbar-compensation', `${scrollbarCompensation}px`);
  };

  const clearScrollbarCompensation = () => {
    scrollbarCompensation = 0;
    document.documentElement.style.removeProperty('--header-scrollbar-compensation');
  };

  const lockScroll = () => {
    if (openOverlayCount === 0) {
      setScrollbarCompensation();
    }
    openOverlayCount += 1;
    document.documentElement.classList.add(SCROLL_LOCK_CLASS);
    document.body.classList.add(SCROLL_LOCK_CLASS);
  };

  const unlockScroll = () => {
    openOverlayCount = Math.max(openOverlayCount - 1, 0);
    if (openOverlayCount === 0) {
      document.documentElement.classList.remove(SCROLL_LOCK_CLASS);
      document.body.classList.remove(SCROLL_LOCK_CLASS);
      clearScrollbarCompensation();
    }
  };

  const debounce = (callback, waitMs) => {
    let timeoutId;

    return (...args) => {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
      timeoutId = window.setTimeout(() => {
        callback(...args);
      }, waitMs);
    };
  };

  const escapeHtml = (value) =>
    String(value || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');

  const parsePredictiveBoolean = (value, fallback = true) => {
    if (value === undefined || value === null || value === '') {
      return fallback;
    }
    return value === 'true';
  };

  const getPredictiveGroups = (predictiveForm) =>
    PREDICTIVE_GROUPS.filter((group) => {
      if (!group.datasetKey) {
        return true;
      }
      return parsePredictiveBoolean(predictiveForm?.dataset?.[group.datasetKey], true);
    });

  const buildPredictiveMarkup = (results, groups) => {
    const chunks = [];

    groups.forEach((group) => {
      const items = results?.[group.key];
      if (!Array.isArray(items) || items.length === 0) {
        return;
      }

      const listItems = items
        .map((item) => {
          const title = escapeHtml(item?.title || item?.text || '');
          const url = escapeHtml(item?.url || '#');
          return `<li><a href="${url}" class="header-search-results-group__item">${title}</a></li>`;
        })
        .join('');

      chunks.push(
        `<section class="header-search-results-group">
          <h3 class="header-search-results-group__title">${escapeHtml(group.label)}</h3>
          <ul class="header-search-results-group__list" role="list">${listItems}</ul>
        </section>`
      );
    });

    return chunks.join('');
  };

  const bindHeader = (root) => {
    if (!root || root.dataset.headerInitialized === 'true') {
      return;
    }
    root.dataset.headerInitialized = 'true';

    const transparentEnabled = root.dataset.transparentEnabled === 'true';
    const stickyEnabled = root.classList.contains('header-section--sticky');
    const headerInner = root.querySelector('[data-header-inner]');
    const sectionContainer = root.closest('.shopify-section-header');

    const drawer = root.querySelector('[data-header-drawer]');
    const drawerOpenButtons = root.querySelectorAll('[data-header-drawer-open]');
    const drawerCloseButtons = drawer?.querySelectorAll('[data-header-drawer-close]') || [];
    const drawerOverlay = drawer?.querySelector('.header-drawer__overlay') || null;
    const megaDrawerList = drawer?.querySelector('[data-header-mega-drawer-list]') || null;

    const searchDrawer = root.querySelector('[data-header-search-drawer]');
    const searchOpenButtons = root.querySelectorAll('[data-header-search-open]');
    const searchCloseButtons = searchDrawer?.querySelectorAll('[data-header-search-close]') || [];
    const searchOverlay = searchDrawer?.querySelector('.header-search-drawer__overlay') || null;
    const predictiveRoots = Array.from(root.querySelectorAll('[data-header-predictive-root]'));
    const searchPredictiveInput = searchDrawer?.querySelector('[data-header-predictive-input]') || null;
    const megaConfig = root.querySelector('[data-header-mega-config]');
    const megaTriggerItems = Array.from(root.querySelectorAll('[data-header-mega-trigger]'));
    let megaPanels = [];

    let drawerLastFocusedElement = null;
    let searchLastFocusedElement = null;
    let megaCloseTimeoutId = null;
    let activeMegaPanelId = '';
    let stickyTopOffset = 0;
    let stickyActivationOffset = 0;
    let stickyIsActive = false;
    let stickyScrollFrameId = null;

    const MEGA_CLOSE_DELAY_MS = 120;
    const STICKY_EXIT_THRESHOLD_PX = 4;

    const setFitMegaPanelPosition = (triggerItem) => {
      if (!headerInner || !triggerItem) {
        return;
      }

      const widthMode = triggerItem.dataset.headerMegaWidthMode;
      if (widthMode !== 'fit') {
        return;
      }

      const panel = triggerItem.querySelector('.header-mega');
      const triggerLink = triggerItem.querySelector('.header-menu__link');
      if (!panel || !triggerLink) {
        return;
      }

      const innerRect = headerInner.getBoundingClientRect();
      const triggerRect = triggerLink.getBoundingClientRect();
      const panelWidth = panel.offsetWidth;

      if (!innerRect.width || !panelWidth) {
        return;
      }

      const desiredLeft = triggerRect.left - innerRect.left;
      const maxLeft = Math.max(innerRect.width - panelWidth, 0);
      const clampedLeft = Math.min(Math.max(desiredLeft, 0), maxLeft);
      triggerItem.style.setProperty('--header-mega-fit-left', `${clampedLeft}px`);
    };

    const positionFitMegaPanels = () => {
      const fitTriggerItems = root.querySelectorAll('.header-menu__item--has-mega[data-header-mega-width-mode="fit"]');
      fitTriggerItems.forEach((triggerItem) => {
        setFitMegaPanelPosition(triggerItem);
      });
    };

    const hydrateMegaBlocks = () => {
      if (!megaTriggerItems.length) {
        return;
      }

      if (megaConfig) {
        megaTriggerItems.forEach((triggerItem) => {
          const inlinePanel = triggerItem.querySelector('[data-header-mega-panel]');
          if (!inlinePanel) {
            return;
          }
          megaConfig.append(inlinePanel);
        });
      }

      if (megaDrawerList && megaDrawerList.childElementCount === 0) {
        megaTriggerItems.forEach((triggerItem) => {
          const template = triggerItem.querySelector('template[data-header-mega-drawer-template]');
          if (!template?.content) {
            return;
          }
          megaDrawerList.append(template.content.cloneNode(true));
        });
      }
    };

    hydrateMegaBlocks();
    megaPanels = Array.from(megaConfig?.querySelectorAll('[data-header-mega-panel]') || []);
    positionFitMegaPanels();

    const onResize = debounce(() => {
      positionFitMegaPanels();
      refreshStickyState();
    }, 120);
    window.addEventListener('resize', onResize);

    const fitTriggerItems = Array.from(root.querySelectorAll('.header-menu__item--has-mega[data-header-mega-width-mode="fit"]'));
    fitTriggerItems.forEach((triggerItem) => {
      triggerItem.addEventListener('mouseenter', () => {
        setFitMegaPanelPosition(triggerItem);
      });

      triggerItem.addEventListener('focusin', () => {
        setFitMegaPanelPosition(triggerItem);
      });
    });

    const setExpanded = (elements, expanded) => {
      elements.forEach((element) => {
        element.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      });
    };

    const clearMegaCloseTimeout = () => {
      if (megaCloseTimeoutId) {
        window.clearTimeout(megaCloseTimeoutId);
        megaCloseTimeoutId = null;
      }
    };

    const setMegaTriggerExpanded = () => {
      megaTriggerItems.forEach((triggerItem) => {
        const triggerLink = triggerItem.querySelector('[data-header-mega-trigger-link]');
        if (!triggerLink) {
          return;
        }

        const isExpanded = triggerItem.dataset.headerMegaTrigger === activeMegaPanelId;
        triggerLink.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
      });
    };

    const closeMegaPanel = () => {
      if (!megaConfig) {
        return;
      }

      clearMegaCloseTimeout();
      activeMegaPanelId = '';
      megaConfig.classList.remove(OPEN_CLASS);
      megaConfig.setAttribute('aria-hidden', 'true');

      megaPanels.forEach((panel) => {
        panel.classList.remove(OPEN_CLASS);
      });

      setMegaTriggerExpanded();

      window.setTimeout(() => {
        if (!megaConfig.classList.contains(OPEN_CLASS)) {
          megaConfig.hidden = true;
        }
      }, 180);
    };

    const syncOverlaySectionState = () => {
      if (!sectionContainer) {
        return;
      }

      const hasDrawerOpen = !!drawer && (drawer.classList.contains(OPEN_CLASS) || !drawer.hidden);
      const hasSearchOpen = !!searchDrawer && (searchDrawer.classList.contains(OPEN_CLASS) || !searchDrawer.hidden);
      sectionContainer.classList.toggle('is-overlay-open', hasDrawerOpen || hasSearchOpen);
    };

    const measureStickyTopOffset = () => {
      if (!stickyEnabled || !sectionContainer) {
        return;
      }

      const sectionRect = sectionContainer.getBoundingClientRect();
      const headerHeight = Math.ceil(root.getBoundingClientRect().height);
      stickyTopOffset = sectionRect.top + window.scrollY;
      stickyActivationOffset = stickyTopOffset + headerHeight;
    };

    const applyStickyState = (currentScrollY = window.scrollY) => {
      if (!stickyEnabled || !sectionContainer) {
        return;
      }

      const shouldStick = stickyIsActive
        ? currentScrollY > Math.max(stickyActivationOffset - STICKY_EXIT_THRESHOLD_PX, 0)
        : currentScrollY >= stickyActivationOffset;
      if (shouldStick === stickyIsActive) {
        return;
      }

      stickyIsActive = shouldStick;
      if (shouldStick) {
        sectionContainer.style.height = `${Math.ceil(root.getBoundingClientRect().height)}px`;
        root.classList.add('is-stuck');
        return;
      }

      root.classList.remove('is-stuck');
      sectionContainer.style.height = '';
    };

    const scheduleStickyState = () => {
      if (!stickyEnabled || !sectionContainer) {
        return;
      }

      if (stickyScrollFrameId) {
        return;
      }

      stickyScrollFrameId = window.requestAnimationFrame(() => {
        stickyScrollFrameId = null;
        applyStickyState(window.scrollY);
      });
    };

    const refreshStickyState = () => {
      if (!stickyEnabled || !sectionContainer) {
        return;
      }

      measureStickyTopOffset();
      stickyIsActive = root.classList.contains('is-stuck');
      applyStickyState(window.scrollY);
    };

    const openMegaPanel = (panelId) => {
      if (!megaConfig || !panelId) {
        return;
      }

      clearMegaCloseTimeout();
      activeMegaPanelId = panelId;

      let hasActivePanel = false;
      megaPanels.forEach((panel) => {
        const isActive = panel.dataset.headerMegaPanel === panelId;
        panel.classList.toggle(OPEN_CLASS, isActive);
        if (isActive) {
          hasActivePanel = true;
        }
      });

      if (!hasActivePanel) {
        activeMegaPanelId = '';
        setMegaTriggerExpanded();
        return;
      }

      megaConfig.hidden = false;
      megaConfig.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => {
        megaConfig.classList.add(OPEN_CLASS);
      });
      setMegaTriggerExpanded();
    };

    const queueCloseMegaPanel = () => {
      if (!megaConfig || !megaConfig.classList.contains(OPEN_CLASS)) {
        return;
      }

      clearMegaCloseTimeout();
      megaCloseTimeoutId = window.setTimeout(closeMegaPanel, MEGA_CLOSE_DELAY_MS);
    };

    const isFocusInsideMegaSystem = (target) => {
      if (!target || !(target instanceof Node)) {
        return false;
      }

      if (megaConfig?.contains(target)) {
        return true;
      }

      return megaTriggerItems.some((triggerItem) => triggerItem.contains(target));
    };

    const openDrawer = (trigger) => {
      if (!drawer || drawer.classList.contains(OPEN_CLASS)) {
        return;
      }

      closeMegaPanel();
      drawerLastFocusedElement = trigger || document.activeElement;
      drawer.hidden = false;
      requestAnimationFrame(() => {
        drawer.classList.add(OPEN_CLASS);
      });
      syncOverlaySectionState();
      setExpanded(drawerOpenButtons, true);
      lockScroll();

      const firstFocusable = drawer.querySelector('a, button, summary, input, [tabindex]:not([tabindex="-1"])');
      if (firstFocusable) {
        firstFocusable.focus();
      }
    };

    const closeDrawer = () => {
      if (!drawer || !drawer.classList.contains(OPEN_CLASS)) {
        return;
      }

      drawer.classList.remove(OPEN_CLASS);
      setExpanded(drawerOpenButtons, false);
      window.setTimeout(() => {
        drawer.hidden = true;
        syncOverlaySectionState();
      }, DRAWER_TRANSITION_MS);
      unlockScroll();

      if (drawerLastFocusedElement && typeof drawerLastFocusedElement.focus === 'function') {
        drawerLastFocusedElement.focus();
      }
    };

    const openSearch = (trigger) => {
      if (!searchDrawer || searchDrawer.classList.contains(OPEN_CLASS)) {
        return;
      }

      closeMegaPanel();
      searchLastFocusedElement = trigger || document.activeElement;
      searchDrawer.hidden = false;
      requestAnimationFrame(() => {
        searchDrawer.classList.add(OPEN_CLASS);
      });
      syncOverlaySectionState();
      setExpanded(searchOpenButtons, true);
      lockScroll();

      if (searchPredictiveInput) {
        searchPredictiveInput.focus();
      }
    };

    const closeSearch = () => {
      if (!searchDrawer || !searchDrawer.classList.contains(OPEN_CLASS)) {
        return;
      }

      searchDrawer.classList.remove(OPEN_CLASS);
      setExpanded(searchOpenButtons, false);
      window.setTimeout(() => {
        searchDrawer.hidden = true;
        syncOverlaySectionState();
      }, DRAWER_TRANSITION_MS);
      unlockScroll();

      if (searchLastFocusedElement && typeof searchLastFocusedElement.focus === 'function') {
        searchLastFocusedElement.focus();
      }
    };

    const closeSiblingDrawerDetails = (openedDetails) => {
      if (!openedDetails || !openedDetails.open) {
        return;
      }

      const parentItem = openedDetails.parentElement;
      const parentList = parentItem?.parentElement;
      if (!parentList) {
        return;
      }

      const isDrawerListLevel =
        parentList.classList.contains('header-drawer__list') || parentList.classList.contains('header-drawer__sublist');
      if (!isDrawerListLevel) {
        return;
      }

      Array.from(parentList.children).forEach((listItem) => {
        const siblingDetails = listItem.firstElementChild;
        if (!(siblingDetails instanceof HTMLDetailsElement) || siblingDetails === openedDetails) {
          return;
        }

        if (siblingDetails.open) {
          siblingDetails.open = false;
        }

        siblingDetails.querySelectorAll('details[open]').forEach((nestedDetails) => {
          nestedDetails.open = false;
        });
      });
    };

    drawerOpenButtons.forEach((button) => {
      button.addEventListener('click', () => openDrawer(button));
    });

    drawerCloseButtons.forEach((button) => {
      button.addEventListener('click', closeDrawer);
    });

    if (drawerOverlay) {
      drawerOverlay.addEventListener('click', closeDrawer);
    }

    if (drawer) {
      drawer.addEventListener('toggle', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLDetailsElement) || !target.open) {
          return;
        }
        closeSiblingDrawerDetails(target);
      }, true);
    }

    searchOpenButtons.forEach((button) => {
      button.addEventListener('click', () => openSearch(button));
    });

    searchCloseButtons.forEach((button) => {
      button.addEventListener('click', closeSearch);
    });

    if (searchOverlay) {
      searchOverlay.addEventListener('click', closeSearch);
    }

    syncOverlaySectionState();
    if (stickyEnabled) {
      refreshStickyState();
      window.addEventListener('scroll', scheduleStickyState, { passive: true });
    }

    if (megaConfig && megaPanels.length > 0 && megaTriggerItems.length > 0) {
      megaTriggerItems.forEach((triggerItem) => {
        const panelId = triggerItem.dataset.headerMegaTrigger;
        if (!panelId) {
          return;
        }

        triggerItem.addEventListener('mouseenter', () => {
          openMegaPanel(panelId);
        });

        triggerItem.addEventListener('mouseleave', () => {
          queueCloseMegaPanel();
        });

        triggerItem.addEventListener('focusin', () => {
          openMegaPanel(panelId);
        });

        triggerItem.addEventListener('focusout', (event) => {
          if (!isFocusInsideMegaSystem(event.relatedTarget)) {
            queueCloseMegaPanel();
          }
        });
      });

      megaConfig.addEventListener('mouseenter', () => {
        clearMegaCloseTimeout();
      });

      megaConfig.addEventListener('mouseleave', () => {
        queueCloseMegaPanel();
      });

      megaConfig.addEventListener('focusin', () => {
        clearMegaCloseTimeout();
      });

      megaConfig.addEventListener('focusout', (event) => {
        if (!isFocusInsideMegaSystem(event.relatedTarget)) {
          queueCloseMegaPanel();
        }
      });

      root.addEventListener('mouseleave', () => {
        queueCloseMegaPanel();
      });

      setMegaTriggerExpanded();
    }

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (megaConfig?.classList.contains(OPEN_CLASS)) {
        closeMegaPanel();
        return;
      }
      if (searchDrawer?.classList.contains(OPEN_CLASS)) {
        closeSearch();
      } else if (drawer?.classList.contains(OPEN_CLASS)) {
        closeDrawer();
      }
    });

    if (transparentEnabled) {
      const updateTransparentState = () => {
        const scrolledThreshold = stickyEnabled ? stickyActivationOffset : 8;
        if (window.scrollY >= scrolledThreshold) {
          root.classList.add('is-scrolled');
        } else {
          root.classList.remove('is-scrolled');
        }
      };

      updateTransparentState();
      window.addEventListener('scroll', updateTransparentState, { passive: true });
    }

    predictiveRoots.forEach((predictiveRoot) => {
      const predictiveForm = predictiveRoot.querySelector('[data-header-predictive-form]');
      const predictiveInput = predictiveRoot.querySelector('[data-header-predictive-input]');
      const predictiveResults = predictiveRoot.querySelector('[data-header-predictive-results]');
      const predictiveStatus = predictiveRoot.querySelector('[data-header-predictive-status]');
      if (!predictiveForm || !predictiveInput || !predictiveResults || !predictiveStatus) {
        return;
      }

      const isInlineMode = predictiveRoot.dataset.predictiveMode === 'inline';
      const limit = Number.parseInt(predictiveForm.dataset.predictiveLimit || '6', 10) || 6;
      const minChars = Number.parseInt(
        predictiveForm.dataset.predictiveMinChars || String(PREDICTIVE_MIN_CHARS_DEFAULT),
        10
      ) || PREDICTIVE_MIN_CHARS_DEFAULT;
      const activeGroups = getPredictiveGroups(predictiveForm);
      const resourceTypes = activeGroups.map((group) => group.type).join(',');
      let predictiveRequestToken = 0;

      const setStatus = (message) => {
        predictiveStatus.textContent = message || '';
      };

      const clearResults = () => {
        predictiveResults.innerHTML = '';
        predictiveRoot.classList.remove('has-results');
      };

      const renderEmptyState = (query) => {
        predictiveResults.innerHTML =
          `<section class="header-search-results-group"><p class="header-search-results-group__item">No results for "${escapeHtml(
            query
          )}".</p></section>`;
        predictiveRoot.classList.add('has-results');
      };

      const runPredictiveSearch = debounce(async (query) => {
        const trimmedQuery = query.trim();
        const requestToken = ++predictiveRequestToken;

        if (trimmedQuery.length < minChars) {
          clearResults();
          setStatus('');
          return;
        }

        setStatus('Searching...');

        const params = new URLSearchParams({
          q: trimmedQuery,
          'resources[type]': resourceTypes || 'product',
          'resources[limit]': String(limit),
          'resources[options][unavailable_products]': 'hide',
        });

        try {
          const response = await fetch(`/search/suggest.json?${params.toString()}`, {
            headers: {
              Accept: 'application/json',
            },
          });

          if (!response.ok) {
            throw new Error(`Predictive search failed with status ${response.status}`);
          }

          const payload = await response.json();
          if (requestToken !== predictiveRequestToken) {
            return;
          }

          const results = payload?.resources?.results;
          const markup = buildPredictiveMarkup(results, activeGroups);

          if (markup) {
            predictiveResults.innerHTML = markup;
            predictiveRoot.classList.add('has-results');
            setStatus('');
          } else {
            renderEmptyState(trimmedQuery);
            setStatus('');
          }
        } catch (error) {
          if (requestToken !== predictiveRequestToken) {
            return;
          }
          clearResults();
          setStatus('Unable to load results. Please press Enter to search.');
        }
      }, 250);

      predictiveInput.addEventListener('input', () => {
        runPredictiveSearch(predictiveInput.value || '');
      });

      predictiveInput.addEventListener('focus', () => {
        const currentValue = predictiveInput.value.trim();
        if (!currentValue || currentValue.length < minChars) {
          clearResults();
          return;
        }

        if (!predictiveResults.innerHTML) {
          runPredictiveSearch(currentValue);
          return;
        }

        predictiveRoot.classList.add('has-results');
      });

      if (isInlineMode) {
        predictiveInput.addEventListener('keydown', (event) => {
          if (event.key === 'Escape') {
            predictiveRoot.classList.remove('has-results');
          }
        });

        predictiveRoot.addEventListener('focusout', (event) => {
          if (!(event.relatedTarget instanceof Node) || !predictiveRoot.contains(event.relatedTarget)) {
            predictiveRoot.classList.remove('has-results');
          }
        });
      }

      predictiveForm.addEventListener('submit', (event) => {
        if (!predictiveInput.value.trim()) {
          event.preventDefault();
        }
      });
    });
  };

  const mountHeaders = (scope = document) => {
    const roots = scope.matches?.(ROOT_SELECTOR) ? [scope] : scope.querySelectorAll(ROOT_SELECTOR);
    roots.forEach((root) => bindHeader(root));
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountHeaders());
  } else {
    mountHeaders();
  }

  document.addEventListener('shopify:section:load', (event) => {
    mountHeaders(event.target);
  });
})();
