(function () {
  'use strict';

  if (customElements.get('ap-tabs')) return;

  class ApTabs extends HTMLElement {
    connectedCallback() {
      this._collectElements();
      if (!this._isReady()) return;

      this._instanceId = this.id || ('tabs-' + Math.random().toString(36).slice(2, 9));
      this._mobileBreakpoint = parseInt(this.dataset.mobileBreakpoint, 10) || 768;
      this._activeTabId = this._resolveDefaultTabId();

      this._boundOnClick = this._onClick.bind(this);
      this._boundOnKeydown = this._onKeydown.bind(this);
      this._boundOnResize = this._onResize.bind(this);
      this._boundOnBlockSelect = this._onBlockSelect.bind(this);

      this.addEventListener('click', this._boundOnClick);
      this.addEventListener('keydown', this._boundOnKeydown);
      window.addEventListener('resize', this._boundOnResize);
      document.addEventListener('shopify:block:select', this._boundOnBlockSelect);

      this._applyModeAttributes();
      this._activateTab(this._activeTabId);
    }

    disconnectedCallback() {
      this.removeEventListener('click', this._boundOnClick);
      this.removeEventListener('keydown', this._boundOnKeydown);
      window.removeEventListener('resize', this._boundOnResize);
      document.removeEventListener('shopify:block:select', this._boundOnBlockSelect);
    }

    _collectElements() {
      this._items = Array.from(this.querySelectorAll('[data-tab-item]'));
      this._buttons = Array.from(this.querySelectorAll('.tabs-block__tab-button'));
      this._panels = Array.from(this.querySelectorAll('.tabs-block__panel'));
      this._tablist = this.querySelector('[data-tabs-items]');
    }

    _isReady() {
      return this._items.length > 0 && this._buttons.length > 0 && this._panels.length > 0;
    }

    _shouldUseAccordion() {
      return this.dataset.mobileBehavior === 'accordion' && window.innerWidth <= this._mobileBreakpoint;
    }

    _resolveDefaultTabId() {
      var defaultTabId = (this.dataset.defaultTabId || '').trim();
      var defaultItem = this._items.find(function (item) {
        return item.dataset.tabId === defaultTabId;
      });

      if (!defaultItem) defaultItem = this._items[0];
      return defaultItem ? defaultItem.dataset.tabId : '';
    }

    _deactivateAll() {
      this._items.forEach(function (item) {
        item.classList.remove('is-active');
      });

      this._buttons.forEach(function (button) {
        button.setAttribute('aria-selected', 'false');
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('tabindex', '-1');
      });

      this._panels.forEach(function (panel) {
        panel.classList.remove('is-active');
        panel.style.removeProperty('--tabs-accordion-panel-height');
        panel.hidden = true;
      });
    }

    _setAccordionPanelHeight(panel) {
      if (!panel) return;
      panel.style.setProperty('--tabs-accordion-panel-height', panel.scrollHeight + 'px');
    }

    _getButtonByTabId(tabId) {
      return this._buttons.find(function (entry) {
        return entry.dataset.tab === tabId;
      });
    }

    _getPanelByTabId(tabId) {
      return this._panels.find(function (entry) {
        return entry.dataset.panel === tabId;
      });
    }

    _getItemByTabId(tabId) {
      return this._items.find(function (entry) {
        return entry.dataset.tabId === tabId;
      });
    }

    _activateTab(tabId, focusButton) {
      if (!tabId) return;

      this._deactivateAll();

      var isAccordion = this._shouldUseAccordion();
      var item = this._getItemByTabId(tabId);
      var button = this._getButtonByTabId(tabId);
      var panel = this._getPanelByTabId(tabId);

      if (!item || !button || !panel) return;

      item.classList.add('is-active');
      button.setAttribute('aria-expanded', 'true');
      panel.classList.add('is-active');
      panel.hidden = false;

      if (isAccordion) {
        this._setAccordionPanelHeight(panel);
        button.setAttribute('aria-selected', 'false');
      } else {
        button.setAttribute('aria-selected', 'true');
      }

      button.setAttribute('tabindex', '0');
      this._activeTabId = tabId;

      if (focusButton) {
        button.focus();
      }
    }

    _applyModeAttributes() {
      var isAccordion = this._shouldUseAccordion();
      var tablistOrientation = this.dataset.layoutMode === 'vertical' ? 'vertical' : 'horizontal';

      if (isAccordion) {
        this.removeAttribute('aria-label');
      } else {
        this.setAttribute('aria-label', 'Tabs');
      }

      if (this._tablist) {
        if (isAccordion) {
          this._tablist.removeAttribute('role');
          this._tablist.removeAttribute('aria-orientation');
        } else {
          this._tablist.setAttribute('role', 'tablist');
          this._tablist.setAttribute('aria-orientation', tablistOrientation);
        }
      }

      this._buttons.forEach(function (button) {
        var tabId = button.dataset.tab;
        var panel = this._getPanelByTabId(tabId);
        if (!panel) return;

        var safeTabId = (tabId || '').replace(/[^a-zA-Z0-9_-]/g, '-');
        var panelId = panel.id || (this._instanceId + '-panel-' + safeTabId);
        var buttonId = button.id || (this._instanceId + '-tab-' + safeTabId);

        panel.id = panelId;
        button.id = buttonId;
        button.setAttribute('aria-controls', panelId);
        panel.setAttribute('aria-labelledby', buttonId);

        if (isAccordion) {
          button.removeAttribute('role');
          button.removeAttribute('aria-orientation');
          panel.removeAttribute('role');
        } else {
          button.setAttribute('role', 'tab');
          button.setAttribute('aria-orientation', tablistOrientation);
          panel.setAttribute('role', 'tabpanel');
        }
      }.bind(this));

      if (isAccordion && this._activeTabId) {
        this._setAccordionPanelHeight(this._getPanelByTabId(this._activeTabId));
      }
    }

    _handleButtonAction(button, focus) {
      if (!button || !button.dataset.tab) return;

      var selectedTabId = button.dataset.tab;
      var isAccordion = this._shouldUseAccordion();
      var isActive = selectedTabId === this._activeTabId;

      if (isAccordion && isActive) {
        this._deactivateAll();
        this._activeTabId = '';
        return;
      }

      this._activateTab(selectedTabId, focus);
    }

    _onClick(event) {
      var button = event.target.closest('.tabs-block__tab-button');
      if (!button || !this.contains(button)) return;
      this._handleButtonAction(button, false);
    }

    _onKeydown(event) {
      var button = event.target.closest('.tabs-block__tab-button');
      if (!button || !this.contains(button) || this._shouldUseAccordion()) return;

      var currentIndex = this._buttons.indexOf(button);
      if (currentIndex < 0) return;

      var nextIndex = currentIndex;
      var isVertical = this.dataset.layoutMode === 'vertical';

      if (!isVertical) {
        if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % this._buttons.length;
        else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + this._buttons.length) % this._buttons.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = this._buttons.length - 1;
        else return;
      } else {
        if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % this._buttons.length;
        else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + this._buttons.length) % this._buttons.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = this._buttons.length - 1;
        else return;
      }

      event.preventDefault();
      this._handleButtonAction(this._buttons[nextIndex], true);
    }

    _onResize() {
      this._applyModeAttributes();

      if (this._activeTabId) {
        this._activateTab(this._activeTabId);
      } else if (this._items[0]) {
        this._activateTab(this._items[0].dataset.tabId);
      }
    }

    _onBlockSelect(event) {
      var target = event.target;
      if (!(target instanceof Element)) return;

      var selectedTabItem = target.closest('[data-tab-item]');
      if (!selectedTabItem || !this.contains(selectedTabItem)) return;

      var selectedTabId = selectedTabItem.dataset.tabId;
      if (!selectedTabId) return;

      this._activateTab(selectedTabId, true);
    }
  }

  customElements.define('ap-tabs', ApTabs);
})();

