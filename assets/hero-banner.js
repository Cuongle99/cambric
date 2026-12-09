/**
 * Interactive 4-Column Fashion Hero Banner
 * Desktop (>=1024px): Interactive horizontal accordion
 * Tablet & Mobile (<1024px): Infinite autoplay CSS scroll-snap slider with pagination dots
 * Shopify Theme Store Compliant Web Component
 */

if (!customElements.get('interactive-hero')) {
  class InteractiveHero extends HTMLElement {
    constructor() {
      super();
      this.pinnedPanel = null;
      this.activePanel = null;
      this.pendingHoverPanel = null;
      this.currentSlideIndex = 0;
      this.isSliderMode = false;
      this.recentering = false;
      this.isProgrammaticScroll = false;
      this.isInView = true;
      this.hovered = false;
      this.focused = false;
      this.touching = false;
      this.editorSelected = false;
      this.lastWidth = 0;
      this.lastTouchTime = 0;
      this.loopBefore = null;
      this.loopAfter = null;
      this.autoplayTimer = null;
      this.leaveTimeout = null;
      this.hoverDebounce = null;
      this.settleTimer = null;
      this.scrollRaf = null;
      this.scrollSettleTimer = null;
      this.programmaticTimer = null;
      this.dragging = false;
      this.suppressClick = false;
      this.dragStartX = 0;
      this.dragLastX = 0;
      this.dragStartScrollLeft = 0;
      this.handleBlockSelect = this.handleBlockSelect.bind(this);
      this.handleBlockDeselect = this.handleBlockDeselect.bind(this);
      this.handleSectionSelect = this.handleSectionSelect.bind(this);
      this.handleSectionDeselect = this.handleSectionDeselect.bind(this);
    }

    connectedCallback() {
      this.container = this.querySelector('.hero-container');
      if (!this.container) return;

      this.panels = Array.from(this.querySelectorAll('.hero-panel:not(.hero-panel--clone)'));
      this.dots = Array.from(this.querySelectorAll('[data-hero-dot]'));
      this.counterEl = this.querySelector('[data-hero-counter]');
      this.statusEl = this.querySelector('[data-hero-status]');

      this.events = new AbortController();
      const { signal } = this.events;

      this.mobileQuery = window.matchMedia('(max-width: 1023px)');
      this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.fineHoverQuery = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
      this.direction = getComputedStyle(this.container).direction;

      this.initPanels(signal);
      this.initSliderControls(signal);
      this.initAutoplayListeners(signal);
      this.initEditorEvents(signal);

      this.mobileQuery.addEventListener('change', () => this.syncResponsiveMode(), { signal });
      window.addEventListener(
        'pageshow',
        (event) => {
          if (event.persisted && !this.isSliderMode && !this.pinnedPanel) {
            this.setActivePanel(this.getHoveredPanel());
          }
        },
        { signal }
      );
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
      this.lastWidth = this.container.clientWidth;

      this.syncResponsiveMode({ initial: true });
      this.setAttribute('data-hero-ready', 'true');
    }

    disconnectedCallback() {
      this.stopAutoplay();
      this.clearTimers();
      this.removeLoopClones();
      this.container?.removeAttribute('data-snap-suspended');
      this.removeAttribute('data-hero-ready');
      if (this.scrollRaf) {
        cancelAnimationFrame(this.scrollRaf);
        this.scrollRaf = null;
      }
      this.events?.abort();
      this.resizeObserver?.disconnect();
      this.intersectionObserver?.disconnect();
    }

    clearTimers() {
      if (this.leaveTimeout) {
        clearTimeout(this.leaveTimeout);
        this.leaveTimeout = null;
      }
      if (this.hoverDebounce) {
        clearTimeout(this.hoverDebounce);
        this.hoverDebounce = null;
      }
      this.pendingHoverPanel = null;
      if (this.settleTimer) {
        clearTimeout(this.settleTimer);
        this.settleTimer = null;
      }
      if (this.scrollSettleTimer) {
        clearTimeout(this.scrollSettleTimer);
        this.scrollSettleTimer = null;
      }
      if (this.programmaticTimer) {
        clearTimeout(this.programmaticTimer);
        this.programmaticTimer = null;
      }
    }

    getHoveredPanel() {
      if (!this.container || !this.fineHoverQuery?.matches) return null;
      const hovered = this.container.querySelector('.hero-panel:hover:not(.hero-panel--clone)');
      return hovered && this.panels.includes(hovered) ? hovered : null;
    }

    clearRevealProps() {
      const revealItems = this.querySelectorAll('.expanded-desc, .sub-pill, .cta-explore');
      if (!revealItems.length) return;
      if (window.gsap) {
        window.gsap.killTweensOf(revealItems);
        window.gsap.set(revealItems, { clearProps: 'opacity,transform' });
      } else {
        revealItems.forEach((item) => {
          item.style.removeProperty('opacity');
          item.style.removeProperty('transform');
        });
      }
    }

    makeLoopClone(panel) {
      const clone = panel.cloneNode(true);
      clone.classList.add('hero-panel--clone');
      clone.classList.remove('is-active-panel', 'is-pinned', 'hero-panel--first');
      clone.removeAttribute('data-block-id');
      clone.removeAttribute('tabindex');
      clone.setAttribute('aria-hidden', 'true');
      clone.inert = true;

      Array.from(clone.attributes).forEach((attr) => {
        if (attr.name.startsWith('data-shopify-editor')) {
          clone.removeAttribute(attr.name);
        }
      });

      clone.querySelectorAll('[data-magnetic]').forEach((el) => {
        el.removeAttribute('data-magnetic');
        el.removeAttribute('data-magnetic-bound');
      });

      return clone;
    }

    removeLoopClones() {
      this.loopBefore?.remove();
      this.loopAfter?.remove();
      this.loopBefore = null;
      this.loopAfter = null;
    }

    syncLoopClones() {
      this.removeLoopClones();
      if (!this.container || !this.isSliderMode || this.panels.length < 2) return;

      this.loopBefore = this.makeLoopClone(this.panels[this.panels.length - 1]);
      this.loopAfter = this.makeLoopClone(this.panels[0]);
      this.container.prepend(this.loopBefore);
      this.container.append(this.loopAfter);
    }

    syncResponsiveMode({ initial = false } = {}) {
      const nextSliderMode = this.mobileQuery ? this.mobileQuery.matches : window.innerWidth < 1024;
      const modeChanged = initial || nextSliderMode !== this.isSliderMode;
      this.isSliderMode = nextSliderMode;

      if (!modeChanged) return;

      this.stopAutoplay();
      this.clearTimers();
      this.clearRevealProps();
      this.dragging = false;
      this.touching = false;
      this.suppressClick = false;
      this.isProgrammaticScroll = false;
      this.container.classList.remove('is-dragging');

      if (this.isSliderMode) {
        if (this.panels.length > 1) {
          this.setAttribute('aria-roledescription', 'carousel');
          this.panels.forEach((panel) => {
            panel.setAttribute('aria-roledescription', 'slide');
          });
        }

        this.syncLoopClones();

        const preferredPanel = this.pinnedPanel || this.activePanel;
        const preferredIndex = preferredPanel ? this.panels.indexOf(preferredPanel) : this.currentSlideIndex;
        const targetIndex = preferredIndex >= 0 ? Math.min(this.panels.length - 1, preferredIndex) : 0;

        this.currentSlideIndex = targetIndex;
        this.lastWidth = this.container.clientWidth;
        this.jumpToSlideInstant(targetIndex);
        this.updateDots(targetIndex);
        if (this.panels[targetIndex]) {
          this.setActivePanel(this.panels[targetIndex]);
        }
        this.startAutoplay();
      } else {
        this.removeLoopClones();
        this.container.removeAttribute('data-snap-suspended');
        this.removeAttribute('aria-roledescription');
        this.panels.forEach((panel) => {
          panel.removeAttribute('aria-roledescription');
        });
        this.container.scrollLeft = 0;
        const targetPanel = this.pinnedPanel || this.getHoveredPanel();
        this.setActivePanel(targetPanel);
      }
    }

    handleResize() {
      if (!this.container) return;
      const width = this.container.clientWidth;
      if (!width || width === this.lastWidth) return;
      this.lastWidth = width;

      if (!this.isSliderMode || !this.panels.length) return;
      this.jumpToSlideInstant(this.currentSlideIndex);
    }

    domIndexForSlide(slideIndex) {
      return this.loopBefore ? slideIndex + 1 : slideIndex;
    }

    resolveSlideIndexFromDom(domIndex) {
      if (!this.panels.length) return 0;
      if (!this.loopBefore) {
        return Math.max(0, Math.min(this.panels.length - 1, domIndex));
      }
      if (domIndex <= 0) return this.panels.length - 1;
      if (domIndex >= this.panels.length + 1) return 0;
      return domIndex - 1;
    }

    getDomScrollLeft(domIndex) {
      if (!this.container || !this.panels.length) return 0;
      const maxDom = this.loopBefore ? this.panels.length + 1 : this.panels.length - 1;
      const clamped = Math.max(0, Math.min(maxDom, domIndex));
      const width = this.container.clientWidth;
      return this.direction === 'rtl' ? -clamped * width : clamped * width;
    }

    getDomIndexFromScroll() {
      if (!this.container || !this.panels.length) return 0;
      const width = this.container.clientWidth;
      if (!width) return 0;
      const raw =
        this.direction === 'rtl'
          ? Math.abs(this.container.scrollLeft)
          : Math.max(0, this.container.scrollLeft);
      const maxDom = this.loopBefore ? this.panels.length + 1 : this.panels.length - 1;
      return Math.max(0, Math.min(maxDom, Math.round(raw / width)));
    }

    jumpToSlideInstant(slideIndex) {
      if (!this.container || !this.panels.length) return;
      const clamped = Math.max(0, Math.min(this.panels.length - 1, slideIndex));
      this.recentering = true;
      clearTimeout(this.programmaticTimer);
      clearTimeout(this.scrollSettleTimer);
      this.isProgrammaticScroll = false;
      this.container.setAttribute('data-snap-suspended', 'true');
      this.container.scrollLeft = this.getDomScrollLeft(this.domIndexForSlide(clamped));
      requestAnimationFrame(() => {
        this.container?.removeAttribute('data-snap-suspended');
        this.recentering = false;
      });
    }

    settleLoop() {
      if (!this.isSliderMode || !this.loopBefore || this.recentering || this.isProgrammaticScroll || this.dragging) {
        return;
      }
      const domIndex = this.getDomIndexFromScroll();
      if (domIndex === 0) {
        const lastIndex = this.panels.length - 1;
        this.currentSlideIndex = lastIndex;
        this.updateDots(lastIndex);
        this.setActivePanel(this.panels[lastIndex]);
        this.jumpToSlideInstant(lastIndex);
      } else if (domIndex === this.panels.length + 1) {
        this.currentSlideIndex = 0;
        this.updateDots(0);
        this.setActivePanel(this.panels[0]);
        this.jumpToSlideInstant(0);
      }
    }

    updateDots(activeIndex) {
      this.dots.forEach((dot, idx) => {
        const isActive = idx === activeIndex;
        dot.classList.toggle('is-active', isActive);
        dot.setAttribute('aria-current', isActive ? 'true' : 'false');
      });
      if (this.counterEl && this.panels.length) {
        const cur = String(activeIndex + 1).padStart(2, '0');
        const tot = String(this.panels.length).padStart(2, '0');
        this.counterEl.textContent = `${cur}/${tot}`;
      }
    }

    announceSlide(index) {
      if (!this.statusEl || !this.panels[index]) return;
      const title = this.panels[index].dataset.title || '';
      const template = this.dataset.statusTemplate || 'Slide __INDEX__ of __TOTAL__: __TITLE__';
      this.statusEl.textContent = template
        .replace('__INDEX__', String(index + 1))
        .replace('__TOTAL__', String(this.panels.length))
        .replace('__TITLE__', title);
    }

    /**
     * Navigates to a target slide index.
     * Supports -1 and panels.length when infinite clones are active for wrap transitions.
     */
    goToSlide(stepIndex, { instant = false, announce = false } = {}) {
      if (!this.panels.length) return;

      const total = this.panels.length;
      const canWrapTrack = Boolean(
        this.loopBefore && !instant && !(this.reducedMotionQuery && this.reducedMotionQuery.matches)
      );

      let targetDomIndex;
      let resolvedIndex;

      if (stepIndex < 0) {
        resolvedIndex = ((stepIndex % total) + total) % total;
        targetDomIndex = canWrapTrack && stepIndex === -1 ? 0 : this.domIndexForSlide(resolvedIndex);
      } else if (stepIndex >= total) {
        resolvedIndex = stepIndex % total;
        targetDomIndex = canWrapTrack && stepIndex === total ? total + 1 : this.domIndexForSlide(resolvedIndex);
      } else {
        resolvedIndex = stepIndex;
        targetDomIndex = this.domIndexForSlide(resolvedIndex);
      }

      this.currentSlideIndex = resolvedIndex;
      this.updateDots(resolvedIndex);
      this.setActivePanel(this.panels[resolvedIndex]);

      if (announce) {
        this.announceSlide(resolvedIndex);
      }

      if (!this.isSliderMode || !this.container) return;

      if (this.loopBefore && stepIndex >= 0 && stepIndex < total) {
        const currentDom = this.getDomIndexFromScroll();
        if (currentDom === 0 || currentDom === total + 1) {
          this.jumpToSlideInstant(currentDom === 0 ? total - 1 : 0);
        }
      }

      const targetLeft = this.getDomScrollLeft(targetDomIndex);
      const useInstant = instant || (this.reducedMotionQuery && this.reducedMotionQuery.matches);

      if (useInstant) {
        this.jumpToSlideInstant(resolvedIndex);
        return;
      }

      if (Math.abs(this.container.scrollLeft - targetLeft) <= 1) {
        this.isProgrammaticScroll = false;
        this.settleLoop();
        return;
      }

      this.isProgrammaticScroll = true;
      clearTimeout(this.programmaticTimer);
      clearTimeout(this.scrollSettleTimer);

      const finish = () => {
        if (!this.isProgrammaticScroll) return;
        this.isProgrammaticScroll = false;
        clearTimeout(this.programmaticTimer);
        this.container?.removeEventListener('scrollend', finish);
        this.settleLoop();
      };

      this.container.addEventListener('scrollend', finish, {
        once: true,
        signal: this.events.signal
      });
      this.programmaticTimer = setTimeout(finish, 550);

      this.container.scrollTo({
        left: targetLeft,
        behavior: 'smooth'
      });
    }

    canAutoplay() {
      return Boolean(
        this.isSliderMode &&
          this.panels.length > 1 &&
          this.dataset.autoplay !== 'false' &&
          !(this.reducedMotionQuery && this.reducedMotionQuery.matches) &&
          !this.hovered &&
          !this.focused &&
          !this.touching &&
          !this.dragging &&
          !this.pinnedPanel &&
          !this.editorSelected &&
          this.isInView &&
          !document.hidden
      );
    }

    startAutoplay() {
      if (this.autoplayTimer || !this.canAutoplay()) return;
      const interval = Math.max(3000, parseInt(this.dataset.autoplayInterval, 10) || 5000);
      this.autoplayTimer = setInterval(() => {
        if (!this.canAutoplay()) {
          this.stopAutoplay();
          return;
        }
        this.goToSlide(this.currentSlideIndex + 1);
      }, interval);
    }

    stopAutoplay() {
      if (this.autoplayTimer) {
        clearInterval(this.autoplayTimer);
        this.autoplayTimer = null;
      }
    }

    restartAutoplay() {
      this.stopAutoplay();
      this.startAutoplay();
    }

    initAutoplayListeners(signal) {
      this.addEventListener(
        'mouseenter',
        () => {
          if (!this.fineHoverQuery?.matches) return;
          this.hovered = true;
          this.stopAutoplay();
        },
        { signal }
      );

      this.addEventListener(
        'mouseleave',
        () => {
          if (!this.fineHoverQuery?.matches) return;
          this.hovered = false;
          this.startAutoplay();
        },
        { signal }
      );

      this.addEventListener(
        'focusin',
        () => {
          this.focused = true;
          this.stopAutoplay();
        },
        { signal }
      );

      this.addEventListener(
        'focusout',
        (event) => {
          if (this.contains(event.relatedTarget)) return;
          this.focused = false;
          this.startAutoplay();
          if (!this.isSliderMode && !this.pinnedPanel) {
            this.setActivePanel(this.getHoveredPanel());
          }
        },
        { signal }
      );

      this.container.addEventListener(
        'pointerdown',
        (event) => {
          if (event.pointerType === 'mouse') return;
          this.touching = true;
          this.stopAutoplay();
        },
        { passive: true, signal }
      );

      const endTouch = (event) => {
        if (event.pointerType === 'mouse' || !this.touching) return;
        this.touching = false;
        this.restartAutoplay();
      };

      this.container.addEventListener('pointerup', endTouch, { passive: true, signal });
      this.container.addEventListener('pointercancel', endTouch, { passive: true, signal });

      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) {
            this.stopAutoplay();
          } else {
            this.startAutoplay();
          }
        },
        { signal }
      );

      this.reducedMotionQuery?.addEventListener(
        'change',
        () => {
          this.stopAutoplay();
          this.startAutoplay();
        },
        { signal }
      );

      if ('IntersectionObserver' in window) {
        this.intersectionObserver = new IntersectionObserver(
          (entries) => {
            const entry = entries[0];
            if (!entry) return;
            this.isInView = entry.isIntersecting;
            if (this.isInView) {
              this.startAutoplay();
            } else {
              this.stopAutoplay();
            }
          },
          { threshold: 0.1 }
        );
        this.intersectionObserver.observe(this);
      }
    }

    setActivePanel(panel) {
      if (this.activePanel === panel) return;
      this.activePanel = panel;

      if (this.settleTimer) {
        clearTimeout(this.settleTimer);
        this.settleTimer = null;
      }

      if (!panel) {
        const wasInteracting = !this.isSliderMode && this.container.classList.contains('is-interacting');
        this.container.classList.remove('is-interacting');
        this.panels.forEach((p) => {
          p.classList.remove('is-active-panel');
        });

        if (wasInteracting) {
          this.container.classList.add('is-settling');
          this.settleTimer = setTimeout(() => {
            this.container?.classList.remove('is-settling');
            this.settleTimer = null;
          }, 520);
        } else {
          this.container.classList.remove('is-settling');
        }

        this.dispatchEvent(
          new CustomEvent('hero:panel-change', {
            detail: { panel: null, title: '' }
          })
        );
        return;
      }

      this.container.classList.remove('is-settling');
      this.container.classList.add('is-interacting');

      this.panels.forEach((p) => {
        p.classList.toggle('is-active-panel', p === panel);
      });

      this.dispatchEvent(
        new CustomEvent('hero:panel-change', {
          detail: { panel, title: panel.dataset.title || '' }
        })
      );
    }

    activateHoveredPanel(panel, { immediate = false } = {}) {
      if (this.isSliderMode || this.pinnedPanel || !panel) return;
      if (this.leaveTimeout) {
        clearTimeout(this.leaveTimeout);
        this.leaveTimeout = null;
      }

      if (panel === this.activePanel) {
        if (this.hoverDebounce) {
          clearTimeout(this.hoverDebounce);
          this.hoverDebounce = null;
        }
        this.pendingHoverPanel = null;
        return;
      }

      // Avoid resetting the hover-intent timer when pointer moves within the same target column
      if (!immediate && this.activePanel) {
        if (this.hoverDebounce && this.pendingHoverPanel === panel) return;
        if (this.hoverDebounce) clearTimeout(this.hoverDebounce);
        this.pendingHoverPanel = panel;
        this.hoverDebounce = setTimeout(() => {
          this.hoverDebounce = null;
          this.pendingHoverPanel = null;
          this.setActivePanel(panel);
        }, 35);
      } else {
        if (this.hoverDebounce) {
          clearTimeout(this.hoverDebounce);
          this.hoverDebounce = null;
        }
        this.pendingHoverPanel = null;
        this.setActivePanel(panel);
      }
    }

    initPanels(signal) {
      this.container.addEventListener(
        'pointerdown',
        (event) => {
          if (event.pointerType === 'touch') {
            this.lastTouchTime = Date.now();
          }
        },
        { passive: true, signal }
      );

      this.container.addEventListener(
        'pointermove',
        (event) => {
          if (this.isSliderMode || this.pinnedPanel || event.pointerType === 'touch') return;
          const panel = event.target.closest('.hero-panel:not(.hero-panel--clone)');
          if (panel) {
            this.activateHoveredPanel(panel);
          }
        },
        { passive: true, signal }
      );

      this.container.addEventListener(
        'click',
        (event) => {
          if (this.isSliderMode || this.pinnedPanel) return;
          if (event.target.closest('a, button')) return;
          const panel = event.target.closest('.hero-panel:not(.hero-panel--clone)');
          if (panel) {
            this.activateHoveredPanel(panel, { immediate: true });
          }
        },
        { signal }
      );

      this.panels.forEach((panel, index) => {
        panel.addEventListener(
          'mouseenter',
          () => {
            if (this.isSliderMode || Date.now() - this.lastTouchTime < 500) return;
            this.activateHoveredPanel(panel);
          },
          { signal }
        );

        panel.addEventListener(
          'focusin',
          () => {
            if (this.isSliderMode) {
              if (index !== this.currentSlideIndex) {
                requestAnimationFrame(() => {
                  this.goToSlide(index, { instant: true });
                });
              }
              return;
            }
            if (this.leaveTimeout) {
              clearTimeout(this.leaveTimeout);
              this.leaveTimeout = null;
            }
            if (this.hoverDebounce) {
              clearTimeout(this.hoverDebounce);
              this.hoverDebounce = null;
            }
            this.pendingHoverPanel = null;
            if (!this.pinnedPanel) {
              this.setActivePanel(panel);
            }
          },
          { signal }
        );

        const pinBtn = panel.querySelector('.pin-btn');
        if (pinBtn) {
          pinBtn.addEventListener(
            'click',
            (e) => {
              e.stopPropagation();
              if (this.pinnedPanel === panel) {
                this.pinnedPanel = null;
                this.container.classList.remove('has-pinned');
                panel.classList.remove('is-pinned');
                pinBtn.classList.remove('is-pinned');
                this.setActivePanel(panel);
              } else {
                this.pinnedPanel = panel;
                this.container.classList.add('has-pinned');
                this.panels.forEach((p) => {
                  p.classList.remove('is-pinned');
                  const btn = p.querySelector('.pin-btn');
                  if (btn) btn.classList.remove('is-pinned');
                });
                panel.classList.add('is-pinned');
                pinBtn.classList.add('is-pinned');
                this.setActivePanel(panel);
              }
            },
            { signal }
          );
        }
      });

      this.container.addEventListener(
        'mouseenter',
        () => {
          if (this.isSliderMode) return;
          if (this.leaveTimeout) {
            clearTimeout(this.leaveTimeout);
            this.leaveTimeout = null;
          }
        },
        { signal }
      );

      this.container.addEventListener(
        'mouseleave',
        () => {
          if (this.isSliderMode) return;
          if (this.hoverDebounce) {
            clearTimeout(this.hoverDebounce);
            this.hoverDebounce = null;
          }
          this.pendingHoverPanel = null;
          if (!this.pinnedPanel) {
            if (this.leaveTimeout) clearTimeout(this.leaveTimeout);
            this.leaveTimeout = setTimeout(() => {
              this.leaveTimeout = null;
              this.setActivePanel(null);
            }, 75);
          }
        },
        { signal }
      );
    }

    initSliderControls(signal) {
      // Sync dots and loop wrap on touch/native scroll
      this.container.addEventListener(
        'scroll',
        () => {
          if (!this.isSliderMode || this.recentering || this.isProgrammaticScroll || this.dragging) return;

          if (!this.scrollRaf) {
            this.scrollRaf = requestAnimationFrame(() => {
              this.scrollRaf = null;
              const domIdx = this.getDomIndexFromScroll();
              const resolved = this.resolveSlideIndexFromDom(domIdx);
              if (resolved !== this.currentSlideIndex) {
                this.currentSlideIndex = resolved;
                this.updateDots(resolved);
                if (this.panels[resolved]) {
                  this.setActivePanel(this.panels[resolved]);
                }
              }
            });
          }

          clearTimeout(this.scrollSettleTimer);
          this.scrollSettleTimer = setTimeout(() => {
            this.settleLoop();
            this.restartAutoplay();
          }, 150);
        },
        { passive: true, signal }
      );

      this.container.addEventListener(
        'scrollend',
        () => {
          if (!this.isSliderMode || this.recentering || this.isProgrammaticScroll || this.dragging) return;
          clearTimeout(this.scrollSettleTimer);
          this.settleLoop();
          this.restartAutoplay();
        },
        { signal }
      );

      // Dot button clicks
      this.dots.forEach((dot, index) => {
        dot.addEventListener(
          'click',
          () => {
            if (!this.isSliderMode) return;
            this.goToSlide(index, { announce: true });
            this.restartAutoplay();
          },
          { signal }
        );
      });

      // Keyboard navigation (ArrowLeft, ArrowRight, Home, End) in slider mode
      this.addEventListener(
        'keydown',
        (event) => {
          if (!this.isSliderMode || this.panels.length <= 1) return;
          if (event.altKey || event.ctrlKey || event.metaKey) return;

          const dotTarget = event.target.closest('.hero-dot');
          const panelTarget = event.target.closest('.hero-panel');
          if (!dotTarget && !panelTarget) return;

          const total = this.panels.length;
          const isRtl = this.direction === 'rtl';
          let stepIndex = null;

          switch (event.key) {
            case 'ArrowRight':
              stepIndex = this.currentSlideIndex + (isRtl ? -1 : 1);
              break;
            case 'ArrowLeft':
              stepIndex = this.currentSlideIndex + (isRtl ? 1 : -1);
              break;
            case 'Home':
              stepIndex = 0;
              break;
            case 'End':
              stepIndex = total - 1;
              break;
            default:
              return;
          }

          event.preventDefault();
          const resolvedFocusIndex = ((stepIndex % total) + total) % total;
          this.goToSlide(stepIndex, { announce: true });
          this.restartAutoplay();

          if (dotTarget && this.dots[resolvedFocusIndex]) {
            this.dots[resolvedFocusIndex].focus({ preventScroll: true });
          } else if (event.target === panelTarget && this.panels[resolvedFocusIndex]) {
            this.panels[resolvedFocusIndex].focus({ preventScroll: true });
          }
        },
        { signal }
      );

      // Mouse drag support for <1024px viewport testing on desktop pointers
      this.container.addEventListener(
        'pointerdown',
        (event) => {
          if (!this.isSliderMode || event.pointerType !== 'mouse' || event.button !== 0) return;
          if (event.target.closest('a, button, input, select, textarea')) return;
          this.dragging = true;
          this.suppressClick = false;
          this.dragStartX = event.clientX;
          this.dragLastX = event.clientX;
          this.dragStartScrollLeft = this.container.scrollLeft;
          this.stopAutoplay();
        },
        { signal }
      );

      this.container.addEventListener(
        'pointermove',
        (event) => {
          if (!this.dragging) return;
          if (!this.suppressClick && Math.abs(event.clientX - this.dragStartX) < 6) return;
          if (!this.suppressClick) {
            this.suppressClick = true;
            this.container.classList.add('is-dragging');
            this.container.setPointerCapture(event.pointerId);
          }
          this.container.scrollLeft -= event.clientX - this.dragLastX;
          this.dragLastX = event.clientX;
          event.preventDefault();
        },
        { signal }
      );

      const endMouseDrag = (event) => {
        if (!this.dragging) return;
        this.dragging = false;
        this.container.classList.remove('is-dragging');
        if (event && this.container.hasPointerCapture(event.pointerId)) {
          this.container.releasePointerCapture(event.pointerId);
        }

        if (this.suppressClick) {
          const width = this.container.clientWidth || 1;
          const moved = this.container.scrollLeft - this.dragStartScrollLeft;
          const threshold = width * 0.15;
          let targetStep = this.currentSlideIndex;
          if (Math.abs(moved) > threshold) {
            const step = moved > 0 ? 1 : -1;
            const dirStep = this.direction === 'rtl' ? -step : step;
            targetStep = this.currentSlideIndex + dirStep;
          }
          this.goToSlide(targetStep);
          setTimeout(() => {
            this.suppressClick = false;
          }, 0);
        }
        this.restartAutoplay();
      };

      this.container.addEventListener('pointerup', endMouseDrag, { signal });
      this.container.addEventListener('pointercancel', endMouseDrag, { signal });
      this.container.addEventListener(
        'click',
        (event) => {
          if (!this.suppressClick) return;
          event.preventDefault();
          event.stopPropagation();
          this.suppressClick = false;
        },
        { capture: true, signal }
      );
    }

    initEditorEvents(signal) {
      document.addEventListener('shopify:block:select', this.handleBlockSelect, { signal });
      document.addEventListener('shopify:block:deselect', this.handleBlockDeselect, { signal });
      document.addEventListener('shopify:section:select', this.handleSectionSelect, { signal });
      document.addEventListener('shopify:section:deselect', this.handleSectionDeselect, { signal });
    }

    isEditorSectionEvent(event) {
      return event.detail?.sectionId === this.dataset.sectionId || event.target?.contains(this);
    }

    handleSectionSelect(event) {
      if (!this.isEditorSectionEvent(event)) return;
      this.editorSelected = true;
      this.stopAutoplay();
    }

    handleSectionDeselect(event) {
      if (!this.isEditorSectionEvent(event)) return;
      this.editorSelected = false;
      this.startAutoplay();
    }

    handleBlockSelect(event) {
      if (!event.detail || !event.detail.blockId) return;
      const targetPanel = this.querySelector(`[data-block-id="${event.detail.blockId}"]`);
      if (!targetPanel) return;

      this.pinnedPanel = targetPanel;
      this.container.classList.add('has-pinned');
      this.panels.forEach((p) => p.classList.toggle('is-pinned', p === targetPanel));
      this.stopAutoplay();
      const index = this.panels.indexOf(targetPanel);

      if (this.isSliderMode && index >= 0) {
        this.goToSlide(index);
      } else {
        this.setActivePanel(targetPanel);
      }
    }

    handleBlockDeselect(event) {
      if (event.detail && event.detail.blockId) {
        const owned = this.querySelector(`[data-block-id="${event.detail.blockId}"]`);
        if (!owned) return;
      }
      this.pinnedPanel = null;
      this.container.classList.remove('has-pinned');
      this.panels.forEach((p) => p.classList.remove('is-pinned'));
      if (!this.isSliderMode) {
        this.setActivePanel(this.getHoveredPanel());
      } else {
        this.startAutoplay();
      }
    }
  }

  customElements.define('interactive-hero', InteractiveHero);
}
