/**
 * Main Blog Page Controller
 * Auto-discovers store blogs from /sitemap_blogs_1.xml, builds an aggregated
 * "All" tab + individual Blog tabs, and manages Filter & Sort drawer + pagination
 * via Shopify Section Rendering API with progressive enhancement.
 */
if (!customElements.get('main-blog-section')) {
  const CACHE_MAX_ENTRIES = 20;
  const CACHE_TTL_MS = 60 * 1000;

  class MainBlogSection extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;

      this.sectionId = this.dataset.sectionId;
      this.currentBlogHandle = this.dataset.currentBlogHandle || '';
      this.currentBlogTitle = this.dataset.currentBlogTitle || '';
      this.currentBlogUrl = this.dataset.currentBlogUrl || window.location.pathname;
      this.perPage = parseInt(this.dataset.perPage || '10', 10) || 10;
      this.layoutStyle = this.dataset.layoutStyle || 'editorial_grid';
      this.showTabCounts = this.dataset.showTabCounts === 'true';

      this.cache = new Map();
      this.discoveredBlogs = new Map();
      this.discoveryPromise = null;
      this.requestVersion = 0;
      this.activeRequest = null;
      this.lastFailedAction = null;
      this.drawerCloseTimer = null;
      this.lastTrigger = null;
      this.revealEvents = null;
      this.viewMode = 'grid';

      const params = new URLSearchParams(window.location.search);
      this.activeTab = params.get('tab') === 'all' ? 'all' : this.currentBlogHandle;
      this.activeSort = params.get('sort_by') || 'date-desc';
      this.allPage = Math.max(1, parseInt(params.get('all_page') || '1', 10) || 1);
      this.allSelectedTags = new Set(
        (params.get('tags') || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      );

      this.events = new AbortController();
      const { signal } = this.events;

      this.seedCurrentBlogData();
      this.bindEvents(signal);
      this.initFloatingReveal();
      this.discoverStoreBlogs();

      if (this.activeTab === 'all') {
        this.activateAllTab({ historyMode: 'none', scrollToTabs: false });
      } else if (this.activeSort !== 'date-desc') {
        this.applySortToCurrentDom(this.activeSort);
        this.syncDrawerState();
      }

      window.addEventListener(
        'popstate',
        () => {
          this.invalidatePendingRequest();
          const p = new URLSearchParams(window.location.search);
          this.activeSort = p.get('sort_by') || 'date-desc';
          if (p.get('tab') === 'all') {
            this.allPage = Math.max(1, parseInt(p.get('all_page') || '1', 10) || 1);
            this.allSelectedTags = new Set((p.get('tags') || '').split(',').map((t) => t.trim()).filter(Boolean));
            this.activateAllTab({ historyMode: 'none', scrollToTabs: false });
          } else {
            this.navigateToBlogUrl(`${window.location.pathname}${window.location.search}`, {
              source: 'popstate',
              historyMode: 'none',
              scrollToTabs: false,
              fallbackOnError: true,
            });
          }
        },
        { signal }
      );

      document.addEventListener(
        'shopify:section:load',
        (event) => {
          if (event.target && event.target.contains(this)) {
            this.seedCurrentBlogData();
            this.renderDiscoveredTabs();
            this.initFloatingReveal();
          }
        },
        { signal }
      );

      document.addEventListener(
        'shopify:section:unload',
        (event) => {
          if (event.target && event.target.contains(this)) {
            this.cleanupAsync();
          }
        },
        { signal }
      );
    }

    disconnectedCallback() {
      this.events?.abort();
      this.cleanupAsync();
      document.documentElement.classList.remove('collection-drawer-open');
      this.initialized = false;
    }

    cleanupAsync() {
      clearTimeout(this.drawerCloseTimer);
      this.invalidatePendingRequest();
      this.revealEvents?.abort();
      this.revealEvents = null;
    }

    invalidatePendingRequest() {
      this.requestVersion += 1;
      if (this.activeRequest?.abortController) {
        this.activeRequest.abortController.abort();
      }
      this.activeRequest = null;
    }

    seedCurrentBlogData() {
      if (!this.currentBlogHandle) return;
      const countEl = this.querySelector(`[data-tab-count="${CSS.escape(this.currentBlogHandle)}"]`);
      const count = countEl ? parseInt(countEl.textContent.trim(), 10) || 0 : 0;
      const existing = this.discoveredBlogs.get(this.currentBlogHandle) || {};
      this.discoveredBlogs.set(this.currentBlogHandle, {
        handle: this.currentBlogHandle,
        title: this.currentBlogTitle || this.currentBlogHandle,
        url: this.currentBlogUrl,
        count,
        articles: existing.articles || this.extractArticlesFromRoot(this),
        tags: existing.tags || this.extractTagsFromRoot(this),
      });

      this.querySelectorAll('[data-blog-tab]').forEach((tab) => {
        const h = tab.dataset.tabHandle;
        if (!h || h === 'all' || this.discoveredBlogs.has(h)) return;
        const cEl = tab.querySelector('[data-tab-count]');
        const tLabel = tab.querySelector('.main-blog__tab-label');
        this.discoveredBlogs.set(h, {
          handle: h,
          title: tLabel ? tLabel.textContent.trim() : h,
          url: tab.getAttribute('href') || `/blogs/${h}`,
          count: cEl ? parseInt(cEl.textContent.trim(), 10) || 0 : 0,
          articles: [],
          tags: [],
        });
      });
    }

    extractTagsFromRoot(root) {
      const tags = [];
      root.querySelectorAll('[data-blog-tag-checkbox-list] input[name="blog_tag"]').forEach((input) => {
        tags.push({
          handle: input.value,
          label: input.dataset.tagLabel || input.value,
        });
      });
      return tags;
    }

    extractArticlesFromRoot(root) {
      const nodes = Array.from(root.querySelectorAll('[data-article-item], [data-reveal-row]'));
      return nodes.map((node) => ({
        url: node.dataset.articleUrl || node.getAttribute('href') || '',
        date: parseInt(node.dataset.articleDate || '0', 10) || 0,
        title: (node.dataset.articleTitle || '').toLowerCase(),
        tagsRaw: node.dataset.articleTags || '',
        tags: (node.dataset.articleTags || '')
          .split('||')
          .map((t) => t.trim())
          .filter(Boolean),
        node: node.cloneNode(true),
      }));
    }

    async discoverStoreBlogs() {
      if (this.discoveryPromise) return this.discoveryPromise;

      this.discoveryPromise = (async () => {
        try {
          const handles = new Set();
          if (this.currentBlogHandle) handles.add(this.currentBlogHandle);

          // 1. Collect any blog links already present in DOM (SSR tabs, header, drawer, footer)
          document.querySelectorAll('a[href*="/blogs/"]').forEach((a) => {
            const href = a.getAttribute('href') || '';
            const match = href.match(/\/blogs\/([^/?#]+)/i);
            if (match && match[1] && match[1] !== 'tagged') {
              handles.add(decodeURIComponent(match[1]));
            }
          });

          // 2. Fetch /sitemap_blogs_1.xml, /sitemap.xml, and Predictive Search in parallel
          const [sitemapHandles, predictiveHandles] = await Promise.all([
            this.fetchBlogHandlesFromSitemap('/sitemap_blogs_1.xml'),
            this.fetchBlogHandlesFromPredictiveSearch(),
          ]);
          sitemapHandles.forEach((h) => handles.add(h));
          predictiveHandles.forEach((h) => handles.add(h));

          try {
            const indexRes = await fetch('/sitemap.xml');
            if (indexRes.ok) {
              const indexXml = await indexRes.text();
              const doc = new DOMParser().parseFromString(indexXml, 'application/xml');
              const locs = Array.from(doc.querySelectorAll('sitemap > loc, loc'))
                .map((el) => el.textContent.trim())
                .filter((u) => u.includes('sitemap_blogs_') && !u.endsWith('sitemap_blogs_1.xml'));
              for (const loc of locs) {
                const path = new URL(loc, window.location.origin).pathname;
                const extra = await this.fetchBlogHandlesFromSitemap(path);
                extra.forEach((h) => handles.add(h));
              }
            }
          } catch (_) {}

          await Promise.all(
            Array.from(handles).map((handle) => this.fetchBlogSummary(handle))
          );

          this.renderDiscoveredTabs();
        } catch (_) {
          // Graceful degradation: keep SSR tabs if sitemap is unavailable
        }
      })();

      return this.discoveryPromise;
    }

    async fetchBlogHandlesFromSitemap(path) {
      try {
        const res = await fetch(path);
        if (!res.ok) return [];
        const xml = await res.text();
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const handles = [];
        doc.querySelectorAll('url > loc, loc').forEach((locEl) => {
          const raw = (locEl.textContent || '').trim();
          const match = raw.match(/\/blogs\/([^/?#]+)/i);
          if (match && match[1] && match[1] !== 'tagged') {
            const handle = decodeURIComponent(match[1]);
            if (!handles.includes(handle)) handles.push(handle);
          }
        });
        return handles;
      } catch (_) {
        return [];
      }
    }

    async fetchBlogHandlesFromPredictiveSearch() {
      const base = document.body.dataset.predictiveSearchUrl || '/search/suggest';
      const queries = ['a', 'e', 'i', 'o'];
      const handles = new Set();

      await Promise.all(
        queries.map(async (q) => {
          try {
            const url = `${base}.json?q=${encodeURIComponent(q)}&resources[type]=article&resources[limit]=10`;
            const res = await fetch(url);
            if (!res.ok) return;
            const data = await res.json();
            const articles = data?.resources?.results?.articles || [];
            articles.forEach((article) => {
              const match = String(article.url || '').match(/\/blogs\/([^/?#]+)/i);
              if (match && match[1] && match[1] !== 'tagged') {
                handles.add(decodeURIComponent(match[1]));
              }
            });
          } catch (_) {}
        })
      );

      return Array.from(handles);
    }

    async fetchBlogSummary(handle) {
      const existing = this.discoveredBlogs.get(handle);
      if (existing && existing.fetchedFull) return existing;

      try {
        const blogUrl = `${window.location.origin}/blogs/${encodeURIComponent(handle)}?section_id=${this.sectionId}`;
        const res = await fetch(blogUrl);
        if (!res.ok) return existing || null;
        const html = await res.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const root = doc.getElementById(`MainBlogSection-${this.sectionId}`);
        if (!root) return existing || null;

        const countEl = root.querySelector(`[data-tab-count="${CSS.escape(handle)}"]`);
        const count = countEl ? parseInt(countEl.textContent.trim(), 10) || 0 : 0;
        const entry = {
          handle,
          title: root.dataset.currentBlogTitle || handle,
          url: root.dataset.currentBlogUrl || `/blogs/${handle}`,
          count,
          tags: this.extractTagsFromRoot(root),
          articles: this.extractArticlesFromRoot(root),
          fetchedFull: true,
        };
        this.discoveredBlogs.set(handle, entry);
        return entry;
      } catch (_) {
        return existing || null;
      }
    }

    renderDiscoveredTabs() {
      const list = this.querySelector('[data-blog-tabs-list]');
      if (!list) return;

      let totalCount = 0;
      const entries = Array.from(this.discoveredBlogs.values());
      entries.forEach((b) => {
        totalCount += b.count || 0;
      });

      const allCountEl = list.querySelector('[data-tab-count="all"]');
      if (allCountEl) {
        allCountEl.textContent = String(totalCount);
      }

      entries.forEach((blogEntry) => {
        const existingLink = list.querySelector(`[data-blog-tab][data-tab-handle="${CSS.escape(blogEntry.handle)}"]`);
        if (existingLink) {
          const label = existingLink.querySelector('.main-blog__tab-label');
          if (label && blogEntry.title) label.textContent = blogEntry.title;
          const cnt = existingLink.querySelector('[data-tab-count]');
          if (cnt) cnt.textContent = String(blogEntry.count);
          return;
        }

        const li = document.createElement('li');
        li.className = 'main-blog__tabs-item';

        const a = document.createElement('a');
        a.href = blogEntry.url;
        a.className = 'main-blog__tab';
        a.setAttribute('data-blog-tab', '');
        a.setAttribute('data-tab-handle', blogEntry.handle);

        const labelSpan = document.createElement('span');
        labelSpan.className = 'main-blog__tab-label';
        labelSpan.textContent = blogEntry.title;
        a.appendChild(labelSpan);

        if (this.showTabCounts) {
          const countSpan = document.createElement('span');
          countSpan.className = 'main-blog__tab-count';
          countSpan.setAttribute('data-tab-count', blogEntry.handle);
          countSpan.textContent = String(blogEntry.count);
          a.appendChild(countSpan);
        }

        li.appendChild(a);
        list.appendChild(li);
      });

      this.updateActiveTabClasses();
    }

    updateActiveTabClasses() {
      this.querySelectorAll('[data-blog-tab]').forEach((tab) => {
        const isActive = tab.dataset.tabHandle === this.activeTab;
        tab.classList.toggle('is-active', isActive);
        if (isActive) {
          tab.setAttribute('aria-current', 'page');
        } else {
          tab.removeAttribute('aria-current');
        }
      });
    }

    bindEvents(signal) {
      this.addEventListener(
        'click',
        (event) => {
          if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
          }

          const retryBtn = event.target.closest('[data-blog-retry]');
          if (retryBtn && this.lastFailedAction) {
            this.lastFailedAction();
            return;
          }

          const tabLink = event.target.closest('[data-blog-tab]');
          if (tabLink) {
            event.preventDefault();
            const handle = tabLink.dataset.tabHandle || '';
            if (handle === 'all') {
              this.allPage = 1;
              this.allSelectedTags.clear();
              this.activateAllTab({ historyMode: 'push', scrollToTabs: false, focusTabHandle: 'all' });
            } else {
              const url = new URL(tabLink.href, window.location.origin);
              this.activeTab = handle;
              this.navigateToBlogUrl(`${url.pathname}${url.search}`, {
                source: 'tab',
                focusTabHandle: handle,
                historyMode: 'push',
                scrollToTabs: false,
                fallbackOnError: true,
              });
            }
            return;
          }

          const removePill = event.target.closest('[data-blog-remove-tag]');
          if (removePill) {
            event.preventDefault();
            const tagHandle = removePill.dataset.blogRemoveTag;
            if (this.activeTab === 'all') {
              this.allSelectedTags.delete(tagHandle);
              this.allPage = 1;
              this.renderAllTabArticles({ historyMode: 'push' });
            } else {
              this.toggleBlogTagInUrl(tagHandle, false);
            }
            return;
          }

          const clearBtn = event.target.closest('[data-blog-clear-filters]');
          if (clearBtn) {
            event.preventDefault();
            this.activeSort = 'date-desc';
            if (this.activeTab === 'all') {
              this.allSelectedTags.clear();
              this.allPage = 1;
              this.renderAllTabArticles({ historyMode: 'push' });
            } else {
              const blogEntry = this.discoveredBlogs.get(this.currentBlogHandle);
              const baseUrl = blogEntry?.url || this.currentBlogUrl.split('/tagged/')[0];
              this.navigateToBlogUrl(baseUrl, {
                source: 'filter',
                historyMode: 'push',
                scrollToTabs: false,
                fallbackOnError: true,
              });
            }
            return;
          }

          const pageLink = event.target.closest('[data-pagination-link]');
          if (pageLink) {
            event.preventDefault();
            if (this.activeTab === 'all') {
              const targetPage = parseInt(pageLink.dataset.allPage || '1', 10) || 1;
              this.allPage = targetPage;
              this.renderAllTabArticles({ historyMode: 'push', scrollToTabs: true });
            } else {
              const url = new URL(pageLink.href, window.location.origin);
              this.navigateToBlogUrl(`${url.pathname}${url.search}`, {
                source: 'pagination',
                historyMode: 'push',
                scrollToTabs: true,
                fallbackOnError: true,
              });
            }
            return;
          }

          const openTrigger = event.target.closest('[data-facets-drawer-open]');
          if (openTrigger) {
            if (this.classList.contains('is-loading')) return;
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
            if (details) this.toggleDisclosure(event, details);
            return;
          }

          const viewBtn = event.target.closest('[data-view-mode]');
          if (viewBtn) {
            this.setViewMode(viewBtn.dataset.viewMode || 'grid');
          }
        },
        { signal }
      );

      this.addEventListener(
        'change',
        (event) => {
          const target = event.target;
          if (!target.matches('.facets-checkbox__input')) return;

          if (target.name === 'blog_sort_by') {
            this.querySelectorAll('input[name="blog_sort_by"]').forEach((radio) => {
              radio.closest('.facets-checkbox')?.classList.toggle('is-checked', radio.checked);
            });
            this.activeSort = target.value;
            if (this.activeTab === 'all') {
              this.allPage = 1;
              this.renderAllTabArticles({ historyMode: 'replace' });
            } else {
              this.applySortToCurrentDom(this.activeSort);
              this.syncDrawerState();
            }
            return;
          }

          if (target.name === 'blog_tag') {
            target.closest('.facets-checkbox')?.classList.toggle('is-checked', target.checked);
            if (this.activeTab === 'all') {
              if (target.checked) {
                this.allSelectedTags.add(target.value);
              } else {
                this.allSelectedTags.delete(target.value);
              }
              this.allPage = 1;
              this.renderAllTabArticles({ historyMode: 'replace' });
            } else {
              this.toggleBlogTagInUrl(target.value, target.checked);
            }
          }
        },
        { signal }
      );

      document.addEventListener(
        'keydown',
        (event) => {
          const drawer = this.querySelector(`#BlogFacetsDrawer-${this.sectionId}`);
          if (!drawer || drawer.hidden) return;

          if (event.key === 'Escape') {
            event.preventDefault();
            this.closeDrawer();
            return;
          }

          if (event.key === 'Tab') {
            this.trapDrawerFocus(event, drawer);
          }
        },
        { signal }
      );
    }

    toggleBlogTagInUrl(tagHandle, isChecked) {
      const checkedTags = Array.from(
        this.querySelectorAll('input[name="blog_tag"]:checked')
      ).map((i) => i.value);

      const nextSet = new Set(checkedTags);
      if (isChecked) nextSet.add(tagHandle);
      else nextSet.delete(tagHandle);

      const baseBlogPath = `/blogs/${encodeURIComponent(this.currentBlogHandle)}`;
      const nextTags = Array.from(nextSet);
      const nextUrl = nextTags.length
        ? `${baseBlogPath}/tagged/${nextTags.map((t) => encodeURIComponent(t)).join('+')}`
        : baseBlogPath;

      this.navigateToBlogUrl(nextUrl, {
        source: 'filter',
        historyMode: 'push',
        scrollToTabs: false,
        fallbackOnError: true,
      });
    }

    async activateAllTab(options = {}) {
      const { historyMode = 'push', scrollToTabs = false, focusTabHandle = '' } = options;
      this.activeTab = 'all';
      this.updateActiveTabClasses();
      this.scrollActiveTabIntoView(true);

      const results = this.querySelector('[data-blog-results-container]');
      const loadingState = this.startLoadingBar(results);

      try {
        await this.discoverStoreBlogs();
        await this.finishLoadingBar(loadingState, this.requestVersion);

        this.updateBannerForAllTab();
        this.rebuildDrawerTagsForAllTab();
        this.renderAllTabArticles({ historyMode, scrollToTabs });

        if (focusTabHandle) {
          this.querySelector(`[data-blog-tab][data-tab-handle="${CSS.escape(focusTabHandle)}"]`)?.focus({ preventScroll: true });
        }
      } finally {
        this.setLoadingState(false);
      }
    }

    updateBannerForAllTab() {
      const bannerEl = document.querySelector('[data-blog-banner-section]');
      if (!bannerEl) return;

      const allTitle = this.dataset.allArticlesTitle || 'All articles';
      const titleEl = bannerEl.querySelector('.blog-banner__title');
      if (titleEl) titleEl.textContent = allTitle;

      const crumbs = bannerEl.querySelector('.blog-banner__breadcrumbs-list');
      if (crumbs) {
        crumbs.innerHTML = '';
        const liHome = document.createElement('li');
        const aHome = document.createElement('a');
        aHome.href = this.dataset.homeUrl || '/';
        aHome.textContent = this.dataset.homeLabel || 'Home';
        liHome.appendChild(aHome);

        const liCurrent = document.createElement('li');
        const spanCurrent = document.createElement('span');
        spanCurrent.setAttribute('aria-current', 'page');
        spanCurrent.textContent = allTitle;
        liCurrent.appendChild(spanCurrent);

        crumbs.append(liHome, liCurrent);
      }

      document.title = `${allTitle} – ${this.dataset.shopName || ''}`.trim();
    }

    rebuildDrawerTagsForAllTab() {
      const list = this.querySelector('[data-blog-tag-checkbox-list]');
      if (!list) return;

      const tagMap = new Map();
      this.discoveredBlogs.forEach((blogEntry) => {
        (blogEntry.tags || []).forEach((t) => {
          if (!tagMap.has(t.handle)) tagMap.set(t.handle, t.label);
        });
      });

      list.innerHTML = '';
      Array.from(tagMap.entries())
        .sort((a, b) => a[1].localeCompare(b[1]))
        .forEach(([handle, label], idx) => {
          const isChecked = this.allSelectedTags.has(handle);
          const li = document.createElement('li');
          li.className = 'facets-list__item';

          const id = `BlogFilter-${this.sectionId}-all-${idx}`;
          const lbl = document.createElement('label');
          lbl.setAttribute('for', id);
          lbl.className = `facets-checkbox${isChecked ? ' is-checked' : ''}`;

          const input = document.createElement('input');
          input.type = 'checkbox';
          input.id = id;
          input.className = 'facets-checkbox__input';
          input.name = 'blog_tag';
          input.value = handle;
          input.dataset.tagLabel = label;
          input.checked = isChecked;

          const box = document.createElement('span');
          box.className = 'facets-checkbox__box';
          box.setAttribute('aria-hidden', 'true');
          box.innerHTML = '<svg viewBox="0 0 12 10" width="11" height="9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1.5 5 4.5 8 10.5 2"/></svg>';

          const text = document.createElement('span');
          text.className = 'facets-checkbox__text';
          text.textContent = label;

          lbl.append(input, box, text);
          li.appendChild(lbl);
          list.appendChild(li);
        });
    }

    renderAllTabArticles(options = {}) {
      const { historyMode = 'push', scrollToTabs = false } = options;

      // Aggregate & deduplicate by article URL
      const seen = new Set();
      let allItems = [];
      this.discoveredBlogs.forEach((blogEntry) => {
        (blogEntry.articles || []).forEach((item) => {
          if (item.url && seen.has(item.url)) return;
          if (item.url) seen.add(item.url);
          allItems.push(item);
        });
      });

      // Filter by selected tags (handle match)
      if (this.allSelectedTags.size > 0) {
        allItems = allItems.filter((item) => {
          const itemTagHandles = item.tags.map((t) => this.slugify(t));
          return Array.from(this.allSelectedTags).every((req) => itemTagHandles.includes(req));
        });
      }

      // Sort
      allItems = this.sortItems(allItems, this.activeSort);

      const totalItems = allItems.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / this.perPage));
      this.allPage = Math.min(this.allPage, totalPages);
      const start = (this.allPage - 1) * this.perPage;
      const pageItems = allItems.slice(start, start + this.perPage);

      this.renderArticleCollectionToDom(pageItems, totalItems, totalPages);
      this.updateCountsAndPills(totalItems, this.dataset.allArticlesTitle || 'All articles');
      this.syncDrawerState();

      // Update URL
      const basePath = `${this.currentBlogUrl.split('?')[0].split('/tagged/')[0]}`;
      const params = new URLSearchParams();
      params.set('tab', 'all');
      if (this.allSelectedTags.size > 0) params.set('tags', Array.from(this.allSelectedTags).join(','));
      if (this.activeSort !== 'date-desc') params.set('sort_by', this.activeSort);
      if (this.allPage > 1) params.set('all_page', String(this.allPage));
      this.updateHistory(`${basePath}?${params.toString()}`, historyMode);

      if (scrollToTabs) this.scrollToTabsAnchor();
    }

    renderArticleCollectionToDom(items, totalItems, totalPages) {
      const resultsContainer = this.querySelector('[data-blog-results-container]');
      if (!resultsContainer) return;

      const loadingBar = resultsContainer.querySelector('.collection-loading-bar');
      resultsContainer.innerHTML = '';
      if (loadingBar) resultsContainer.appendChild(loadingBar);

      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'main-blog__empty';
        empty.innerHTML = `<p class="main-blog__empty-message">${this.escapeHtml(this.dataset.emptyTagText || 'No articles found.')}</p>`;
        const btn = document.createElement('a');
        btn.href = this.currentBlogUrl;
        btn.className = 'button button--secondary';
        btn.setAttribute('data-blog-clear-filters', '');
        btn.innerHTML = `<span>${this.escapeHtml(this.dataset.allArticlesTitle || 'Show all articles')}</span>`;
        empty.appendChild(btn);
        resultsContainer.appendChild(empty);
        return;
      }

      if (this.layoutStyle === 'list_reveal') {
        const wrap = document.createElement('div');
        wrap.className = 'featured-blog__list-reveal main-blog__list-reveal';
        wrap.setAttribute('data-list-reveal', '');
        const list = document.createElement('div');
        list.className = 'featured-blog__list-reveal-items';
        items.forEach((item, idx) => {
          const clone = item.node.cloneNode(true);
          const numEl = clone.querySelector('.featured-blog__reveal-num');
          if (numEl) numEl.textContent = String((this.allPage - 1) * this.perPage + idx + 1).padStart(2, '0');
          list.appendChild(clone);
        });
        wrap.appendChild(list);

        const preview = document.createElement('div');
        preview.className = 'featured-blog__floating-preview';
        preview.setAttribute('data-floating-preview', '');
        preview.setAttribute('aria-hidden', 'true');
        preview.innerHTML = '<div class="featured-blog__floating-preview-inner" data-floating-preview-inner><div class="featured-blog__floating-img" data-floating-img style="display: none;"></div><span class="featured-blog__floating-badge" data-floating-badge style="display: none;"></span></div>';
        wrap.appendChild(preview);
        resultsContainer.appendChild(wrap);
        this.initFloatingReveal();
      } else {
        const ul = document.createElement('ul');
        ul.className = 'main-blog__grid';
        ul.setAttribute('role', 'list');
        ul.setAttribute('data-blog-grid', '');

        items.forEach((item, idx) => {
          const node = item.node.cloneNode(true);
          if (node.classList.contains('main-blog__grid-item')) {
            const cardEl = node.querySelector('.article-card');
            if (cardEl) {
              cardEl.dataset.cardIndex = String((this.allPage - 1) * this.perPage + idx + 1);
            }
            ul.appendChild(node);
          } else {
            const li = document.createElement('li');
            li.className = 'main-blog__grid-item';
            const card = node.querySelector('.article-card');
            if (card) {
              card.dataset.cardIndex = String((this.allPage - 1) * this.perPage + idx + 1);
              li.appendChild(card);
            } else {
              const titleLink = node.querySelector('.main-blog__lead-title-link');
              const img = node.querySelector('.main-blog__lead-image');
              const excerpt = node.querySelector('.main-blog__lead-excerpt');
              const meta = node.querySelector('.main-blog__lead-meta');
              const badge = node.querySelector('.main-blog__lead-badge');
              const tagText = badge ? badge.textContent.trim() : (item.tags[0] || '');
              const cta = node.querySelector('.main-blog__lead-cta');
              const ctaLabel = cta?.querySelector('span')?.textContent?.trim() || 'Read story';
              li.innerHTML = `
                <article class="article-card article-card--clean" data-card-index="${(this.allPage - 1) * this.perPage + idx + 1}">
                  ${img ? `<div class="article-card__media-wrapper"><a href="${this.escapeHtml(item.url)}" class="article-card__media article-card__media--landscape" tabindex="-1"><div class="article-card__media-parallax">${img.outerHTML}</div></a></div>` : ''}
                  <div class="article-card__content">
                    ${meta || tagText ? `<div class="article-card__meta article-card__meta--split"><div class="article-card__meta-left">${meta ? meta.innerHTML : ''}</div>${tagText ? `<span class="article-card__meta-tag">#${this.escapeHtml(tagText)}</span>` : ''}</div>` : ''}
                    <h2 class="article-card__title"><a href="${this.escapeHtml(item.url)}" class="article-card__title-link">${this.escapeHtml(titleLink?.textContent || '')}</a></h2>
                    ${excerpt ? `<p class="article-card__excerpt">${this.escapeHtml(excerpt.textContent)}</p>` : ''}
                  </div>
                  ${cta ? `<div class="article-card__footer article-card__footer--separated"><a href="${this.escapeHtml(item.url)}" class="article-card__read-more"><span>${this.escapeHtml(ctaLabel)}</span><svg class="article-card__arrow" width="22" height="12" viewBox="0 0 26 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M1 7h24M19 1l6 6-6 6"/></svg></a></div>` : ''}
                </article>
              `;
            }
            ul.appendChild(li);
          }
        });
        resultsContainer.appendChild(ul);
        this.applyViewModeToDom();
      }

      if (totalPages > 1) {
        resultsContainer.appendChild(this.buildClientPagination(totalPages, this.allPage));
      }
    }

    buildClientPagination(totalPages, currentPage) {
      const nav = document.createElement('nav');
      nav.className = 'collection-pagination';
      nav.setAttribute('role', 'navigation');
      const ul = document.createElement('ul');
      ul.className = 'collection-pagination__list';
      ul.setAttribute('role', 'list');

      for (let p = 1; p <= totalPages; p++) {
        const li = document.createElement('li');
        li.className = 'collection-pagination__item';
        if (p === currentPage) {
          const span = document.createElement('span');
          span.className = 'collection-pagination__link is-current';
          span.setAttribute('aria-current', 'page');
          span.textContent = String(p);
          li.appendChild(span);
        } else {
          const a = document.createElement('a');
          a.href = `?tab=all&all_page=${p}`;
          a.className = 'collection-pagination__link';
          a.setAttribute('data-pagination-link', '');
          a.dataset.allPage = String(p);
          a.textContent = String(p);
          li.appendChild(a);
        }
        ul.appendChild(li);
      }
      nav.appendChild(ul);
      return nav;
    }

    applySortToCurrentDom(sortBy) {
      const grid = this.querySelector('[data-blog-grid]');
      const revealList = this.querySelector('[data-blog-reveal-list]');
      const container = grid || revealList;
      if (!container) return;

      const items = Array.from(container.children);
      const sorted = items.sort((a, b) => {
        const dateA = parseInt(a.dataset.articleDate || '0', 10) || 0;
        const dateB = parseInt(b.dataset.articleDate || '0', 10) || 0;
        const titleA = a.dataset.articleTitle || '';
        const titleB = b.dataset.articleTitle || '';
        switch (sortBy) {
          case 'date-asc':
            return dateA - dateB;
          case 'title-asc':
            return titleA.localeCompare(titleB);
          case 'title-desc':
            return titleB.localeCompare(titleA);
          default:
            return dateB - dateA;
        }
      });

      const startOffset = this.querySelector('.main-blog__lead-wrap') ? 2 : 1;
      sorted.forEach((el, idx) => {
        const seqNum = String(startOffset + idx).padStart(2, '0');
        if (revealList) {
          const num = el.querySelector('.featured-blog__reveal-num');
          if (num) num.textContent = String(idx + 1).padStart(2, '0');
        } else {
          const wm = el.querySelector('.article-card__watermark');
          if (wm) wm.textContent = seqNum;
        }
        container.appendChild(el);
      });
    }

    sortItems(items, sortBy) {
      return items.slice().sort((a, b) => {
        switch (sortBy) {
          case 'date-asc':
            return a.date - b.date;
          case 'title-asc':
            return a.title.localeCompare(b.title);
          case 'title-desc':
            return b.title.localeCompare(a.title);
          default:
            return b.date - a.date;
        }
      });
    }

    updateCountsAndPills(count, title) {
      const countText = count === 1
        ? (this.dataset.countOne || '1 article')
        : (this.dataset.countOther || '__COUNT__ articles').replace('__COUNT__', String(count));

      const countEl = this.querySelector('[data-blog-count]');
      if (countEl) countEl.textContent = countText;

      const drawerCount = this.querySelector('[data-drawer-count]');
      if (drawerCount) drawerCount.textContent = countText;

      const applyBtn = this.querySelector('[data-blog-drawer-apply]');
      if (applyBtn) applyBtn.textContent = countText;

      const bannerCount = document.querySelector('[data-blog-banner-section] .blog-banner__count');
      if (bannerCount) bannerCount.textContent = countText;

      const activeHost = this.querySelector('[data-blog-active-facets]');
      if (activeHost) {
        const selected = Array.from(this.allSelectedTags);
        if (!selected.length) {
          activeHost.innerHTML = '';
          activeHost.hidden = true;
        } else {
          const listDiv = document.createElement('div');
          listDiv.className = 'collection-active-facets__list';
          selected.forEach((tagHandle) => {
            const input = this.querySelector(`input[name="blog_tag"][value="${CSS.escape(tagHandle)}"]`);
            const label = input?.dataset.tagLabel || tagHandle;
            const pill = document.createElement('a');
            pill.href = '#';
            pill.className = 'collection-active-pill';
            pill.dataset.blogRemoveTag = tagHandle;
            pill.innerHTML = `<span>${this.escapeHtml(label)}</span><span class="collection-active-pill__x" aria-hidden="true">&times;</span>`;
            listDiv.appendChild(pill);
          });
          const clear = document.createElement('a');
          clear.href = '#';
          clear.className = 'collection-active-facets__clear';
          clear.setAttribute('data-blog-clear-filters', '');
          clear.textContent = 'Clear all';
          activeHost.innerHTML = '';
          activeHost.append(listDiv, clear);
          activeHost.hidden = false;
        }
      }

      const announce = count === 1
        ? (this.dataset.loadedOne || 'Loaded __TITLE__: 1 article').replace('__TITLE__', title)
        : (this.dataset.loadedOther || 'Loaded __TITLE__: __COUNT__ articles').replace('__TITLE__', title).replace('__COUNT__', String(count));
      this.announceLiveStatus(announce);
    }

    syncDrawerState() {
      const checkedCount = this.querySelectorAll('input[name="blog_tag"]:checked').length;
      const badge = this.querySelector('[data-blog-filter-badge]');
      if (badge) {
        badge.textContent = String(checkedCount);
        badge.hidden = checkedCount === 0;
      }
      this.querySelectorAll('input[name="blog_sort_by"]').forEach((radio) => {
        radio.checked = radio.value === this.activeSort;
        radio.closest('.facets-checkbox')?.classList.toggle('is-checked', radio.checked);
      });
    }

    setViewMode(mode) {
      this.viewMode = mode === 'list' ? 'list' : 'grid';
      this.applyViewModeToDom();
    }

    applyViewModeToDom() {
      const isList = this.viewMode === 'list';
      this.querySelectorAll('[data-view-mode]').forEach((btn) => {
        const active = btn.dataset.viewMode === this.viewMode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      this.querySelector('[data-blog-grid]')?.classList.toggle('main-blog__grid--list', isList);
    }

    async navigateToBlogUrl(targetUrl, options = {}) {
      const {
        source = 'tab',
        focusTabHandle = '',
        historyMode = 'push',
        scrollToTabs = false,
        fallbackOnError = true,
      } = options;

      this.invalidatePendingRequest();
      const requestId = this.requestVersion;
      const abortController = new AbortController();
      this.activeRequest = { id: requestId, abortController };

      const resultsContainer = this.querySelector('[data-blog-results-container]');
      const loadingState = this.startLoadingBar(resultsContainer);

      const urlObj = new URL(targetUrl, window.location.origin);
      const bannerEl = document.querySelector('[data-blog-banner-section]');
      const bannerId = bannerEl?.dataset.sectionId;
      const sectionIds = bannerId ? `${bannerId},${this.sectionId}` : this.sectionId;
      urlObj.searchParams.set('sections', sectionIds);
      const fetchUrl = urlObj.toString();

      try {
        let payload = this.getCachedResponse(fetchUrl);
        if (!payload) {
          const response = await fetch(fetchUrl, { signal: abortController.signal });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          payload = await response.json();
          if (requestId !== this.requestVersion) return;
          this.setCachedResponse(fetchUrl, payload);
        }

        if (requestId !== this.requestVersion) return;
        await this.finishLoadingBar(loadingState, requestId);
        if (requestId !== this.requestVersion) return;

        const mainHtml = payload[this.sectionId];
        if (!mainHtml) throw new Error('Main blog section missing in response');

        const parser = new DOMParser();
        const nextMainDoc = parser.parseFromString(mainHtml, 'text/html');
        const nextMainRoot = nextMainDoc.getElementById(`MainBlogSection-${this.sectionId}`);
        if (!nextMainRoot) throw new Error('Target blog uses a different template');

        if (bannerEl && bannerId && payload[bannerId]) {
          const nextBannerDoc = parser.parseFromString(payload[bannerId], 'text/html');
          const nextBanner = nextBannerDoc.getElementById(`BlogBannerSection-${bannerId}`);
          if (nextBanner) bannerEl.replaceWith(nextBanner);
        }

        const drawer = this.querySelector(`#BlogFacetsDrawer-${this.sectionId}`);
        const isDrawerOpen = Boolean(drawer && !drawer.hidden);

        this.swapRegion(`#MainBlogToolbar-${this.sectionId}`, nextMainRoot);
        this.swapRegion(`#MainBlogActiveFacets-${this.sectionId}`, nextMainRoot);
        this.swapRegion(`#MainBlogResults-${this.sectionId}`, nextMainRoot);

        if (isDrawerOpen) {
          this.swapRegion(`#BlogFacetsDrawerContent-${this.sectionId}`, nextMainRoot);
          const nextFooter = nextMainRoot.querySelector('.facets-drawer__footer');
          const curFooter = this.querySelector('.facets-drawer__footer');
          if (nextFooter && curFooter) curFooter.innerHTML = nextFooter.innerHTML;
          const nextCount = nextMainRoot.querySelector('[data-drawer-count]');
          const curCount = this.querySelector('[data-drawer-count]');
          if (nextCount && curCount) curCount.textContent = nextCount.textContent;
        } else {
          this.swapRegion(`#BlogFacetsDrawerHost-${this.sectionId}`, nextMainRoot);
        }

        this.currentBlogHandle = nextMainRoot.dataset.currentBlogHandle || '';
        this.currentBlogTitle = nextMainRoot.dataset.currentBlogTitle || '';
        this.currentBlogUrl = nextMainRoot.dataset.currentBlogUrl || targetUrl;
        this.activeTab = this.currentBlogHandle;

        if (nextMainRoot.dataset.documentTitle) {
          document.title = nextMainRoot.dataset.documentTitle;
        }

        this.updateActiveTabClasses();
        this.scrollActiveTabIntoView(true);
        if (this.activeSort !== 'date-desc') {
          this.applySortToCurrentDom(this.activeSort);
        }
        this.syncDrawerState();
        this.applyViewModeToDom();
        this.hideError();
        this.refreshAnimations();
        this.initFloatingReveal();
        this.updateHistory(targetUrl, historyMode);

        const announcement = this.querySelector(`#MainBlogToolbar-${this.sectionId}`)?.dataset.liveAnnouncement;
        if (announcement) this.announceLiveStatus(announcement);

        if (source === 'tab' && focusTabHandle) {
          this.querySelector(`[data-blog-tab][data-tab-handle="${CSS.escape(focusTabHandle)}"]`)?.focus({ preventScroll: true });
        }
        if (scrollToTabs) this.scrollToTabsAnchor();
      } catch (error) {
        if (error.name === 'AbortError' || requestId !== this.requestVersion) return;
        if (fallbackOnError) {
          window.location.assign(targetUrl);
          return;
        }
        this.lastFailedAction = () => this.navigateToBlogUrl(targetUrl, { ...options, fallbackOnError: false });
        this.showError();
      } finally {
        if (requestId === this.requestVersion) {
          this.activeRequest = null;
          this.setLoadingState(false);
        }
      }
    }

    getCachedResponse(cacheKey) {
      const entry = this.cache.get(cacheKey);
      if (!entry) return null;
      if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
        this.cache.delete(cacheKey);
        return null;
      }
      return entry.data;
    }

    setCachedResponse(cacheKey, data) {
      if (this.cache.size >= CACHE_MAX_ENTRIES) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) this.cache.delete(oldestKey);
      }
      this.cache.set(cacheKey, { data, timestamp: Date.now() });
    }

    setLoadingState(isLoading) {
      this.classList.toggle('is-loading', isLoading);
      this.querySelector('[data-blog-results-container]')?.classList.toggle('is-loading', isLoading);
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
      const duration = elapsed < 120 ? 300 : 200;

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
          if (e.target === bar && e.propertyName === 'transform') done();
        };
        const fallbackTimer = setTimeout(done, duration + 60);
        bar.addEventListener('transitionend', onEnd);
        bar.style.transition = `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        bar.style.transform = 'scaleX(1)';
      });
    }

    swapRegion(selector, nextRoot) {
      const current = this.querySelector(selector);
      const next = nextRoot.querySelector(selector);
      if (!current || !next) return;
      current.replaceWith(next);
    }

    updateHistory(targetUrl, historyMode) {
      if (historyMode === 'none') return;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (targetUrl === currentUrl) return;
      if (historyMode === 'replace') {
        window.history.replaceState({ url: targetUrl }, '', targetUrl);
      } else {
        window.history.pushState({ url: targetUrl }, '', targetUrl);
      }
    }

    announceLiveStatus(message) {
      const liveRegion = this.querySelector('[data-blog-live-status]');
      if (!liveRegion || !message) return;
      liveRegion.textContent = '';
      requestAnimationFrame(() => {
        liveRegion.textContent = message;
      });
    }

    showError() {
      const errorBox = this.querySelector('[data-blog-error]');
      const errorText = this.querySelector('[data-blog-error-text]');
      if (!errorBox || !errorText) return;
      const msg = this.dataset.errorText || 'Could not load articles for this tab.';
      errorText.textContent = msg;
      errorBox.hidden = false;
      this.announceLiveStatus(msg);
    }

    hideError() {
      const errorBox = this.querySelector('[data-blog-error]');
      const errorText = this.querySelector('[data-blog-error-text]');
      if (errorBox) errorBox.hidden = true;
      if (errorText) errorText.textContent = '';
      this.lastFailedAction = null;
    }

    scrollActiveTabIntoView(smooth = true) {
      const list = this.querySelector('.main-blog__tabs-list');
      const activeTab = list?.querySelector('.main-blog__tab.is-active, .main-blog__tab[aria-current="page"]');
      if (!list || !activeTab || list.scrollWidth <= list.clientWidth) return;

      const behavior = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto';
      activeTab.scrollIntoView({ behavior, block: 'nearest', inline: 'center' });
    }

    scrollToTabsAnchor() {
      const anchor = this.querySelector(`#MainBlogTabs-${this.sectionId}`) || this;
      const styles = getComputedStyle(document.documentElement);
      const navHeight = parseFloat(styles.getPropertyValue('--header-navigation-height')) || 64;
      const barHeight = parseFloat(styles.getPropertyValue('--announcement-bar-height')) || 0;
      const top = anchor.getBoundingClientRect().top + window.scrollY - navHeight - barHeight - 12;
      window.scrollTo({
        top: Math.max(0, top),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }

    refreshAnimations() {
      const results = this.querySelector('[data-blog-results-container]');
      if (!results) return;
      results.querySelectorAll('[data-animate]').forEach((el) => {
        el.classList.add('is-animated');
      });
      if (window.ThemeAnimations && typeof window.ThemeAnimations.initSection === 'function') {
        window.ThemeAnimations.initSection(results);
      }
    }

    openDrawer(trigger) {
      const drawer = this.querySelector(`#BlogFacetsDrawer-${this.sectionId}`);
      const backdrop = this.querySelector('[data-facets-drawer-backdrop]');
      if (!drawer) return;

      clearTimeout(this.drawerCloseTimer);
      this.lastTrigger = trigger;
      trigger?.setAttribute('aria-expanded', 'true');
      document.documentElement.classList.add('collection-drawer-open');

      if (backdrop) backdrop.hidden = false;
      drawer.hidden = false;
      void drawer.offsetWidth;

      requestAnimationFrame(() => {
        backdrop?.classList.add('is-open');
        drawer.classList.add('is-open');
        drawer.querySelector('[data-facets-drawer-close]')?.focus({ preventScroll: true });
      });
    }

    closeDrawer() {
      const drawer = this.querySelector(`#BlogFacetsDrawer-${this.sectionId}`);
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
        if (e.target === drawer && e.propertyName === 'transform') finishClose();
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

    toggleDisclosure(event, details) {
      const panel = details.querySelector('.facets__panel');
      if (!panel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      event.preventDefault();
      if (details._disclosureCleanup) details._disclosureCleanup();

      const isClosing = details.open;
      details.classList.toggle('is-closing', isClosing);
      panel.style.overflow = 'hidden';

      const finish = () => {
        clearTimeout(details._disclosureTimer);
        panel.removeEventListener('transitionend', onEnd);
        details._disclosureCleanup = null;
        if (isClosing) details.open = false;
        details.classList.remove('is-closing');
        panel.style.height = '';
        panel.style.opacity = '';
        panel.style.overflow = '';
        panel.style.transition = '';
      };

      const onEnd = (e) => {
        if (e.target === panel && e.propertyName === 'height') finish();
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

    initFloatingReveal() {
      this.revealEvents?.abort();
      this.revealEvents = null;

      const revealContainer = this.querySelector('[data-list-reveal]');
      const preview = this.querySelector('[data-floating-preview]');
      const previewImg = this.querySelector('[data-floating-img]');
      const previewBadge = this.querySelector('[data-floating-badge]');
      const rows = Array.from(this.querySelectorAll('[data-reveal-row]'));

      if (!revealContainer || !preview || !previewImg || !rows.length) return;
      if (!window.matchMedia('(min-width: 750px) and (pointer: fine)').matches) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      this.revealEvents = new AbortController();
      const { signal } = this.revealEvents;

      let targetX = 0;
      let targetY = 0;
      let currentX = 0;
      let currentY = 0;
      let targetRot = 0;
      let currentRot = 0;
      let isVisible = false;
      let rafId = null;

      const loop = () => {
        currentX += (targetX - currentX) * 0.15;
        currentY += (targetY - currentY) * 0.15;
        currentRot += (targetRot - currentRot) * 0.12;

        preview.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) rotate(${currentRot.toFixed(2)}deg)`;

        if (isVisible || Math.abs(targetX - currentX) > 0.5) {
          rafId = requestAnimationFrame(loop);
        } else {
          rafId = null;
        }
      };

      window.addEventListener(
        'pointermove',
        (e) => {
          targetX = e.clientX + 28;
          targetY = e.clientY - 120;
          const dx = e.movementX || 0;
          targetRot = Math.max(-5, Math.min(5, dx * 0.4));
          if (!rafId && isVisible) rafId = requestAnimationFrame(loop);
        },
        { signal, passive: true }
      );

      rows.forEach((row, index) => {
        const imgSrc = row.getAttribute('data-image-src');
        const tagText = row.getAttribute('data-tag-text') || '';

        row.addEventListener(
          'pointerenter',
          () => {
            if (imgSrc) {
              previewImg.style.backgroundImage = `url("${imgSrc}")`;
              previewImg.style.display = 'block';
            } else {
              previewImg.style.display = 'none';
            }

            if (previewBadge) {
              if (tagText) {
                previewBadge.textContent = tagText;
                previewBadge.style.display = 'inline-block';
              } else {
                previewBadge.style.display = 'none';
              }
            }

            targetRot = index % 2 === 0 ? 3 : -3;
            isVisible = true;
            preview.classList.add('is-active');
            if (!rafId) rafId = requestAnimationFrame(loop);
          },
          { signal }
        );

        row.addEventListener(
          'pointerleave',
          () => {
            isVisible = false;
            preview.classList.remove('is-active');
          },
          { signal }
        );
      });
    }

    slugify(str) {
      return String(str || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    }

    escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  }

  customElements.define('main-blog-section', MainBlogSection);
}
