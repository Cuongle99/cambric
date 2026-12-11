(() => {
  class ProductMediaGallery extends HTMLElement {
    connectedCallback() {
      this.track = this.querySelector('[data-media-track]');
      this.items = [...this.querySelectorAll('[data-media-item], [data-media-id]')];
      this.counter = this.querySelector('[data-gallery-counter]');
      this.dialog = this.querySelector('[data-zoom-dialog]');
      this.image = this.querySelector('[data-zoom-target]');
      this.zoomStage = this.querySelector('[data-zoom-stage]');
      this.zoomVideoStage = this.querySelector('[data-zoom-video-stage]');
      this.active = 0;
      this.isInView = false;
      const featuredIndex = this.items.findIndex(item => item.classList.contains('is-active'));
      this.setActive(featuredIndex >= 0 ? featuredIndex : 0);
      if ('IntersectionObserver' in window) {
        this.mediaObserver = new IntersectionObserver(entries => {
          this.isInView = entries[0]?.isIntersecting || false;
          this.syncVideos();
        }, { threshold: 0.1 });
        this.mediaObserver.observe(this);
      } else {
        this.isInView = true;
      }
      this.onVisibilityChange = () => this.syncVideos();
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.mobileBreakpoint = matchMedia('(max-width: 900px)');
      this.onBreakpointChange = () => this.syncLoop();
      this.mobileBreakpoint.addEventListener('change', this.onBreakpointChange);
      this.syncLoop();
      const models = this.querySelector('[data-product-models]');
      if (models && window.Shopify?.loadFeatures) {
        window.Shopify.loadFeatures([{ name: 'shopify-xr', version: '1.0', onLoad: () => {
          const setup = () => {
            if (!window.ShopifyXR) { document.addEventListener('shopify_xr_initialized', setup, { once: true }); return; }
            window.ShopifyXR.addModels(JSON.parse(models.textContent));
            window.ShopifyXR.setupXRElements();
            this.querySelectorAll('[data-shopify-xr]').forEach(button => { button.hidden = false; });
          };
          setup();
        } }]);
      }
      this.querySelector('[data-gallery-prev]')?.addEventListener('click', () => this.go(this.active - 1));
      this.querySelector('[data-gallery-next]')?.addEventListener('click', () => this.go(this.active + 1));
      this.querySelectorAll('[data-thumbnail-index]').forEach(button => button.addEventListener('click', () => this.go(Number(button.dataset.thumbnailIndex))));
      const zoomTriggers = this.querySelectorAll('[data-zoom-image], [data-zoom-video]');
      zoomTriggers.forEach(button => {
        button.addEventListener('click', () => {
          this.zoomIndex = this.items.indexOf(button.closest('[data-media-id]'));
          this.showZoom();
          this.dialog?.showModal();
        });
        button.addEventListener('pointermove', event => {
          if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
          const bounds = button.getBoundingClientRect();
          button.style.setProperty('--zoom-x', `${event.clientX - bounds.left}px`);
          button.style.setProperty('--zoom-y', `${event.clientY - bounds.top}px`);
        });
      });
      this.querySelector('[data-zoom-close]')?.addEventListener('click', () => this.dialog?.close());
      this.querySelector('[data-zoom-prev]')?.addEventListener('click', () => this.stepZoom(-1));
      this.querySelector('[data-zoom-next]')?.addEventListener('click', () => this.stepZoom(1));
      this.zoomStage?.addEventListener('click', event => {
        if (this.suppressZoomClick) { this.suppressZoomClick = false; return; }
        this.toggleZoom(event);
      });
      this.zoomStage?.addEventListener('pointerdown', event => {
        this.zoomPointerStart = { x: event.clientX, y: event.clientY };
      });
      this.zoomStage?.addEventListener('pointermove', event => {
        if (!this.zoomed) return;
        if (event.pointerType === 'touch' && this.zoomPointerStart &&
          Math.hypot(event.clientX - this.zoomPointerStart.x, event.clientY - this.zoomPointerStart.y) > 6) {
          this.suppressZoomClick = true;
        }
        this.panZoom(event);
      });
      this.zoomStage?.addEventListener('pointerup', () => {
        this.zoomPointerStart = null;
        setTimeout(() => { this.suppressZoomClick = false; }, 0);
      });
      this.zoomStage?.addEventListener('pointercancel', () => {
        this.zoomPointerStart = null;
        this.suppressZoomClick = false;
      });
      this.dialog?.addEventListener('close', () => {
        this.resetZoom();
        this.clearZoomVideo();
      });
      this.dialog?.addEventListener('click', event => {
        if (event.target === this.dialog || event.target === this.zoomVideoStage) this.dialog.close();
      });
      this.dialog?.addEventListener('keydown', event => {
        if (event.target.closest('video, iframe')) return;
        if (event.key === 'ArrowLeft') { event.preventDefault(); this.stepZoom(-1); }
        if (event.key === 'ArrowRight') { event.preventDefault(); this.stepZoom(1); }
      });
      this.track?.addEventListener('scroll', () => {
        if (!this.isCarousel() || !this.items.length || this.recentering || this.isNavigating) return;
        const item = this.nearestItem();
        const resolvedIndex = item === this.loopBefore ? this.items.length - 1 : item === this.loopAfter ? 0 : item === this.loopAfterNext ? 1 : this.items.indexOf(item);
        if (resolvedIndex >= 0 && resolvedIndex !== this.active) {
          this.setActive(resolvedIndex);
        }
        clearTimeout(this.scrollTimer);
        this.scrollTimer = setTimeout(() => this.settleLoop(), 160);
      }, { passive: true });
      this.track?.addEventListener('scrollend', () => {
        if (!this.isNavigating) this.settleLoop();
      });
      this.track?.addEventListener('keydown', event => {
        if (event.target !== this.track || !this.isCarousel()) return;
        if (event.key === 'ArrowLeft') { event.preventDefault(); this.go(this.active - 1); }
        if (event.key === 'ArrowRight') { event.preventDefault(); this.go(this.active + 1); }
      });
    }
    disconnectedCallback() {
      this.mediaObserver?.disconnect();
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.mobileBreakpoint?.removeEventListener('change', this.onBreakpointChange);
      clearTimeout(this.scrollTimer);
      clearTimeout(this.navTimer);
      this.track?.removeAttribute('data-snap-suspended');
    }
    isCarousel() { return this.dataset.galleryLayout === 'nike_grid' || matchMedia('(max-width: 900px)').matches; }
    leftFor(item) { return item.offsetLeft - this.track.offsetLeft; }
    makeLoopPreview(item) {
      const preview = document.createElement('div');
      preview.className = 'pdp__media-item pdp__media-item--loop-preview';
      preview.setAttribute('aria-hidden', 'true');
      preview.inert = true;
      const image = document.createElement('img');
      image.className = 'pdp__media-image';
      const originalImage = item.querySelector('.pdp__media-image');
      image.src = originalImage?.currentSrc || originalImage?.src || item.dataset.previewImage;
      image.alt = '';
      image.loading = 'eager';
      preview.append(image);
      return preview;
    }
    syncLoop() {
      this.loopBefore?.remove();
      this.loopAfter?.remove();
      this.loopAfterNext?.remove();
      this.loopBefore = null;
      this.loopAfter = null;
      this.loopAfterNext = null;
      delete this.dataset.loopReady;
      this.syncVideos();
      if (!this.track || this.items.length < 2 || !this.isCarousel()) return;
      this.loopBefore = this.makeLoopPreview(this.items[this.items.length - 1]);
      this.loopAfter = this.makeLoopPreview(this.items[0]);
      this.loopAfterNext = this.makeLoopPreview(this.items[1]);
      this.track.prepend(this.loopBefore);
      this.track.append(this.loopAfter, this.loopAfterNext);
      this.dataset.loopReady = 'true';
      requestAnimationFrame(() => this.jumpTo(this.items[this.active]));
    }
    syncVideos() {
      this.items.forEach((node, i) => {
        const shouldPlay = i === this.active && this.isInView && !document.hidden;
        node.querySelectorAll('video').forEach(video => {
          video.muted = true;
          video.defaultMuted = true;
          video.loop = true;
          video.playsInline = true;
          if (shouldPlay && video.paused) video.play().catch(() => {});
          else if (!shouldPlay && !video.paused) video.pause();
        });
      });
    }
    jumpTo(item) {
      if (!item || !this.track) return;
      this.recentering = true;
      this.track.setAttribute('data-snap-suspended', 'true');
      this.track.scrollLeft = this.leftFor(item);
      requestAnimationFrame(() => {
        this.track.removeAttribute('data-snap-suspended');
        this.recentering = false;
      });
    }
    nearestItem() {
      const slides = this.loopBefore ? [this.loopBefore, ...this.items, this.loopAfter, this.loopAfterNext] : this.items;
      return slides.reduce((nearest, item) => Math.abs(this.leftFor(item) - this.track.scrollLeft) < Math.abs(this.leftFor(nearest) - this.track.scrollLeft) ? item : nearest);
    }
    settleLoop() {
      if (!this.loopBefore || this.recentering || this.isNavigating) return;
      const nearest = this.nearestItem();
      if (nearest === this.loopBefore) this.jumpTo(this.items[this.items.length - 1]);
      if (nearest === this.loopAfter) this.jumpTo(this.items[0]);
      if (nearest === this.loopAfterNext) this.jumpTo(this.items[1]);
    }
    setActive(index) {
      this.active = index;
      const item = this.items[index];
      if (!item) return;
      this.items.forEach((node, i) => { node.classList.toggle('is-active', i === index); });
      this.querySelectorAll('[data-thumbnail-index]').forEach((button, i) => button.setAttribute('aria-current', String(i === index)));
      if (this.dataset.galleryLayout === 'thumbnails' && !this.isCarousel()) {
        const thumbnails = this.querySelector('.pdp__thumbnails');
        const activeThumbnail = thumbnails?.querySelector(`[data-thumbnail-index="${index}"]`);
        if (activeThumbnail) {
          const viewport = thumbnails.getBoundingClientRect();
          const thumb = activeThumbnail.getBoundingClientRect();
          const targetTop = thumbnails.scrollTop + (thumb.top + thumb.height / 2) - (viewport.top + viewport.height / 2);
          if (Math.abs(targetTop - thumbnails.scrollTop) > 1) thumbnails.scrollTo({
            top: targetTop,
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
          });
        }
      }
      if (this.counter) {
        const curStr = String(index + 1).padStart(2, '0');
        const totStr = String(this.items.length).padStart(2, '0');
        this.counter.textContent = `${curStr}/${totStr}`;
      }
      this.syncVideos();
    }
    go(index) {
      if (!this.items.length) return;
      const target = index < 0 && this.loopBefore ? this.loopBefore : index >= this.items.length && this.loopAfter ? this.loopAfter : this.items[(index + this.items.length) % this.items.length];
      const resolvedIndex = (index + this.items.length) % this.items.length;
      this.setActive(resolvedIndex);
      if (this.isCarousel() && this.track) {
        this.isNavigating = true;
        clearTimeout(this.navTimer);
        const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const targetLeft = this.leftFor(target);

        if (Math.abs(targetLeft - this.track.scrollLeft) < 1) {
          this.isNavigating = false;
          this.track.removeAttribute('data-snap-suspended');
          return;
        }

        this.track.setAttribute('data-snap-suspended', 'true');

        const endNavigation = () => {
          if (!this.isNavigating) return;
          this.isNavigating = false;
          clearTimeout(this.navTimer);
          this.track?.removeEventListener('scrollend', endNavigation);
          this.track?.removeAttribute('data-snap-suspended');
          this.settleLoop();
        };

        if (prefersReduced) {
          this.track.scrollTo({ left: targetLeft, behavior: 'auto' });
          endNavigation();
        } else {
          this.track.addEventListener('scrollend', endNavigation);
          this.navTimer = setTimeout(endNavigation, 450);
          this.track.scrollTo({ left: targetLeft, behavior: 'smooth' });
        }
      } else {
        this.items[resolvedIndex]?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
      }
    }
    activateMedia(id) {
      const index = this.items.findIndex(item => item.dataset.mediaId === String(id));
      if (index >= 0) this.go(index);
    }
    clearZoomVideo() {
      if (!this.zoomVideoStage) return;
      this.zoomVideoStage.replaceChildren();
      this.zoomVideoStage.hidden = true;
    }
    showZoom() {
      const item = this.items[this.zoomIndex];
      if (!item) return;
      const imageButton = item.querySelector('[data-zoom-image]');
      if (imageButton && this.image) {
        this.clearZoomVideo();
        if (this.zoomStage) this.zoomStage.hidden = false;
        this.resetZoom();
        this.image.src = imageButton.dataset.zoomImage;
        this.image.alt = imageButton.dataset.zoomAlt;
        return;
      }
      const videoButton = item.querySelector('[data-zoom-video]');
      const sourceMedia = item.querySelector('video, iframe');
      if (videoButton && sourceMedia && this.zoomVideoStage) {
        this.resetZoom();
        if (this.zoomStage) this.zoomStage.hidden = true;
        const clone = sourceMedia.cloneNode(true);
        if (clone.tagName === 'VIDEO') {
          clone.className = 'pdp__zoom-video';
          clone.controls = true;
          clone.autoplay = true;
          clone.loop = true;
          clone.muted = true;
          clone.defaultMuted = true;
          clone.playsInline = true;
          if (sourceMedia.readyState >= 1) {
            try { clone.currentTime = sourceMedia.currentTime; } catch {}
          }
        } else {
          clone.className = 'pdp__zoom-video pdp__zoom-video--external';
          clone.loading = 'eager';
        }
        this.zoomVideoStage.replaceChildren(clone);
        this.zoomVideoStage.hidden = false;
        if (clone.tagName === 'VIDEO') clone.play().catch(() => {});
      }
    }
    resetZoom() {
      this.zoomed = false;
      this.suppressZoomClick = false;
      this.zoomPointerStart = null;
      this.zoomStage?.classList.remove('is-zoomed');
      this.zoomStage?.style.removeProperty('--pan-x');
      this.zoomStage?.style.removeProperty('--pan-y');
      if (this.zoomStage) this.zoomStage.setAttribute('aria-label', this.zoomStage.dataset.zoomInLabel);
    }
    toggleZoom(event) {
      if (!this.zoomStage || !this.image) return;
      if (this.zoomed) { this.resetZoom(); return; }
      this.zoomed = true;
      this.zoomStage.classList.add('is-zoomed');
      this.zoomStage.setAttribute('aria-label', this.zoomStage.dataset.zoomOutLabel);
      if (event.detail !== 0) this.panZoom(event);
    }
    panZoom(event) {
      if (!this.zoomed || !this.zoomStage || !this.image) return;
      const bounds = this.zoomStage.getBoundingClientRect();
      const scale = 2.4;
      const overflowX = Math.max(0, this.image.clientWidth * scale - bounds.width);
      const overflowY = Math.max(0, this.image.clientHeight * scale - bounds.height);
      const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
      const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));
      this.zoomStage.style.setProperty('--pan-x', `${(0.5 - x) * overflowX}px`);
      this.zoomStage.style.setProperty('--pan-y', `${(0.5 - y) * overflowY}px`);
    }
    stepZoom(direction) {
      if (!this.items.length) return;
      for (let step = 1; step <= this.items.length; step++) {
        const index = (this.zoomIndex + direction * step + this.items.length * 2) % this.items.length;
        if (this.items[index].querySelector('[data-zoom-image], [data-zoom-video]')) {
          this.zoomIndex = index;
          this.showZoom();
          return;
        }
      }
    }
  }

  class ProductInfo extends HTMLElement {
    connectedCallback() {
      this.section = this.closest('.pdp');
      this.form = this.querySelector('form');
      this.gallery = this.section.querySelector('product-media-gallery');
      this.request = null;
      this.sellingPlanRequest = null;
      this.variantPending = false;
      this.adding = false;
      this.isPurchasable = !!this.querySelector('[data-variant-id]')?.value && !!this.querySelector('[data-main-add]') && !this.querySelector('[data-main-add]').disabled;
      this.committedOptions = this.selectedOptionIds();
      this.setPurchasable(this.isPurchasable);
      this.form?.addEventListener('change', event => {
        if (event.target.matches('[data-option-value-id]')) this.updateVariant(event.target);
        if (event.target.matches('[data-recipient-toggle]')) this.toggleRecipient();
        if (event.target.matches('[data-selling-plan-group-radio], [data-selling-plan-select]')) {
          this.updateSellingPlan(event.target);
        }
      });
      this.addEventListener('click', event => {
        const stepBtn = event.target.closest('[data-qty-change]');
        if (!stepBtn) return;
        const delta = parseInt(stepBtn.dataset.qtyChange, 10);
        const input = stepBtn.closest('.pdp__quantity, .pdp__quantity-stepper')?.querySelector('input[name="quantity"]');
        if (!input) return;
        const current = parseInt(input.value, 10) || 1;
        const next = Math.max(1, current + delta);
        if (current !== next) {
          input.value = next;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      this.form?.addEventListener('submit', event => this.addToCart(event));
      this.querySelector('[data-share]')?.addEventListener('click', async event => {
        const url = event.currentTarget.dataset.url;
        if (navigator.share) await navigator.share({ title: event.currentTarget.dataset.title || document.title, url }).catch(() => {});
        else if (navigator.clipboard) { await navigator.clipboard.writeText(url); this.status.textContent = this.dataset.shareCopied; }
      });
      this.initDescriptions();
      this.initAccordions();
      this.bindSwatchImages();
      this.toggleRecipient();
      this.addEventListener('shopify:block:select', event => {
        const accordion = event.target?.closest?.('.pdp__accordion');
        if (!accordion) return;
        const controller = this.accordionControllers?.get(accordion);
        if (controller) controller.open(!matchMedia('(prefers-reduced-motion: reduce)').matches);
        else {
          accordion.classList.remove('is-closing');
          if (!accordion.open) accordion.open = true;
        }
      });
    }
    bindSwatchImages() {
      this.swatchImages ||= new WeakSet();
      this.querySelectorAll('.pdp__swatch-image').forEach(image => {
        const showFallback = () => image.closest('.pdp__option-label--color')?.classList.add('is-image-error');
        if (!this.swatchImages.has(image)) {
          this.swatchImages.add(image);
          image.addEventListener('error', showFallback, { once: true });
        }
        if (image.complete && image.naturalWidth === 0) showFallback();
      });
    }
    extractDescriptionText(root) {
      if (!root) return '';
      if (root.getClientRects().length > 0) {
        return root.innerText.replace(/\s+/g, ' ').trim();
      }
      const blockTags = new Set([
        'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BR', 'DD', 'DETAILS',
        'DIALOG', 'DIV', 'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE',
        'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER',
        'HGROUP', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION',
        'TABLE', 'TD', 'TH', 'TR', 'UL'
      ]);
      const ignoredTags = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
      const parts = [];
      const walk = node => {
        if (node.nodeType === Node.TEXT_NODE) {
          parts.push(node.nodeValue);
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        if (ignoredTags.has(node.tagName) || node.hidden) return;
        const isBlock = blockTags.has(node.tagName);
        if (isBlock) parts.push(' ');
        node.childNodes.forEach(walk);
        if (isBlock) parts.push(' ');
      };
      walk(root);
      return parts.join('').replace(/\s+/g, ' ').trim();
    }
    initDescriptions() {
      this.querySelectorAll('[data-description-limit]').forEach(wrapper => {
        const existingPreview = wrapper.querySelector('[data-description-preview]');
        const content = wrapper.querySelector('[data-description-content]');
        const button = wrapper.querySelector('[data-description-toggle]');
        if (!content || !button) return;
        const limit = Number.parseInt(wrapper.dataset.descriptionLimit, 10);
        if (!Number.isFinite(limit) || limit < 1) {
          existingPreview?.remove();
          content.hidden = false;
          button.hidden = true;
          button.setAttribute('aria-expanded', 'false');
          wrapper.classList.remove('is-truncated');
          return;
        }
        const normalized = this.extractDescriptionText(content);
        const characters = Array.from(normalized);
        if (characters.length <= limit) {
          existingPreview?.remove();
          content.hidden = false;
          button.hidden = true;
          button.setAttribute('aria-expanded', 'false');
          wrapper.classList.remove('is-truncated');
          return;
        }
        if (existingPreview) return;

        let sliceText = characters.slice(0, limit).join('');
        const lastSpace = sliceText.lastIndexOf(' ');
        if (lastSpace > Math.max(0, sliceText.length - 24)) {
          sliceText = sliceText.slice(0, lastSpace);
        }

        const preview = document.createElement('div');
        preview.className = 'rte';
        preview.dataset.descriptionPreview = '';
        const paragraph = document.createElement('p');
        paragraph.textContent = `${sliceText.trimEnd()}…`;
        preview.append(paragraph);
        content.before(preview);
        content.hidden = true;
        button.hidden = false;
        wrapper.classList.add('is-truncated');
        button.addEventListener('click', () => {
          const expanded = button.getAttribute('aria-expanded') !== 'true';
          button.setAttribute('aria-expanded', String(expanded));
          preview.hidden = expanded;
          content.hidden = !expanded;
          wrapper.classList.toggle('is-truncated', !expanded);
          button.querySelector('[data-description-more]').hidden = expanded;
          button.querySelector('[data-description-less]').hidden = !expanded;
        });
      });
    }
    initAccordions() {
      const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
      const accordions = [...this.querySelectorAll('.pdp__accordion')];
      if (!accordions.length) return;

      this.accordionControllers ||= new Map();
      const controllers = this.accordionControllers;
      const infoEl = this;
      let anchorRaf = null;

      const cancelAnchor = () => {
        if (anchorRaf) {
          cancelAnimationFrame(anchorRaf);
          anchorRaf = null;
        }
        window.removeEventListener('wheel', cancelAnchor);
        window.removeEventListener('touchmove', cancelAnchor);
      };

      const startSummaryAnchor = (summary, details, durationMs) => {
        cancelAnchor();
        if (!summary || reducedMotion.matches) return;

        const headerOffset = Number.parseFloat(getComputedStyle(details).scrollMarginTop) || 96;
        const startRect = summary.getBoundingClientRect();
        if (startRect.bottom < 0 || startRect.top > window.innerHeight) return;

        const infoStyle = getComputedStyle(infoEl);
        const isSticky = infoStyle.position === 'sticky';
        const stickyTop = isSticky ? (Number.parseFloat(infoStyle.top) || 0) : 0;
        if (isSticky && Math.abs(infoEl.getBoundingClientRect().top - stickyTop) <= 2) return;

        const targetTop = Math.max(headerOffset, startRect.top);
        const startTime = performance.now();

        window.addEventListener('wheel', cancelAnchor, { passive: true, once: true });
        window.addEventListener('touchmove', cancelAnchor, { passive: true, once: true });

        const tick = now => {
          if (isSticky && Math.abs(infoEl.getBoundingClientRect().top - stickyTop) <= 2) {
            cancelAnchor();
            return;
          }
          const currentTop = summary.getBoundingClientRect().top;
          const delta = currentTop - targetTop;
          if (Math.abs(delta) > 0.5) {
            const prevY = window.scrollY;
            try {
              window.scrollBy({ top: delta, left: 0, behavior: 'instant' });
            } catch {
              window.scrollBy(0, delta);
            }
            if (window.scrollY === prevY && delta < 0 && prevY <= 0) {
              cancelAnchor();
              return;
            }
          }
          if (now - startTime < durationMs + 50) {
            anchorRaf = requestAnimationFrame(tick);
          } else {
            cancelAnchor();
          }
        };

        anchorRaf = requestAnimationFrame(tick);
      };

      const openAccordions = accordions.filter(acc => acc.open);
      if (openAccordions.length > 1) {
        const preferred = openAccordions.find(acc => acc.hasAttribute('data-open-by-default')) || openAccordions[0];
        openAccordions.forEach(acc => {
          if (acc !== preferred) acc.open = false;
        });
      }

      const closeOtherAccordions = (activeDetails, animate = true) => {
        accordions.forEach(other => {
          if (other === activeDetails) return;
          if (other.open || other.classList.contains('is-open')) {
            const ctrl = controllers.get(other);
            if (ctrl) ctrl.close(animate);
            else {
              other.classList.remove('is-open', 'is-closing');
              other.open = false;
            }
          }
        });
      };

      accordions.forEach(details => {
        if (details.dataset.accordionReady === 'true') return;

        const summary = details.querySelector(':scope > summary');
        const panel = details.querySelector(':scope > [data-accordion-panel]');
        const rte = details.querySelector('.rte');

        if (rte) {
          const tableLabel = rte.dataset.tableRegionLabel || 'Information table';
          rte.querySelectorAll('table').forEach(table => {
            if (table.closest('.pdp__table-wrap')) return;
            const wrap = document.createElement('div');
            wrap.className = 'pdp__table-wrap';
            wrap.tabIndex = 0;
            wrap.setAttribute('role', 'region');
            wrap.setAttribute('aria-label', tableLabel);
            table.parentNode.insertBefore(wrap, table);
            wrap.append(table);
          });

          rte.querySelectorAll('img').forEach(img => {
            if (!img.hasAttribute('loading')) img.loading = 'lazy';
            if (!img.hasAttribute('decoding')) img.decoding = 'async';
          });

          rte.querySelectorAll('iframe').forEach(iframe => {
            const w = Number.parseFloat(iframe.getAttribute('width'));
            const h = Number.parseFloat(iframe.getAttribute('height'));
            if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
              iframe.style.aspectRatio = `${w} / ${h}`;
            }
            if (!iframe.hasAttribute('loading')) iframe.loading = 'lazy';
            const src = iframe.getAttribute('src');
            if (!details.open && src) {
              iframe.dataset.deferredSrc = src;
              iframe.removeAttribute('src');
            }
          });

          rte.querySelectorAll('video').forEach(video => {
            if (!details.open && !video.hasAttribute('preload')) {
              video.preload = 'none';
            }
          });
        }

        if (details.open) details.classList.add('is-open');
        details.dataset.accordionReady = 'true';

        const hydrateMedia = () => {
          details.querySelectorAll('iframe[data-deferred-src]').forEach(iframe => {
            iframe.src = iframe.dataset.deferredSrc;
            delete iframe.dataset.deferredSrc;
          });
        };

        const pauseMedia = () => {
          details.querySelectorAll('video').forEach(video => {
            if (!video.paused) video.pause();
          });
        };

        let openFrame = null;
        let closeTimer = null;
        let isOpening = false;

        const getDurationMs = () => {
          if (!panel) return 320;
          const raw = getComputedStyle(panel).transitionDuration || '0.32s';
          const parsed = Number.parseFloat(raw) * (raw.includes('ms') ? 1 : 1000);
          return Number.isFinite(parsed) && parsed > 0 ? parsed : 320;
        };

        const cancelPending = () => {
          isOpening = false;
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

        if (panel) {
          panel.addEventListener('transitionend', event => {
            if (event.target !== panel || event.propertyName !== 'grid-template-rows') return;
            if (details.classList.contains('is-closing') && !details.classList.contains('is-open')) {
              finishClose();
            }
          });
        }

        const closeAccordion = (animate = true, anchor = false) => {
          pauseMedia();
          cancelPending();

          if (!details.open && !details.classList.contains('is-open')) {
            details.classList.remove('is-closing');
            return;
          }

          if (!animate || !panel || reducedMotion.matches) {
            details.classList.remove('is-open', 'is-closing');
            details.open = false;
            return;
          }

          if (details.classList.contains('is-closing') && !details.classList.contains('is-open')) return;

          const durationMs = getDurationMs();
          if (anchor) startSummaryAnchor(summary, details, durationMs);
          details.classList.remove('is-open');
          details.classList.add('is-closing');
          closeTimer = setTimeout(finishClose, durationMs + 80);
        };

        const openAccordion = (animate = true, anchor = false) => {
          cancelPending();
          const durationMs = getDurationMs();
          if (anchor) startSummaryAnchor(summary, details, durationMs);

          closeOtherAccordions(details, animate && !reducedMotion.matches);

          if (!animate || !panel || reducedMotion.matches) {
            details.classList.remove('is-closing');
            details.open = true;
            details.classList.add('is-open');
            hydrateMedia();
            return;
          }

          if (details.open && details.classList.contains('is-open')) return;

          details.classList.remove('is-closing');
          hydrateMedia();

          if (!details.open) {
            isOpening = true;
            details.open = true;
            void panel.offsetHeight;
            openFrame = requestAnimationFrame(() => {
              openFrame = null;
              isOpening = false;
              details.classList.add('is-open');
            });
          } else {
            details.classList.add('is-open');
          }
        };

        controllers.set(details, { open: openAccordion, close: closeAccordion });

        details.addEventListener('toggle', () => {
          if (details.open) {
            hydrateMedia();
            if (!details.classList.contains('is-open') && !details.classList.contains('is-closing') && !isOpening) {
              details.classList.add('is-open');
              closeOtherAccordions(details, !reducedMotion.matches);
            }
          } else {
            details.classList.remove('is-open', 'is-closing');
            pauseMedia();
          }
        });

        if (!summary || !panel) return;

        summary.addEventListener('click', event => {
          if (reducedMotion.matches) return;
          event.preventDefault();

          const shouldOpen = !details.open || !details.classList.contains('is-open');
          if (shouldOpen) openAccordion(true, true);
          else closeAccordion(true, true);
        });
      });
    }
    get status() { return this.querySelector('[data-product-status]'); }
    selectedOptionIds() { return [...this.querySelectorAll('[data-option-position]')].map(group => group.querySelector(':checked')?.id).filter(Boolean); }
    setPurchasable(available) {
      this.isPurchasable = available;
      const disabled = !available || this.variantPending || this.adding;
      const main = this.querySelector('[data-main-add]');
      const sticky = this.section.querySelector('[data-sticky-add]');
      const checkout = this.querySelector('.pdp__dynamic-checkout');
      if (main) main.disabled = disabled;
      if (sticky) sticky.disabled = disabled;
      if (checkout) checkout.inert = disabled;
    }
    restoreOptions() {
      this.committedOptions.forEach(id => {
        const input = this.querySelector(`#${CSS.escape(id)}`);
        if (input) input.checked = true;
      });
      this.querySelectorAll('[data-option-position]').forEach(group => {
        const label = group.querySelector('[data-selected-option]');
        if (label) label.textContent = group.querySelector(':checked')?.value || '';
      });
    }
    toggleRecipient() {
      const toggle = this.querySelector('[data-recipient-toggle]');
      const fields = this.querySelector('[data-recipient-fields]');
      if (!toggle || !fields) return;
      fields.hidden = !toggle.checked;
      fields.querySelectorAll('input, textarea').forEach(input => { input.disabled = !toggle.checked; });
      const offset = fields.querySelector('[data-timezone-offset]');
      if (offset) offset.value = String(new Date().getTimezoneOffset());
      const date = fields.querySelector('input[type="date"]');
      if (date) {
        const today = new Date();
        date.min = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      }
    }
    currentSellingPlanId() {
      const input = this.querySelector('[data-selling-plan-input]');
      return input && !input.disabled ? input.value : '';
    }
    async updateSellingPlan(changedControl) {
      const activeGroup = changedControl.closest('[data-selling-plan-group]');
      const groupRadio = changedControl.matches('[data-selling-plan-group-radio]')
        ? changedControl
        : activeGroup?.querySelector('[data-selling-plan-group-radio]');
      if (!groupRadio) return;
      if (!groupRadio.checked) groupRadio.checked = true;

      let planId = '';
      let priceText = '';
      let descriptionText = '';

      if (changedControl.matches('[data-selling-plan-select]')) {
        const option = changedControl.selectedOptions?.[0] || changedControl.options?.[changedControl.selectedIndex];
        planId = option?.value || '';
        priceText = option?.dataset.planPrice || '';
        descriptionText = option?.dataset.planDescription || '';
        groupRadio.dataset.planId = planId;
        groupRadio.dataset.planPrice = priceText;
        groupRadio.dataset.planDescription = descriptionText;
        const groupPrice = activeGroup?.querySelector('[data-selling-plan-group-price]');
        if (groupPrice && priceText) groupPrice.textContent = priceText;
      } else if (groupRadio.value === '') {
        planId = '';
        priceText = groupRadio.dataset.planPrice || '';
      } else {
        const select = activeGroup?.querySelector('[data-selling-plan-select]');
        if (select) {
          const option = select.selectedOptions?.[0] || select.options?.[select.selectedIndex];
          planId = option?.value || '';
          priceText = option?.dataset.planPrice || '';
          descriptionText = option?.dataset.planDescription || '';
        } else {
          planId = groupRadio.dataset.planId || '';
          priceText = groupRadio.dataset.planPrice || '';
          descriptionText = groupRadio.dataset.planDescription || '';
        }
      }

      const planInput = this.querySelector('[data-selling-plan-input]');
      if (planInput) {
        planInput.value = planId;
        planInput.disabled = !planId;
      }

      this.querySelectorAll('[data-selling-plan-group]').forEach(group => {
        group.classList.toggle('is-selected', group === activeGroup);
      });

      const descEl = activeGroup?.querySelector('[data-selling-plan-description]');
      if (descEl) {
        descEl.textContent = descriptionText;
        descEl.hidden = !descriptionText;
      }

      if (priceText) {
        const currentPriceEl = this.querySelector('.pdp__current-price');
        if (currentPriceEl) currentPriceEl.textContent = priceText;
        const stickyPriceEl = this.section?.querySelector('[data-sticky-price]');
        if (stickyPriceEl) stickyPriceEl.textContent = priceText;
      }

      const variantId = this.querySelector('[data-variant-id]')?.value || '';
      if (!this.hasAttribute('data-featured-product')) {
        const currentUrl = new URL(location.href);
        if (planId) currentUrl.searchParams.set('selling_plan', planId);
        else currentUrl.searchParams.delete('selling_plan');
        history.replaceState({}, '', currentUrl);
      }

      this.sellingPlanRequest?.abort();
      const request = new AbortController();
      this.sellingPlanRequest = request;
      const fetchUrl = new URL(this.dataset.productUrl, location.origin);
      if (!this.hasAttribute('data-featured-product')) fetchUrl.searchParams.set('section_id', this.dataset.sectionId);
      if (variantId) fetchUrl.searchParams.set('variant', variantId);
      if (planId) fetchUrl.searchParams.set('selling_plan', planId);

      try {
        const response = await fetch(fetchUrl, { signal: request.signal });
        if (!response.ok) return;
        const html = new DOMParser().parseFromString(await response.text(), 'text/html');
        const fresh = html.querySelector('product-info');
        if (!fresh || request !== this.sellingPlanRequest) return;
        const oldPrice = this.querySelector('[data-price-block]');
        const freshPrice = fresh.querySelector('[data-price-block]');
        if (oldPrice && freshPrice) oldPrice.innerHTML = freshPrice.innerHTML;
        const stickyPrice = this.section?.querySelector('[data-sticky-price]');
        const freshStickyPrice = html.querySelector('[data-sticky-price]');
        if (stickyPrice && freshStickyPrice) stickyPrice.textContent = freshStickyPrice.textContent;
      } catch (error) {
        if (error.name !== 'AbortError') {
          // Synchronous price fallback already applied above
        }
      }
    }
    async updateVariant(changedInput) {
      this.request?.abort();
      this.sellingPlanRequest?.abort();
      const productUrl = changedInput.dataset.productUrl;
      if (productUrl && productUrl !== this.dataset.productUrl) { location.href = productUrl; return; }
      const groups = [...this.querySelectorAll('[data-option-position]')];
      const selected = groups.map(group => group.querySelector(':checked')?.dataset.optionValueId).filter(Boolean);
      if (selected.length !== groups.length) {
        this.restoreOptions();
        if (this.status) this.status.textContent = this.dataset.variantError;
        return;
      }
      const request = new AbortController();
      this.request = request;
      this.variantPending = true;
      this.setPurchasable(this.isPurchasable);
      if (this.status) this.status.textContent = '';
      const activeSellingPlanId = this.currentSellingPlanId();
      const url = new URL(this.dataset.productUrl, location.origin);
      if (!this.hasAttribute('data-featured-product')) url.searchParams.set('section_id', this.dataset.sectionId);
      url.searchParams.set('option_values', selected.join(','));
      if (activeSellingPlanId) url.searchParams.set('selling_plan', activeSellingPlanId);
      try {
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok) throw new Error('Variant request failed');
        const html = new DOMParser().parseFromString(await response.text(), 'text/html');
        const fresh = html.querySelector('product-info');
        if (!fresh) throw new Error('Product section unavailable');
        if (request !== this.request) return;
        const freshId = fresh.querySelector('[data-variant-id]')?.value || '';
        const variantInput = this.querySelector('[data-variant-id]');
        if (variantInput) {
          variantInput.value = freshId;
          variantInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
        for (const selector of ['[data-price-block]', '[data-pickup-block]', '[data-selling-plan-block]']) {
          const oldNode = this.querySelector(selector);
          const newNode = fresh.querySelector(selector);
          if (oldNode) oldNode.innerHTML = newNode?.innerHTML || '';
        }
        const skuRow = this.querySelector('[data-product-sku-row]');
        const freshSkuRow = fresh.querySelector('[data-product-sku-row]');
        if (skuRow && freshSkuRow) {
          skuRow.hidden = freshSkuRow.hidden;
          skuRow.querySelector('[data-product-sku]').textContent = freshSkuRow.querySelector('[data-product-sku]').textContent;
        }
        const informationTab = this.querySelector('[data-product-information]');
        const freshInformationTab = fresh.querySelector('[data-product-information]');
        if (informationTab && freshInformationTab) informationTab.hidden = freshInformationTab.hidden;
        const oldButton = this.querySelector('[data-main-add]');
        const newButton = fresh.querySelector('[data-main-add]');
        if (oldButton && newButton) {
          oldButton.innerHTML = newButton.innerHTML;
        }
        fresh.querySelectorAll('[data-option-value-id]').forEach(input => {
          const current = this.hasAttribute('data-featured-product')
            ? this.querySelector(`[data-option-value-id="${CSS.escape(input.dataset.optionValueId)}"]`)
            : this.querySelector(`#${CSS.escape(input.id)}`);
          if (current) {
            current.checked = input.checked;
            current.dataset.productUrl = input.dataset.productUrl || '';
            if (input.dataset.unavailable === 'true') current.dataset.unavailable = 'true';
            else current.removeAttribute('data-unavailable');
            const label = current.nextElementSibling;
            const freshLabel = input.nextElementSibling;
            if (label && freshLabel) {
              label.className = freshLabel.className;
              if (label.innerHTML !== freshLabel.innerHTML) label.innerHTML = freshLabel.innerHTML;
            }
          }
        });
        this.bindSwatchImages();
        groups.forEach(group => {
          const label = group.querySelector('[data-selected-option]');
          if (label) label.textContent = group.querySelector(':checked')?.value || '';
        });
        this.committedOptions = this.selectedOptionIds();
        const sticky = this.section.querySelector('[data-sticky-bar]');
        if (sticky) {
          const freshSticky = html.querySelector('[data-sticky-bar]');
          const price = freshSticky?.querySelector('[data-sticky-price]');
          const variantText = freshSticky?.querySelector('[data-sticky-variant]');
          const stickyPrice = sticky.querySelector('[data-sticky-price]');
          const stickyVariant = sticky.querySelector('[data-sticky-variant]');
          const stickyImage = sticky.querySelector('[data-sticky-image]');
          const stickyAddLabel = sticky.querySelector('[data-sticky-add-label]');
          const freshStickyAddLabel = freshSticky?.querySelector('[data-sticky-add-label]') || newButton?.querySelector('[data-add-label]');
          if (stickyPrice) stickyPrice.textContent = price?.textContent || '';
          if (stickyVariant) stickyVariant.textContent = variantText?.textContent || '';
          if (stickyImage) stickyImage.innerHTML = freshSticky?.querySelector('[data-sticky-image]')?.innerHTML || '';
          if (stickyAddLabel && freshStickyAddLabel) stickyAddLabel.textContent = freshStickyAddLabel.textContent;
        }
        const mediaId = html.querySelector('.pdp__media-item.is-active')?.dataset.mediaId;
        if (mediaId) this.gallery?.activateMedia(mediaId);
        const selectedVariantUrl = new URL(this.dataset.productUrl, location.origin);
        if (freshId) selectedVariantUrl.searchParams.set('variant', freshId);
        else selectedVariantUrl.searchParams.set('option_values', selected.join(','));
        const updatedPlanId = this.currentSellingPlanId();
        if (updatedPlanId) selectedVariantUrl.searchParams.set('selling_plan', updatedPlanId);
        const shareButton = this.querySelector('[data-share]');
        if (shareButton) shareButton.dataset.url = selectedVariantUrl.href;
        if (!this.hasAttribute('data-featured-product')) history.replaceState({}, '', selectedVariantUrl);
        this.setPurchasable(!!freshId && !!newButton && !newButton.disabled);
        this.dispatchEvent(new CustomEvent('product:variant-change', { bubbles: true, detail: { variantId: freshId } }));
      } catch (error) {
        if (error.name !== 'AbortError' && request === this.request) {
          this.restoreOptions();
          if (this.status) this.status.textContent = this.dataset.variantError;
        }
      } finally {
        if (request === this.request) {
          this.variantPending = false;
          this.setPurchasable(this.isPurchasable);
        }
      }
    }
    async addToCart(event) {
      const button = this.querySelector('[data-main-add]');
      if (event.submitter && event.submitter !== button) return;
      event.preventDefault();
      if (!button || button.disabled) return;
      this.adding = true;
      this.setPurchasable(this.isPurchasable);
      this.querySelectorAll('[data-option-value-id]').forEach(input => { input.disabled = true; });
      button.classList.add('is-loading');
      const spinner = button.querySelector('.pdp__add-btn-spinner');
      if (spinner) spinner.hidden = false;
      const label = button.querySelector('[data-add-label]');
      const original = label ? label.textContent : button.textContent;
      if (label) label.textContent = this.dataset.adding;
      const data = new FormData(this.form);
      [...data.keys()]
        .filter(key => key.startsWith('pdp-option-') || key.startsWith('pdp-selling-plan-group-'))
        .forEach(key => data.delete(key));
      const cartUrl = (document.body.dataset.cartAddUrl || '/cart/add').replace(/\.js$/, '') + '.js';
      try {
        const response = await fetch(cartUrl, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        const result = await response.json();
        if (!response.ok) throw new Error(result.description || result.message || this.dataset.cartError);
        this.status.textContent = this.dataset.added;
        if (window.CartDrawer?.openAfterAdd) {
          try {
            await window.CartDrawer.openAfterAdd(button, result);
          } catch {
            document.dispatchEvent(new CustomEvent('cart:refresh', { bubbles: true }));
            document.dispatchEvent(new CustomEvent('cart:open', { bubbles: true, detail: { trigger: button } }));
          }
        } else {
          document.dispatchEvent(new CustomEvent('cart:refresh', { bubbles: true }));
          document.dispatchEvent(new CustomEvent('cart:open', { bubbles: true, detail: { trigger: button } }));
        }
      } catch (error) {
        this.status.textContent = error.message || this.dataset.cartError;
      } finally {
        if (label) label.textContent = original;
        if (spinner) spinner.hidden = true;
        button.classList.remove('is-loading');
        this.querySelectorAll('[data-option-value-id]').forEach(input => { input.disabled = false; });
        this.adding = false;
        this.setPurchasable(this.isPurchasable);
      }
    }
  }

  class ProductStickyBar extends HTMLElement {
    connectedCallback() {
      const section = this.closest('.pdp');
      const main = section?.querySelector('[data-main-add]');
      if (!main) return;
      this.querySelector('[data-sticky-add]')?.addEventListener('click', () => main.click());
      if (!('IntersectionObserver' in window)) return;
      this.mainPassed = false;
      this.sectionVisible = true;
      this.buttonObserver = new IntersectionObserver(entries => {
        this.mainPassed = !entries[0].isIntersecting && entries[0].boundingClientRect.top < 0;
        this.updateVisibility();
      });
      this.sectionObserver = new IntersectionObserver(entries => {
        this.sectionVisible = entries[0].isIntersecting;
        this.updateVisibility();
      });
      this.buttonObserver.observe(main);
      this.sectionObserver.observe(section);
    }
    updateVisibility() { this.hidden = !this.mainPassed || !this.sectionVisible; }
    disconnectedCallback() {
      this.buttonObserver?.disconnect();
      this.sectionObserver?.disconnect();
    }
  }
  if (!customElements.get('product-media-gallery')) customElements.define('product-media-gallery', ProductMediaGallery);
  if (!customElements.get('product-info')) customElements.define('product-info', ProductInfo);
  if (!customElements.get('product-sticky-bar')) customElements.define('product-sticky-bar', ProductStickyBar);
})();
