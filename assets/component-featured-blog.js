/**
 * Nexora - Featured Blog Custom Element & Animation Controller
 * Implements: Staggered Entrance, 3D Spatial Tilt, Spotlight, Parallax,
 * Interactive Split Stage Controller, Expanding Kinetic Accordion,
 * and Cursor-Tracking Floating Image Reveal Controller.
 */
if (!customElements.get('featured-blog')) {
  class FeaturedBlog extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;

      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.finePointer = window.matchMedia('(min-width: 750px) and (pointer: fine)');
      this.events = new AbortController();
      const signal = this.events.signal;

      this.cards = Array.from(this.querySelectorAll('.article-card'));
      this.parallaxTargets = Array.from(this.querySelectorAll('[data-parallax-target]'));

      // 1. Entrance Effects via IntersectionObserver
      const enableEntrance = this.getAttribute('data-entrance') === 'true';
      if (enableEntrance && !this.reducedMotion.matches) {
        this.initEntrance();
      } else {
        this.classList.add('is-in-view');
      }

      // 2. 3D Tilt & Cursor Spotlight
      const enableTilt = this.getAttribute('data-tilt') === 'true';
      if (enableTilt && !this.reducedMotion.matches && this.finePointer.matches) {
        this.initTiltAndSpotlight(signal);
      }

      // 3. Scroll Parallax
      const enableParallax = this.getAttribute('data-parallax') === 'true';
      if (enableParallax && !this.reducedMotion.matches) {
        this.initParallax(signal);
      }

      // 4. Interactive Split Stage Controller
      this.initStageController(signal);

      // 5. Expanding Kinetic Accordion Controller
      this.initAccordionController(signal);

      // 6. Floating Image Reveal Controller (Cursor Follower)
      this.initFloatingRevealController(signal);

      // 7. Luxury Magazine Overlay Carousel Controller
      this.initOverlayCarouselController(signal);
    }

    initEntrance() {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              this.classList.add('is-in-view');
              observer.disconnect();
            }
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
      );

      observer.observe(this);
    }

    initTiltAndSpotlight(signal) {
      this.cards.forEach((card) => {
        let isHovered = false;
        let rafId = null;
        let mouseX = 0;
        let mouseY = 0;
        let currentTiltX = 0;
        let currentTiltY = 0;

        const updateTilt = () => {
          if (!isHovered) {
            currentTiltX += (0 - currentTiltX) * 0.14;
            currentTiltY += (0 - currentTiltY) * 0.14;

            card.style.transform = `perspective(1000px) rotateX(${currentTiltX.toFixed(2)}deg) rotateY(${currentTiltY.toFixed(2)}deg) translateY(0px)`;

            if (Math.abs(currentTiltX) > 0.05 || Math.abs(currentTiltY) > 0.05) {
              rafId = requestAnimationFrame(updateTilt);
            } else {
              card.style.transform = '';
              rafId = null;
            }
            return;
          }

          const rect = card.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;

          const relX = Math.max(0, Math.min(1, (mouseX - rect.left) / rect.width));
          const relY = Math.max(0, Math.min(1, (mouseY - rect.top) / rect.height));

          const targetTiltX = (0.5 - relY) * 8;
          const targetTiltY = (relX - 0.5) * 8;

          currentTiltX += (targetTiltX - currentTiltX) * 0.16;
          currentTiltY += (targetTiltY - currentTiltY) * 0.16;

          card.style.transform = `perspective(1000px) rotateX(${currentTiltX.toFixed(2)}deg) rotateY(${currentTiltY.toFixed(2)}deg) translateY(-6px)`;
          card.style.setProperty('--spotlight-x', `${(relX * 100).toFixed(1)}%`);
          card.style.setProperty('--spotlight-y', `${(relY * 100).toFixed(1)}%`);

          rafId = requestAnimationFrame(updateTilt);
        };

        card.addEventListener(
          'pointerenter',
          (e) => {
            if (this.reducedMotion.matches || !this.finePointer.matches) return;
            isHovered = true;
            mouseX = e.clientX;
            mouseY = e.clientY;
            card.classList.add('is-hovered');
            if (!rafId) rafId = requestAnimationFrame(updateTilt);
          },
          { signal }
        );

        card.addEventListener(
          'pointermove',
          (e) => {
            mouseX = e.clientX;
            mouseY = e.clientY;
          },
          { signal, passive: true }
        );

        card.addEventListener(
          'pointerleave',
          () => {
            isHovered = false;
            card.classList.remove('is-hovered');
            if (!rafId) rafId = requestAnimationFrame(updateTilt);
          },
          { signal }
        );
      });
    }

    initParallax(signal) {
      if (!this.parallaxTargets.length) return;

      let ticking = false;

      const onScroll = () => {
        if (ticking) return;
        ticking = true;

        requestAnimationFrame(() => {
          const rect = this.getBoundingClientRect();
          const winHeight = window.innerHeight;

          if (rect.bottom > 0 && rect.top < winHeight) {
            const progress = (winHeight - rect.top) / (winHeight + rect.height);
            const clamped = Math.max(0, Math.min(1, progress));
            const offset = (clamped - 0.5) * 44;

            this.parallaxTargets.forEach((target) => {
              target.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
            });
          }
          ticking = false;
        });
      };

      window.addEventListener('scroll', onScroll, { passive: true, signal });
      onScroll();
    }

    initStageController(signal) {
      const stage = this.querySelector('[data-stage-viewport]');
      const tabs = Array.from(this.querySelectorAll('[data-tab-index]'));
      const slides = Array.from(this.querySelectorAll('[data-stage-index]'));

      if (!stage || !tabs.length || !slides.length) return;

      const activateSlide = (targetIndex) => {
        tabs.forEach((tab) => {
          const isActive = tab.getAttribute('data-tab-index') === targetIndex;
          tab.classList.toggle('is-active', isActive);
          tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });

        slides.forEach((slide) => {
          const isActive = slide.getAttribute('data-stage-index') === targetIndex;
          slide.classList.toggle('is-active', isActive);
        });
      };

      tabs.forEach((tab) => {
        const idx = tab.getAttribute('data-tab-index');

        tab.addEventListener('click', () => activateSlide(idx), { signal });

        if (this.finePointer.matches) {
          tab.addEventListener('pointerenter', () => activateSlide(idx), { signal });
        }
      });
    }

    initAccordionController(signal) {
      const panels = Array.from(this.querySelectorAll('[data-accordion-panel]'));
      if (!panels.length) return;

      const expandPanel = (selectedPanel) => {
        panels.forEach((p) => {
          p.classList.toggle('is-expanded', p === selectedPanel);
        });
      };

      panels.forEach((panel) => {
        panel.addEventListener('click', () => expandPanel(panel), { signal });

        if (this.finePointer.matches) {
          panel.addEventListener('pointerenter', () => expandPanel(panel), { signal });
        }
      });
    }

    initFloatingRevealController(signal) {
      const revealContainer = this.querySelector('[data-list-reveal]');
      const preview = this.querySelector('[data-floating-preview]');
      const previewImg = this.querySelector('[data-floating-img]');
      const previewBadge = this.querySelector('[data-floating-badge]');
      const rows = Array.from(this.querySelectorAll('[data-reveal-row]'));

      if (!revealContainer || !preview || !previewImg || !rows.length) return;
      if (!this.finePointer.matches || this.reducedMotion.matches) return;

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
          // Subtly rotate based on horizontal movement
          const dx = e.movementX || 0;
          targetRot = Math.max(-5, Math.min(5, dx * 0.4));

          if (!rafId && isVisible) {
            rafId = requestAnimationFrame(loop);
          }
        },
        { signal, passive: true }
      );

      rows.forEach((row, index) => {
        const imgSrc = row.getAttribute('data-image-src');
        const imgAlt = row.getAttribute('data-image-alt') || '';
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

            // Alternating initial tilt angle for organic feel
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

    initOverlayCarouselController(signal) {
      const carousel = this.querySelector('[data-overlay-carousel]');
      if (!carousel) return;

      const track = carousel.querySelector('[data-carousel-track]');
      if (!track) return;

      // Clean up previous clones if re-mounting
      track.querySelectorAll('[data-carousel-clone]').forEach((clone) => clone.remove());

      const originalSlides = Array.from(track.querySelectorAll(':scope > [data-carousel-slide]'));
      const prevBtn = carousel.querySelector('[data-carousel-prev]');
      const nextBtn = carousel.querySelector('[data-carousel-next]');
      const progressFill = carousel.querySelector('[data-carousel-progress-fill]');
      const counterCurrent = carousel.querySelector('[data-carousel-current]');

      if (!originalSlides.length) return;

      const count = originalSlides.length;

      // If only 1 slide, disable carousel controls and keep it active
      if (count < 2) {
        originalSlides[0].classList.add('is-active');
        if (prevBtn) prevBtn.disabled = true;
        if (nextBtn) nextBtn.disabled = true;
        if (progressFill) progressFill.style.width = '100%';
        return;
      }

      // Infinite Loop Setup: Clone original slides to prefix and suffix
      const createClones = (cloneType) => {
        const fragment = document.createDocumentFragment();
        originalSlides.forEach((slide) => {
          const clone = slide.cloneNode(true);
          clone.setAttribute('data-carousel-clone', cloneType);
          clone.setAttribute('aria-hidden', 'true');
          clone.removeAttribute('id');
          clone.classList.remove('is-active');
          clone.querySelectorAll('a, button, input, select, textarea').forEach((el) => {
            el.setAttribute('tabindex', '-1');
            el.removeAttribute('id');
          });
          fragment.appendChild(clone);
        });
        return fragment;
      };

      track.insertBefore(createClones('prefix'), originalSlides[0]);
      track.appendChild(createClones('suffix'));

      const allSlides = Array.from(track.querySelectorAll(':scope > [data-carousel-slide]'));

      let currentIndex = count; // Start centered on original slide 0
      let isDragging = false;
      let startX = 0;
      let scrollStartX = 0;
      let dragMoved = false;
      let isProgrammatic = false;
      let scrollTimer = null;

      const getSlideCenterScroll = (slide) => {
        if (!slide) return 0;
        const trackRect = track.getBoundingClientRect();
        const slideRect = slide.getBoundingClientRect();
        const trackCenter = trackRect.left + trackRect.width / 2;
        const slideCenter = slideRect.left + slideRect.width / 2;
        return track.scrollLeft + (slideCenter - trackCenter);
      };

      const getCycleWidth = () => {
        if (allSlides[count] && allSlides[0]) {
          return allSlides[count].offsetLeft - allSlides[0].offsetLeft;
        }
        return 0;
      };

      const checkBoundaries = () => {
        if (isDragging || isProgrammatic) return;

        const cycleWidth = getCycleWidth();
        if (!cycleWidth || cycleWidth <= 0) return;

        if (currentIndex >= 2 * count) {
          // In suffix clones -> teleport back by -cycleWidth
          track.style.scrollBehavior = 'auto';
          track.style.scrollSnapType = 'none';
          track.scrollLeft -= cycleWidth;
          void track.offsetWidth;
          track.style.scrollBehavior = '';
          track.style.scrollSnapType = '';
          currentIndex -= count;
          updateState(false);
        } else if (currentIndex < count) {
          // In prefix clones -> teleport forward by +cycleWidth
          track.style.scrollBehavior = 'auto';
          track.style.scrollSnapType = 'none';
          track.scrollLeft += cycleWidth;
          void track.offsetWidth;
          track.style.scrollBehavior = '';
          track.style.scrollSnapType = '';
          currentIndex += count;
          updateState(false);
        }
      };

      const updateState = (teleportIfNeeded = true) => {
        const trackRect = track.getBoundingClientRect();
        const trackCenter = trackRect.left + trackRect.width / 2;
        let closestIndex = currentIndex;
        let minDiff = Infinity;

        for (let i = 0; i < allSlides.length; i++) {
          const slide = allSlides[i];
          const slideRect = slide.getBoundingClientRect();
          const slideCenter = slideRect.left + slideRect.width / 2;
          const diff = Math.abs(slideCenter - trackCenter);
          if (diff < minDiff) {
            minDiff = diff;
            closestIndex = i;
          }
        }

        currentIndex = closestIndex;
        const normalizedIndex = ((closestIndex % count) + count) % count;

        for (let i = 0; i < allSlides.length; i++) {
          allSlides[i].classList.toggle('is-active', i === closestIndex);
        }

        if (counterCurrent) {
          counterCurrent.textContent = String(normalizedIndex + 1).padStart(2, '0');
        }

        if (progressFill) {
          const pct = ((normalizedIndex + 1) / count) * 100;
          progressFill.style.width = `${pct}%`;
        }

        // In infinite mode, buttons are always enabled
        if (prevBtn) prevBtn.disabled = false;
        if (nextBtn) nextBtn.disabled = false;

        if (teleportIfNeeded && !isDragging && !isProgrammatic) {
          checkBoundaries();
        }
      };

      const navigateTo = (direction) => {
        isProgrammatic = true;
        const targetIndex = currentIndex + direction;
        const targetSlide = allSlides[targetIndex];
        if (!targetSlide) {
          isProgrammatic = false;
          return;
        }

        const targetLeft = getSlideCenterScroll(targetSlide);
        track.scrollTo({ left: targetLeft, behavior: this.reducedMotion.matches ? 'auto' : 'smooth' });

        if (scrollTimer) clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
          isProgrammatic = false;
          checkBoundaries();
        }, 420);
      };

      if (prevBtn) {
        prevBtn.addEventListener(
          'click',
          () => {
            navigateTo(-1);
          },
          { signal }
        );
      }

      if (nextBtn) {
        nextBtn.addEventListener(
          'click',
          () => {
            navigateTo(1);
          },
          { signal }
        );
      }

      track.addEventListener(
        'scroll',
        () => {
          if (!isDragging) {
            requestAnimationFrame(() => updateState(false));
          }
          if (scrollTimer) clearTimeout(scrollTimer);
          scrollTimer = setTimeout(() => {
            isProgrammatic = false;
            checkBoundaries();
          }, 150);
        },
        { passive: true, signal }
      );

      track.addEventListener(
        'scrollend',
        () => {
          isProgrammatic = false;
          checkBoundaries();
        },
        { passive: true, signal }
      );

      // Click on peeking inactive slide centers it
      allSlides.forEach((slide, idx) => {
        slide.addEventListener(
          'click',
          (e) => {
            if (dragMoved) return;
            if (idx === currentIndex) return;
            e.preventDefault();
            isProgrammatic = true;
            track.scrollTo({ left: getSlideCenterScroll(slide), behavior: this.reducedMotion.matches ? 'auto' : 'smooth' });
            if (scrollTimer) clearTimeout(scrollTimer);
            scrollTimer = setTimeout(() => {
              isProgrammatic = false;
              checkBoundaries();
            }, 420);
          },
          { signal }
        );
      });

      // Desktop Drag Interaction
      if (this.finePointer.matches) {
        track.addEventListener(
          'pointerdown',
          (e) => {
            if (e.button !== 0) return;
            isDragging = true;
            dragMoved = false;
            startX = e.clientX;
            scrollStartX = track.scrollLeft;
            track.classList.add('is-dragging');
            try {
              track.setPointerCapture(e.pointerId);
            } catch (_) {}
          },
          { signal }
        );

        track.addEventListener(
          'pointermove',
          (e) => {
            if (!isDragging) return;
            const diff = e.clientX - startX;
            if (Math.abs(diff) > 5) dragMoved = true;
            track.scrollLeft = scrollStartX - diff;
            requestAnimationFrame(() => updateState(false));

            // Seamless infinite teleport during prolonged drag
            const cycleWidth = getCycleWidth();
            if (cycleWidth > 0) {
              if (track.scrollLeft < cycleWidth * 0.4) {
                track.scrollLeft += cycleWidth;
                scrollStartX += cycleWidth;
              } else if (track.scrollLeft > cycleWidth * 2.4) {
                track.scrollLeft -= cycleWidth;
                scrollStartX -= cycleWidth;
              }
            }
          },
          { signal, passive: true }
        );

        const stopDrag = (e) => {
          if (!isDragging) return;
          isDragging = false;
          track.classList.remove('is-dragging');
          try {
            track.releasePointerCapture(e.pointerId);
          } catch (_) {}

          requestAnimationFrame(() => {
            const closestSlide = allSlides[currentIndex];
            if (closestSlide) {
              track.scrollTo({ left: getSlideCenterScroll(closestSlide), behavior: this.reducedMotion.matches ? 'auto' : 'smooth' });
            }
            setTimeout(checkBoundaries, 350);
          });
        };

        track.addEventListener('pointerup', stopDrag, { signal });
        track.addEventListener('pointercancel', stopDrag, { signal });

        track.addEventListener(
          'click',
          (e) => {
            if (dragMoved) {
              e.preventDefault();
              e.stopPropagation();
              dragMoved = false;
            }
          },
          { signal, capture: true }
        );
      }

      // Keyboard arrow control
      track.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            navigateTo(-1);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            navigateTo(1);
          }
        },
        { signal }
      );

      // Centered state at start: Center original slide 0 on load
      const centerInitial = () => {
        const initialSlide = allSlides[count];
        if (!initialSlide) return;
        track.style.scrollBehavior = 'auto';
        track.style.scrollSnapType = 'none';
        track.scrollLeft = getSlideCenterScroll(initialSlide);
        void track.offsetWidth;
        track.style.scrollBehavior = '';
        track.style.scrollSnapType = '';
        updateState(false);
      };

      centerInitial();
      requestAnimationFrame(centerInitial);
      window.addEventListener('load', centerInitial, { once: true, signal });

      // ResizeObserver to preserve centering on window resize
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => {
          if (isDragging || isProgrammatic) return;
          const currentSlide = allSlides[currentIndex];
          if (currentSlide) {
            track.style.scrollBehavior = 'auto';
            track.scrollLeft = getSlideCenterScroll(currentSlide);
            track.style.scrollBehavior = '';
          }
        });
        ro.observe(track);
        signal.addEventListener('abort', () => ro.disconnect());
      }
    }

    disconnectedCallback() {
      if (this.events) {
        this.events.abort();
        this.events = null;
      }
      this.initialized = false;
    }
  }

  customElements.define('featured-blog', FeaturedBlog);
}
