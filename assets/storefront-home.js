(() => {
  const body = document.body;
  let header = document.getElementById('siteHeader');
  let overlay = document.getElementById('overlay');
  let drawer = document.getElementById('drawer');
  let drawerTitle = document.getElementById('drawerTitle');
  let drawerBody = document.getElementById('drawerBody');
  let drawerClose = document.getElementById('drawerClose');
  let menuTrigger = document.getElementById('menuTrigger');
  let headerSearchInput = document.getElementById('headerSearchInput');
  let headerSearchResults = document.getElementById('headerSearchResults');
  let searchPanel = document.getElementById('searchPanel');
  let accountTrigger = document.getElementById('accountTrigger');
  let cartTrigger = document.getElementById('cartTrigger');
  let cartCountBadge = document.getElementById('cartCountBadge');
  const cookieTrigger = document.getElementById('cookieTrigger');

  let headerConfigEl = document.getElementById('headerConfigData');
  const footerConfigEl = document.getElementById('footerConfigData');
  let headerConfig = headerConfigEl ? JSON.parse(headerConfigEl.textContent) : {};
  const footerConfig = footerConfigEl ? JSON.parse(footerConfigEl.textContent) : {};
  let strings = headerConfig.strings || {};
  let placeholderSerial = 0;
  const uniquePlaceholderHtml = (html) => {
    if (!html) return '';
    const prefix = `apparel-header-${++placeholderSerial}-`;
    return html.replaceAll('id="', `id="${prefix}`)
      .replaceAll('url(#', `url(#${prefix}`)
      .replaceAll('href="#', `href="#${prefix}`);
  };

  const routes = {
    root: body.dataset.rootUrl || '/',
    cart: body.dataset.cartUrl || '/cart',
    cartAdd: body.dataset.cartAddUrl || '/cart/add',
    cart_add_url: body.dataset.cartAddUrl || '/cart/add.js',
    search: body.dataset.searchUrl || '/search',
    predictiveSearch: body.dataset.predictiveSearchUrl || '/search/suggest',
    allProducts: body.dataset.allProductsUrl || '/collections/all',
    accountLogin: body.dataset.accountLoginUrl || '/account/login',
  };
  window.routes = Object.assign(window.routes || {}, routes);

  window.formatMoney = function (cents) {
    if (typeof Shopify !== 'undefined' && typeof Shopify.formatMoney === 'function') {
      return Shopify.formatMoney(cents);
    }
    const formatString = (document.body && document.body.dataset && document.body.dataset.moneyFormat) || '';
    if (formatString && formatString.includes('{{')) {
      const placeholderRegex = /\{\{\s*(\w+)\s*\}\}/;
      const match = formatString.match(placeholderRegex);
      if (match) {
        const type = match[1];
        let value = '';
        const formatDelimiters = (num, precision, thousands, decimal) => {
          precision = typeof precision === 'undefined' ? 2 : precision;
          thousands = typeof thousands === 'undefined' ? ',' : thousands;
          decimal = typeof decimal === 'undefined' ? '.' : decimal;
          if (isNaN(num) || num == null) return '0';
          num = (num / 100.0).toFixed(precision);
          const parts = num.split('.');
          const dollars = parts[0].replace(/(\d)(?=(\d\d\d)+(?!\d))/g, '$1' + thousands);
          const centsPart = parts[1] ? decimal + parts[1] : '';
          return dollars + centsPart;
        };
        switch (type) {
          case 'amount':
            value = formatDelimiters(cents, 2);
            break;
          case 'amount_no_decimals':
            value = formatDelimiters(cents, 0);
            break;
          case 'amount_with_comma_separator':
            value = formatDelimiters(cents, 2, '.', ',');
            break;
          case 'amount_no_decimals_with_comma_separator':
            value = formatDelimiters(cents, 0, '.', ',');
            break;
          case 'amount_no_decimals_with_space_separator':
            value = formatDelimiters(cents, 0, ' ');
            break;
          case 'amount_with_apostrophe_separator':
            value = formatDelimiters(cents, 2, "'");
            break;
          default:
            value = formatDelimiters(cents, 2);
        }
        return formatString.replace(placeholderRegex, value);
      }
    }
    return new Intl.NumberFormat(document.documentElement.lang || 'en', { style: 'currency', currency: 'USD' }).format((cents || 0) / 100);
  };

  let lastTrigger = null;

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function closeLayers(onDone) {
    document.querySelectorAll('.header-navigation details[open]').forEach((group) => {
      group.open = false;
    });

    const finish = () => {
      if (overlay) overlay.hidden = true;
      if (drawer) {
        drawer.hidden = true;
        drawer.dataset.mode = '';
      }
      if (searchPanel) searchPanel.hidden = true;
      if (headerSearchResults) headerSearchResults.hidden = true;
      document.body.style.overflow = '';
      if (header) header.classList.remove('open');
      if (menuTrigger) menuTrigger.setAttribute('aria-expanded', 'false');
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus();
        lastTrigger = null;
      }
      if (typeof onDone === 'function') onDone();
    };

    const activeEl = (drawer && !drawer.hidden) ? drawer : (searchPanel && !searchPanel.hidden) ? searchPanel : null;
    if (activeEl && window.ThemeAnimations && typeof window.ThemeAnimations.animateClose === 'function') {
      window.ThemeAnimations.animateClose(activeEl, overlay, finish);
    } else {
      finish();
    }
  }

  function openLayer(element, triggerEl, mode) {
    if (!element) return;
    if (window.CartDrawer?.isOpen()) window.CartDrawer.close(false);

    const accountEl = document.querySelector('shopify-account');
    if (accountEl && accountEl.shadowRoot) {
      const accountDialog = accountEl.shadowRoot.querySelector('dialog[open]');
      if (accountDialog && typeof accountDialog.close === 'function') {
        accountDialog.close();
      }
    }

    if (!element.hidden && element.dataset.mode === mode) {
      return;
    }

    const doOpen = () => {
      lastTrigger = triggerEl || document.activeElement;
      if (window.ThemeAnimations && typeof window.ThemeAnimations.animateOpen === 'function') {
        window.ThemeAnimations.animateOpen(element, overlay, mode);
      } else {
        if (overlay) overlay.hidden = false;
        element.hidden = false;
        if (mode) element.dataset.mode = mode;
      }
      document.body.style.overflow = 'hidden';
      if (header) header.classList.add('open');
      if (element === drawer && mode === 'menu' && menuTrigger) {
        menuTrigger.setAttribute('aria-expanded', 'true');
      }
    };

    const isAnyOpen = (drawer && !drawer.hidden) || (searchPanel && !searchPanel.hidden);
    if (isAnyOpen) {
      closeLayers(doOpen);
    } else {
      document.querySelectorAll('.header-navigation details[open]').forEach((group) => {
        group.open = false;
      });
      doOpen();
    }
  }

  function renderMenu() {
    if (!drawerTitle || !drawerBody) return;
    drawerTitle.textContent = strings.menuTitle || 'Menu';
    const template = document.getElementById('drawerMenuTemplate');
    drawerBody.replaceChildren();
    if (!template) return;
    drawerBody.appendChild(template.content.cloneNode(true));
    initDrawerMenuNavigation();
  }

  function initDrawerMenuNavigation() {
    if (!drawerBody) return;
    const rootPanel = drawerBody.querySelector('[data-drawer-panel="root"]');
    if (!rootPanel) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let activeTrigger = null;

    drawerBody.querySelectorAll('[data-drawer-target]').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const targetName = trigger.dataset.drawerTarget;
        const subPanel = drawerBody.querySelector(`[data-drawer-panel="${targetName}"]`);
        if (!subPanel) return;

        activeTrigger = trigger;
        trigger.setAttribute('aria-expanded', 'true');
        subPanel.hidden = false;
        if (!prefersReducedMotion) {
          void subPanel.offsetHeight;
        }
        rootPanel.classList.add('is-under');
        subPanel.classList.add('is-active');

        const backBtn = subPanel.querySelector('[data-drawer-back]');
        if (backBtn) backBtn.focus();
      });
    });

    drawerBody.querySelectorAll('[data-drawer-back]').forEach((backBtn) => {
      backBtn.addEventListener('click', () => {
        const subPanel = backBtn.closest('.drawer-panel--sub');
        if (!subPanel) return;

        subPanel.classList.remove('is-active');
        rootPanel.classList.remove('is-under');

        const hidePanel = () => {
          if (!subPanel.classList.contains('is-active')) {
            subPanel.hidden = true;
          }
        };

        if (prefersReducedMotion) {
          hidePanel();
        } else {
          subPanel.addEventListener('transitionend', hidePanel, { once: true });
          setTimeout(hidePanel, 320);
        }

        if (activeTrigger) {
          activeTrigger.setAttribute('aria-expanded', 'false');
          activeTrigger.focus();
          activeTrigger = null;
        }
      });
    });

    const locTrigger = drawerBody.querySelector('[data-drawer-localization]');
    if (locTrigger) {
      locTrigger.addEventListener('click', () => {
        const headerLocBtn = document.getElementById('localizationTrigger');
        closeLayers(() => {
          if (headerLocBtn) headerLocBtn.click();
        });
      });
    }
  }

  let searchAbortController = null;

  async function renderInlineSearch(query = '') {
    headerSearchResults = document.getElementById('headerSearchResults');
    if (!headerSearchResults) return;
    const q = query.trim();

    if (!q) {
      headerSearchResults.hidden = true;
      headerSearchResults.innerHTML = '';
      return;
    }

    headerSearchResults.hidden = false;
    headerSearchResults.innerHTML = '<p style="color:#666666;font-size:13px;margin:4px 0;">Searching...</p>';

    if (searchAbortController) {
      searchAbortController.abort();
    }
    searchAbortController = new AbortController();

    try {
      const url = `${routes.predictiveSearch}.json?q=${encodeURIComponent(
        q
      )}&resources[type]=product,collection&resources[limit]=5`;
      const response = await fetch(url, { signal: searchAbortController.signal });
      if (!response.ok) return;

      const data = await response.json();
      const products =
        (data.resources && data.resources.results && data.resources.results.products) || [];
      const collections =
        (data.resources && data.resources.results && data.resources.results.collections) || [];

      let html = '';

      if (collections.length > 0) {
        html += `<h3>${escapeHtml(strings.categories || 'Categories')}</h3>`;
        html += collections
          .map((col) => `<a href="${escapeHtml(col.url)}">${escapeHtml(col.title)}</a>`)
          .join('');
      }

      if (products.length > 0) {
        html += `<h3>${escapeHtml(strings.products || 'Products')}</h3>`;
        html += products
          .map((prod) => {
            const img = prod.image
              ? `<img src="${escapeHtml(prod.image)}" alt="${escapeHtml(
                  prod.title
                )}" width="36" height="46" style="object-fit:cover;border-radius:3px;flex-shrink:0;">`
              : `<span aria-hidden="true" style="display:block;width:36px;height:46px;border-radius:3px;overflow:hidden;flex-shrink:0;">${uniquePlaceholderHtml(headerConfig.placeholderHtml)}</span>`;
            const priceCents = prod.price ? Math.round(Number(prod.price) * 100) : 0;
            const price = priceCents > 0
              ? `<span style="margin-left:auto;font-weight:700;color:#e60012;font-size:13px;">${window.formatMoney(
                  priceCents
                )}</span>`
              : '';
            return `<a href="${escapeHtml(prod.url)}">${img}<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(
              prod.title
            )}</span>${price}</a>`;
          })
          .join('');
      }

      if (html) {
        html += `<div style="margin-top:12px;padding-top:10px;border-top:1px solid #f0f0f0;text-align:center;"><a href="${escapeHtml(
          `${routes.search}?q=${encodeURIComponent(q)}`
        )}" style="font-weight:700;color:#e60012;justify-content:center;">${escapeHtml(
          strings.viewAllResults || 'View all search results'
        )} &rarr;</a></div>`;
        headerSearchResults.innerHTML = html;
      } else {
        headerSearchResults.innerHTML = `<p>${escapeHtml(
          strings.noResults || 'No results found.'
        )}</p>`;
      }
    } catch (_err) {
      // Aborted or network error
    }
  }

  function syncMenuWithHero() {
    const hero = document.querySelector('interactive-hero');
    const menuLinks = document.querySelectorAll('.header-menu--desktop .header-menu__link');
    if (!menuLinks.length) return;

    const updateActiveMenu = (title) => {
      const normalized = (title || '').toLowerCase();
      menuLinks.forEach((link) => {
        if (normalized && (link.dataset.menuKey || '').toLowerCase() === normalized) {
          link.classList.add('is-active');
        } else {
          link.classList.remove('is-active');
        }
      });
    };

    menuLinks.forEach((link) => {
      const menuKey = (link.dataset.menuKey || '').toLowerCase();
      if (!menuKey) return;

      link.addEventListener('click', (e) => {
        if (hero && (window.location.pathname === routes.root || window.location.pathname === '')) {
          const panel = hero.querySelector(`.hero-panel[data-title="${menuKey}" i]`);
          if (panel) {
            e.preventDefault();
            updateActiveMenu(menuKey);
            if (typeof hero.setActivePanel === 'function') {
              hero.setActivePanel(panel);
            }
          }
        }
      });
    });

    if (hero) {
      hero.addEventListener('hero:panel-change', (e) => {
        updateActiveMenu(e.detail?.title || '');
      });
    }
  }

  function initDesktopMegaMenuAccessibility() {
    const desktopMenu = document.querySelector('.header-menu--desktop');
    if (!desktopMenu || desktopMenu.dataset.a11yBound === 'true') return;
    desktopMenu.dataset.a11yBound = 'true';

    const topLinks = Array.from(desktopMenu.querySelectorAll(':scope > .header-menu__item > .header-menu__link'));
    const megaItems = Array.from(desktopMenu.querySelectorAll(':scope > .header-menu__item.has-mega-menu'));
    const closeTimers = new WeakMap();

    const syncHeaderMegaState = () => {
      if (!header) return;
      const anyOpen = megaItems.some((item) => item.classList.contains('is-open'));
      header.classList.toggle('mega-menu-open', anyOpen);
    };

    const clearCloseTimer = (item) => {
      const timer = closeTimers.get(item);
      if (timer) {
        clearTimeout(timer);
        closeTimers.delete(item);
      }
    };

    const setExpanded = (item, expanded) => {
      clearCloseTimer(item);
      const link = item.querySelector('.header-menu__link');
      if (expanded) {
        megaItems.forEach((other) => {
          if (other !== item) {
            clearCloseTimer(other);
            other.classList.remove('is-open');
            const otherLink = other.querySelector('.header-menu__link');
            if (otherLink) otherLink.setAttribute('aria-expanded', 'false');
          }
        });
        item.classList.remove('is-dismissed');
      }
      item.classList.toggle('is-open', expanded);
      if (link) link.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      syncHeaderMegaState();
    };

    topLinks.forEach((link, idx) => {
      link.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          const step = event.key === 'ArrowRight' ? 1 : -1;
          const next = topLinks[(idx + step + topLinks.length) % topLinks.length];
          if (next) next.focus();
        }
      });
    });

    megaItems.forEach((item) => {
      const link = item.querySelector('.header-menu__link');
      const panel = item.querySelector('.header-mega-menu');
      if (!link || !panel) return;

      item.addEventListener('mouseenter', () => setExpanded(item, true));
      item.addEventListener('mouseleave', () => {
        clearCloseTimer(item);
        const timer = setTimeout(() => {
          setExpanded(item, false);
          item.classList.remove('is-dismissed');
        }, 140);
        closeTimers.set(item, timer);
      });

      item.addEventListener('focusin', () => {
        if (!item.classList.contains('is-dismissed')) {
          setExpanded(item, true);
        }
      });

      item.addEventListener('focusout', () => {
        requestAnimationFrame(() => {
          if (!item.contains(document.activeElement)) {
            setExpanded(item, false);
            item.classList.remove('is-dismissed');
          }
        });
      });

      link.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === ' ') {
          event.preventDefault();
          setExpanded(item, true);
          const firstTarget = panel.querySelector('a[href], button');
          if (firstTarget) firstTarget.focus();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          item.classList.add('is-dismissed');
          setExpanded(item, false);
        }
      });

      panel.addEventListener('keydown', (event) => {
        const panelLinks = Array.from(panel.querySelectorAll('a[href], button'));
        const activeIdx = panelLinks.indexOf(document.activeElement);
        if (event.key === 'Escape') {
          event.preventDefault();
          item.classList.add('is-dismissed');
          setExpanded(item, false);
          link.focus();
        } else if (event.key === 'ArrowDown' && panelLinks.length) {
          event.preventDefault();
          const next = panelLinks[(activeIdx + 1) % panelLinks.length];
          if (next) next.focus();
        } else if (event.key === 'ArrowUp' && panelLinks.length) {
          event.preventDefault();
          if (activeIdx <= 0) {
            link.focus();
          } else {
            panelLinks[activeIdx - 1].focus();
          }
        }
      });
    });
  }

  function bindHeaderControls() {
    initDesktopMegaMenuAccessibility();
    header = document.getElementById('siteHeader');
    overlay = document.getElementById('overlay');
    drawer = document.getElementById('drawer');
    drawerTitle = document.getElementById('drawerTitle');
    drawerBody = document.getElementById('drawerBody');
    drawerClose = document.getElementById('drawerClose');
    menuTrigger = document.getElementById('menuTrigger');
    headerSearchInput = document.getElementById('headerSearchInput');
    headerSearchResults = document.getElementById('headerSearchResults');
    searchPanel = document.getElementById('searchPanel');
    accountTrigger = document.getElementById('accountTrigger');
    cartTrigger = document.getElementById('cartTrigger');
    cartCountBadge = document.getElementById('cartCountBadge');
    headerConfigEl = document.getElementById('headerConfigData');
    headerConfig = headerConfigEl ? JSON.parse(headerConfigEl.textContent) : {};
    strings = headerConfig.strings || {};

    if (menuTrigger) {
      menuTrigger.addEventListener('click', () => {
        renderMenu();
        openLayer(drawer, menuTrigger, 'menu');
        if (drawerClose) drawerClose.focus();
      });
    }

    const mobileSearchTrigger = document.getElementById('mobileSearchTrigger');
    if (mobileSearchTrigger && !document.getElementById('searchModal')) {
      mobileSearchTrigger.addEventListener('click', () => {
        renderMenu();
        openLayer(drawer, mobileSearchTrigger, 'menu');
        const input = drawer.querySelector('.drawer-search-input');
        if (input) input.focus();
      });
    }

    if (drawerClose) {
      drawerClose.addEventListener('click', closeLayers);
    }

    if (headerSearchInput && !document.getElementById('searchModal')) {
      headerSearchInput.addEventListener('input', (e) => {
        renderInlineSearch(e.target.value);
      });
      headerSearchInput.addEventListener('focus', (e) => {
        if (e.target.value.trim()) {
          renderInlineSearch(e.target.value);
        }
      });
    }

    if (overlay) {
      overlay.addEventListener('click', closeLayers);
    }

    if (accountTrigger) {
      accountTrigger.addEventListener('click', () => {
        if (!drawerTitle || !drawerBody) return;
        drawerTitle.textContent = strings.accountTitle || 'My Account';
        drawerBody.innerHTML = `<div class="drawer-empty"><p>${escapeHtml(
          strings.accountWelcome || 'Welcome'
        )}</p><a class="drawer-cta" href="${escapeHtml(routes.accountLogin)}">${escapeHtml(
          strings.accountCta || 'Sign in or create an account'
        )}</a></div>`;
        openLayer(drawer, accountTrigger, 'account');
        if (drawerClose) drawerClose.focus();
      });
    }

    if (cartTrigger && !window.CartDrawer && !cartTrigger.dataset.bound && cartTrigger.tagName !== 'A') {
      cartTrigger.dataset.bound = 'true';
      cartTrigger.addEventListener('click', () => { window.location.href = routes.cart; });
    }

    syncMenuWithHero();
  }

  const setupAccountModalCoordination = () => {
    const shopifyAccount = document.querySelector('shopify-account');
    if (!shopifyAccount) return;

    const updateAccountPosition = () => {
      const headerEl = document.getElementById('siteHeader');
      if (!headerEl || !shopifyAccount) return;
      if (window.innerWidth > 750) {
        const headerRect = headerEl.getBoundingClientRect();
        const topPos = Math.round(headerRect.bottom + 8);
        shopifyAccount.style.setProperty('--shopify-account-dialog-position-top', `${topPos}px`);
      } else {
        shopifyAccount.style.removeProperty('--shopify-account-dialog-position-top');
      }
    };

    const observeDialog = () => {
      const dialog = shopifyAccount.shadowRoot ? shopifyAccount.shadowRoot.querySelector('dialog') : null;
      if (!dialog) return false;

      const observer = new MutationObserver(() => {
        if (dialog.open) {
          updateAccountPosition();
          document.querySelectorAll('.header-navigation details[open]').forEach((group) => {
            group.open = false;
          });
          const searchResults = document.getElementById('headerSearchResults');
          if (searchResults) searchResults.hidden = true;

          if (window.CartDrawer && typeof window.CartDrawer.close === 'function') {
            window.CartDrawer.close(false);
          }
          if (header) header.classList.add('account-active');
        } else {
          if (header) header.classList.remove('account-active');
        }
      });
      observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });

      window.addEventListener('scroll', () => {
        if (dialog.open) updateAccountPosition();
      }, { passive: true });

      window.addEventListener('resize', () => {
        if (dialog.open) updateAccountPosition();
      }, { passive: true });

      return true;
    };

    if (!observeDialog()) {
      if (typeof customElements !== 'undefined' && customElements.whenDefined) {
        customElements.whenDefined('shopify-account').then(() => {
          setTimeout(observeDialog, 50);
        });
      }
    }
  };

  function syncHeaderHeight() {
    if (!header) {
      document.documentElement.style.removeProperty('--header-navigation-height');
      return;
    }
    const baseHeight = window.innerWidth <= 680 ? 52 : window.innerWidth <= 1023 ? 56 : 64;
    const styles = getComputedStyle(header);
    const top = parseFloat(styles.paddingTop) || 0;
    const bottom = parseFloat(styles.paddingBottom) || 0;
    document.documentElement.style.setProperty('--header-navigation-height', `${baseHeight + top + bottom}px`);
  }

  bindHeaderControls();
  syncHeaderHeight();
  window.addEventListener('resize', syncHeaderHeight, { passive: true });
  setupAccountModalCoordination();

  document.addEventListener('cart:opening', () => {
    const shopifyAccount = document.querySelector('shopify-account');
    if (shopifyAccount && shopifyAccount.shadowRoot) {
      const dialog = shopifyAccount.shadowRoot.querySelector('dialog[open]');
      if (dialog && typeof dialog.close === 'function') {
        dialog.close();
      }
    }
    if (drawer && !drawer.hidden) {
      drawer.hidden = true;
      drawer.dataset.mode = '';
      if (overlay) overlay.hidden = true;
      if (header) header.classList.remove('open');
      if (menuTrigger) menuTrigger.setAttribute('aria-expanded', 'false');
      lastTrigger = null;
    }
  });

  document.addEventListener('cart:refresh', async (event) => {
    if (event.detail?.source === 'cart-page' && typeof event.detail.itemCount === 'number') {
      document.querySelectorAll('#cartCountBadge, [data-cart-count]').forEach((badge) => {
        badge.textContent = String(event.detail.itemCount || 0);
        if (badge.id === 'cartCountBadge') badge.hidden = !(event.detail.itemCount > 0);
      });
      return;
    }
    try {
      const cartJsonUrl = `${routes.root.replace(/\/$/, '')}/cart.js`;
      const response = await fetch(cartJsonUrl, { headers: { Accept: 'application/json' } });
      if (response.ok) {
        const cart = await response.json();
        document.querySelectorAll('#cartCountBadge, [data-cart-count]').forEach((badge) => {
          badge.textContent = String(cart.item_count || 0);
          if (badge.id === 'cartCountBadge') badge.hidden = !(cart.item_count > 0);
        });
      }
    } catch (_) {}
  });

  document.addEventListener('cart:open', () => {
    if (window.CartPage) return;
    if (!window.CartDrawer) window.location.href = routes.cart;
  });

  document.addEventListener('click', (event) => {
    // Close dropdown menus
    document.querySelectorAll('.header-navigation details[open]').forEach((group) => {
      if (!group.parentElement.contains(event.target)) group.open = false;
    });

    // Close predictive search if clicked outside
    const searchWrapper = document.getElementById('headerSearch');
    if (searchWrapper && !searchWrapper.contains(event.target)) {
      if (headerSearchResults) headerSearchResults.hidden = true;
    }

    // Close drawer when link inside drawer is clicked
    if (
      drawer &&
      !drawer.hidden &&
      drawer.dataset.mode === 'menu' &&
      event.target.closest('#drawerBody a')
    ) {
      closeLayers();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const activeSubmenu = drawer && !drawer.hidden && drawer.dataset.mode === 'menu'
        ? drawer.querySelector('.drawer-panel--sub.is-active [data-drawer-back]')
        : null;
      if (activeSubmenu) {
        event.preventDefault();
        activeSubmenu.click();
        return;
      }
      const group = document.activeElement.closest('.header-navigation details[open]');
      closeLayers();
      if (group) group.querySelector('summary').focus();
    }
    const activeLayer =
      drawer && !drawer.hidden ? drawer : searchPanel && !searchPanel.hidden ? searchPanel : null;
    if (event.key !== 'Tab' || !activeLayer) return;
    const focusable = Array.from(
      activeLayer.querySelectorAll(
        'a[href], button, input, select, summary, [tabindex="0"]'
      )
    ).filter((element) => element.getClientRects().length && !element.disabled);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first) return;
    if (
      event.shiftKey &&
      (document.activeElement === first || !activeLayer.contains(document.activeElement))
    ) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  if (cookieTrigger) {
    cookieTrigger.addEventListener('click', () => {
      if (!drawerTitle || !drawerBody) return;
      drawerTitle.textContent = footerConfig.cookieTitle || 'Cookie Settings';
      drawerBody.innerHTML = `<div class="drawer-empty"><p>${escapeHtml(
        footerConfig.cookieMessage || 'Manage your privacy preferences.'
      )}</p><button class="outline-button button button--secondary" id="cookieClose" type="button">${escapeHtml(
        footerConfig.cookieClose || 'Close'
      )}</button></div>`;
      openLayer(drawer, cookieTrigger, 'cookie');
      const cookieCloseBtn = document.getElementById('cookieClose');
      if (cookieCloseBtn) {
        cookieCloseBtn.addEventListener('click', closeLayers);
      }
      if (drawerClose) drawerClose.focus();
    });
  }

  const footerDesktopMedia = window.matchMedia('(min-width: 769px)');
  const footerReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function initFooterAccordions(root = document) {
    const accordions = root.querySelectorAll('.footer-column__details');
    accordions.forEach((details) => {
      if (details.dataset.accordionReady === 'true') return;

      const summary = details.querySelector(':scope > summary');
      const panel = details.querySelector(':scope > [data-footer-accordion-panel]');
      details.dataset.accordionReady = 'true';

      let openFrame = null;
      let closeTimer = null;

      const getDurationMs = () => {
        if (!panel) return 280;
        const raw = getComputedStyle(panel).transitionDuration || '0.28s';
        const parsed = Number.parseFloat(raw) * (raw.includes('ms') ? 1 : 1000);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 280;
      };

      const cancelPending = () => {
        if (openFrame) {
          cancelAnimationFrame(openFrame);
          openFrame = null;
        }
        if (closeTimer) {
          clearTimeout(closeTimer);
          closeTimer = null;
        }
      };

      const finishClose = () => {
        cancelPending();
        if (details.classList.contains('is-open')) return;
        details.open = false;
        details.classList.remove('is-closing');
      };

      const openAccordion = (animate = true) => {
        cancelPending();
        if (!animate || !panel || footerReducedMotion.matches || footerDesktopMedia.matches) {
          details.classList.remove('is-closing');
          details.open = true;
          details.classList.add('is-open');
          return;
        }
        if (details.open && details.classList.contains('is-open')) return;
        details.classList.remove('is-closing');
        if (!details.open) {
          details.open = true;
          void panel.offsetHeight;
        }
        openFrame = requestAnimationFrame(() => {
          openFrame = null;
          details.classList.add('is-open');
        });
      };

      const closeAccordion = (animate = true) => {
        cancelPending();
        if (!details.open && !details.classList.contains('is-open')) {
          details.classList.remove('is-closing');
          return;
        }
        if (!animate || !panel || footerReducedMotion.matches) {
          details.classList.remove('is-open', 'is-closing');
          details.open = false;
          return;
        }
        if (details.classList.contains('is-closing') && !details.classList.contains('is-open')) return;
        const durationMs = getDurationMs();
        details.classList.remove('is-open');
        details.classList.add('is-closing');
        closeTimer = setTimeout(finishClose, durationMs + 80);
      };

      if (panel) {
        panel.addEventListener('transitionend', (event) => {
          if (event.target !== panel || event.propertyName !== 'grid-template-rows') return;
          if (details.classList.contains('is-closing') && !details.classList.contains('is-open')) {
            finishClose();
          }
        });
      }

      if (summary) {
        summary.addEventListener('click', (event) => {
          event.preventDefault();
          if (footerDesktopMedia.matches) return;
          if (details.open && !details.classList.contains('is-closing')) {
            closeAccordion(true);
          } else {
            openAccordion(true);
          }
        });
      }

      details._footerAccordionCtrl = {
        open: openAccordion,
        syncViewport: (isDesktop) => {
          if (isDesktop) {
            openAccordion(false);
          } else {
            closeAccordion(false);
          }
        }
      };

      details._footerAccordionCtrl.syncViewport(footerDesktopMedia.matches);
    });
  }

  initFooterAccordions();
  footerDesktopMedia.addEventListener('change', (event) => {
    document.querySelectorAll('.footer-column__details').forEach((details) => {
      details._footerAccordionCtrl?.syncViewport(event.matches);
    });
  });

  function handleScroll() {
    const isScrolled = window.scrollY > 15;
    if (header) {
      header.classList.toggle('scrolled', isScrolled);
    }
    document.body.classList.toggle('scrolled', isScrolled);
  }

  window.addEventListener('scroll', handleScroll, { passive: true });
  handleScroll();

  document.addEventListener('shopify:section:load', (event) => {
    if (event.target.querySelector('#siteHeader')) {
      body.style.overflow = '';
      lastTrigger = null;
      bindHeaderControls();
      syncHeaderHeight();
      handleScroll();
    }
    if (event.target.querySelector('.footer-column__details')) {
      initFooterAccordions(event.target);
    }
  });

  document.addEventListener('shopify:block:select', (event) => {
    const footerDetails = event.target.closest?.('.footer-column__details') || event.target.querySelector?.('.footer-column__details');
    if (footerDetails) {
      initFooterAccordions(footerDetails.parentElement || document);
      footerDetails._footerAccordionCtrl?.open(true);
    }
    const menuBlock = event.target.closest?.('.header-menu__item.has-mega-menu') || event.target.querySelector?.('.header-menu__item.has-mega-menu');
    const promoEl = event.target.closest?.('.header-menu-promo') || event.target.querySelector?.('.header-menu-promo');
    const menuItemKey = menuBlock?.dataset.megaMenuItem || promoEl?.dataset.promoMenu;
    if (!menuItemKey) return;
    const desktopItem = document.querySelector(`.header-menu--desktop > .header-menu__item.has-mega-menu[data-mega-menu-item="${CSS.escape(menuItemKey)}"]`);
    if (desktopItem) {
      desktopItem.classList.remove('is-dismissed');
      desktopItem.classList.add('is-open');
      const link = desktopItem.querySelector('.header-menu__link');
      if (link) link.setAttribute('aria-expanded', 'true');
      if (header) header.classList.add('mega-menu-open');
    }
  });

  document.addEventListener('shopify:block:deselect', (event) => {
    const menuBlock = event.target.closest?.('.header-menu__item.has-mega-menu') || event.target.querySelector?.('.header-menu__item.has-mega-menu');
    const promoEl = event.target.closest?.('.header-menu-promo') || event.target.querySelector?.('.header-menu-promo');
    if (!menuBlock && !promoEl) return;
    document.querySelectorAll('.header-menu--desktop > .header-menu__item.has-mega-menu.is-open').forEach((item) => {
      item.classList.remove('is-open');
      const link = item.querySelector('.header-menu__link');
      if (link) link.setAttribute('aria-expanded', 'false');
    });
    if (header) header.classList.remove('mega-menu-open');
  });
})();
