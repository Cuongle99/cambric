/**
 * Main Article Section Controller
 * Handles reading progress bar, accessible RTE table wrappers, native share / copy link,
 * comment status/error focus management, and Theme Editor lifecycle events.
 */
if (!customElements.get('main-article-section')) {
  class MainArticleSection extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;

      this.events = new AbortController();
      const { signal } = this.events;

      this.progressEl = this.querySelector('[data-article-progress]');
      this.progressBarEl = this.querySelector('[data-article-progress-bar]');
      this.articleBodyEl = this.querySelector('[data-article-body]');
      this.rafId = null;
      this.copyTimer = null;

      this.wrapResponsiveTables();
      this.bindShareActions(signal);
      this.initReadingProgress(signal);
      this.focusCommentFeedback();
      this.bindEditorLifecycle(signal);
    }

    disconnectedCallback() {
      this.events?.abort();
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      clearTimeout(this.copyTimer);
      this.initialized = false;
    }

    wrapResponsiveTables() {
      if (!this.articleBodyEl) return;
      const regionLabel = this.articleBodyEl.dataset.tableRegionLabel || 'Table';
      this.articleBodyEl.querySelectorAll('table').forEach((table) => {
        if (table.closest('.main-article__table-wrap')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'main-article__table-wrap';
        wrapper.setAttribute('role', 'region');
        wrapper.setAttribute('tabindex', '0');
        wrapper.setAttribute('aria-label', regionLabel);
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
      });
    }

    bindShareActions(signal) {
      const shareBtn = this.querySelector('[data-article-share]');
      if (!shareBtn) return;

      const labelEl = shareBtn.querySelector('[data-article-share-label]');
      const statusEl = this.querySelector('[data-article-share-status]');
      const defaultLabel = labelEl ? labelEl.textContent : '';
      const copiedLabel = this.dataset.linkCopied || 'Link copied';

      shareBtn.addEventListener(
        'click',
        async () => {
          const url = shareBtn.dataset.shareUrl || window.location.href;
          const title = shareBtn.dataset.shareTitle || document.title;

          let handled = false;
          if (navigator.share) {
            try {
              await navigator.share({ title, url });
              handled = true;
            } catch (err) {
              if (err && err.name === 'AbortError') return;
            }
          }

          if (!handled) {
            const copied = await this.copyText(url);
            if (copied) {
              shareBtn.classList.add('is-copied');
              if (labelEl) labelEl.textContent = copiedLabel;
              if (statusEl) statusEl.textContent = copiedLabel;
              clearTimeout(this.copyTimer);
              this.copyTimer = setTimeout(() => {
                shareBtn.classList.remove('is-copied');
                if (labelEl) labelEl.textContent = defaultLabel;
                if (statusEl) statusEl.textContent = '';
              }, 2500);
            }
          }
        },
        { signal }
      );
    }

    async copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (_) {
          // Fall through to legacy selection copy
        }
      }

      try {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.top = '-9999px';
        document.body.appendChild(temp);
        temp.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(temp);
        return ok;
      } catch (_) {
        return false;
      }
    }

    initReadingProgress(signal) {
      if (!this.progressEl || !this.progressBarEl || !this.articleBodyEl) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      const updateProgress = () => {
        this.rafId = null;
        if (!this.articleBodyEl) return;

        const rect = this.articleBodyEl.getBoundingClientRect();
        const viewportH = window.innerHeight || document.documentElement.clientHeight;
        const headerOffset = this.getHeaderOffset();
        const startOffset = rect.top + window.scrollY - headerOffset;
        const scrollable = Math.max(1, rect.height - (viewportH - headerOffset) * 0.45);
        const rawProgress = (window.scrollY - startOffset) / scrollable;
        const clamped = Math.min(1, Math.max(0, rawProgress));

        this.progressBarEl.style.setProperty('--article-progress', clamped.toFixed(4));
        this.progressEl.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
      };

      const scheduleUpdate = () => {
        if (this.rafId !== null) return;
        this.rafId = requestAnimationFrame(updateProgress);
      };

      window.addEventListener('scroll', scheduleUpdate, { passive: true, signal });
      window.addEventListener('resize', scheduleUpdate, { passive: true, signal });
      updateProgress();
    }

    getHeaderOffset() {
      const header = document.getElementById('siteHeader');
      return header ? header.getBoundingClientRect().bottom : 64;
    }

    focusCommentFeedback() {
      const feedback = this.querySelector('[data-comment-errors], [data-comment-status]');
      if (!feedback) return;
      feedback.focus({ preventScroll: false });
    }

    bindEditorLifecycle(signal) {
      document.addEventListener(
        'shopify:section:load',
        (event) => {
          if (event.target && event.target.contains(this)) {
            this.wrapResponsiveTables();
          }
        },
        { signal }
      );

      document.addEventListener(
        'shopify:block:select',
        (event) => {
          if (!this.contains(event.target)) return;
          const blockEl = event.target.closest('.main-article__block');
          if (blockEl) {
            blockEl.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
          }
        },
        { signal }
      );
    }
  }

  customElements.define('main-article-section', MainArticleSection);
}
