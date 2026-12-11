if (!customElements.get('product-set-builder')) {
  customElements.define('product-set-builder', class extends HTMLElement {
    connectedCallback() {
      this.busy = false;
      this.button = this.querySelector('[data-submit]');
      this.error = this.querySelector('[data-error-message]');
      this.dialog = this.querySelector('[data-options-dialog]');
      this.modalSelect = this.querySelector('[data-modal-variant]');
      this.splitLayout = this.classList.contains('psb--split');
      this.stepLayout = this.classList.contains('psb--steps');
      if (this.splitLayout) {
        this.querySelector('[data-body]').prepend(this.querySelector('[data-summary]'));
      }
      if (this.stepLayout) this.querySelector('[data-step-progress]').hidden = false;
      this.dialog.addEventListener('close', this.onDialogClose = () => {
        document.documentElement.classList.remove('psb-modal-open');
        const field = this.modalCard?.querySelector('select[data-variant]');
        if (field) this.updateVariant(field);
        if (this.modalCard) delete this.modalCard.dataset.previewVariant;
        if (this.modalTrigger?.isConnected) this.modalTrigger.focus();
        this.modalTrigger = null;
        this.modalCard = null;
      });
      this.setupTabs();
      this.addEventListener('click', this.onClick = (event) => {
        const tab = event.target.closest('[data-tab]');
        if (tab && this.contains(tab)) this.activateTab(Number(tab.dataset.tab));
        if (event.target.closest('[data-next-step-button]') && this.stepLayout) {
          this.activateTab(this.stepIndex + 1);
          this.querySelector(`[data-tab="${this.stepIndex}"]`)?.focus();
        }
        const remove = event.target.closest('[data-queue-remove]');
        if (remove && this.contains(remove)) {
          if (this.busy) return;
          const slotIndex = Number(remove.dataset.slotIndex);
          const position = Number(remove.dataset.position);
          const card = this.selected(this.slots()[slotIndex])[position];
          if (!card) return;
          this.toggle(card.querySelector('[data-choose], [data-open-options]'));
          this.querySelectorAll('.psb__queue-group')[slotIndex]
            ?.querySelectorAll('[data-queue-target]')[position]?.focus();
          return;
        }
        const queueItem = event.target.closest('[data-queue-target]');
        if (queueItem && this.contains(queueItem)) {
          const index = Number(queueItem.dataset.queueTarget);
          this.activateTab(index);
          this.slots()[index]?.querySelector('[data-track]')?.focus();
        }
        const choose = event.target.closest('[data-choose]');
        const openOptions = event.target.closest('[data-open-options]');
        if (openOptions && this.contains(openOptions)) this.openOptions(openOptions);
        const swatch = event.target.closest('.product-carousel-card__swatch-link[data-variant-id]');
        if (swatch && this.contains(swatch)) swatch.closest('[data-card]').dataset.previewVariant = swatch.dataset.variantId;
        if (event.target.closest('[data-modal-close]') || event.target === this.dialog) this.dialog.close();
        const thumb = event.target.closest('[data-modal-thumb]');
        if (thumb) this.setModalImage(Number(thumb.dataset.modalThumb));
        if (event.target.closest('[data-modal-prev]')) this.setModalImage(this.modalImageIndex - 1);
        if (event.target.closest('[data-modal-next]')) this.setModalImage(this.modalImageIndex + 1);
        if (event.target.closest('[data-modal-add]')) this.addModalChoice();
        if (event.target.closest('[data-modal-remove]')) this.removeModalChoice();
        if (choose && this.contains(choose)) this.toggle(choose);
        if (event.target.closest('[data-submit]') === this.button) this.addToCart();
      });
      this.addEventListener('change', this.onChange = (event) => {
        if (event.target.matches('[data-modal-option]')) this.selectModalOption(event.target);
        if (event.target.matches('[data-variant]')) this.updateVariant(event.target);
      });
      this.addEventListener('shopify:block:select', this.onBlockSelect = (event) => {
        const slot = event.target.closest('[data-slot]');
        const index = this.slots().indexOf(slot);
        if (index >= 0) this.activateTab(index, true, true);
      });
      this.addEventListener('keydown', this.onKeydown = (event) => {
        if (!event.target.matches('[data-tab]')) return;
        const tabs = [...this.querySelectorAll('[data-tab]')];
        const current = tabs.indexOf(event.target);
        let next = current;
        if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        if (this.stepLayout && !this.canEnterStep(next)) next = current;
        this.activateTab(next);
        tabs[next].focus();
      });
      this.querySelectorAll('select[data-variant]').forEach((field) => this.updateVariant(field));
      this.render();
      this.dataset.initialized = 'true';
    }

    disconnectedCallback() {
      if (this.dialog?.open) this.dialog.close();
      document.documentElement.classList.remove('psb-modal-open');
      this.dialog?.removeEventListener('close', this.onDialogClose);
      this.removeEventListener('click', this.onClick);
      this.removeEventListener('change', this.onChange);
      this.removeEventListener('shopify:block:select', this.onBlockSelect);
      this.removeEventListener('keydown', this.onKeydown);
    }

    slots() { return [...this.querySelectorAll('[data-slot]')]; }

    setupTabs() {
      const tabs = this.querySelector('[data-tabs]');
      const slots = this.slots();
      tabs.replaceChildren();
      slots.forEach((slot, index) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'psb__tab';
        tab.dataset.tab = String(index);
        tab.id = `psb-tab-${this.dataset.sectionId}-${index}`;
        slot.id = `psb-panel-${this.dataset.sectionId}-${index}`;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', slot.id);
        const count = slot.querySelectorAll('[data-carousel-item]').length;
        if (this.stepLayout) {
          const number = document.createElement('span');
          number.className = 'psb__step-number';
          number.textContent = String(index + 1).padStart(2, '0');
          const name = document.createElement('span');
          name.className = 'psb__step-name';
          name.textContent = slot.dataset.title;
          tab.append(number, name);
        } else {
          tab.textContent = this.splitLayout ? `${slot.dataset.title} (${count})` : slot.dataset.title;
        }
        slot.setAttribute('role', 'tabpanel');
        slot.setAttribute('aria-labelledby', tab.id);
        tabs.append(tab);
      });
      tabs.hidden = !slots.length;
      this.activateTab(0, false);
      this.querySelector('[data-queue]').hidden = !slots.length;
    }

    canEnterStep(index) {
      return this.slots().slice(0, index).every((slot) => this.selected(slot).length >= Number(slot.dataset.min));
    }

    activateTab(index, scrollTab = true, force = false) {
      if (this.stepLayout && !force && !this.canEnterStep(index)) return;
      if (!this.slots()[index]) return;
      if (this.stepLayout) this.stepIndex = index;
      this.slots().forEach((slot, slotIndex) => {
        const active = slotIndex === index;
        slot.hidden = !active;
        const tab = this.querySelector(`[data-tab="${slotIndex}"]`);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
      });
      if (scrollTab) {
        this.querySelector(`[data-tab="${index}"]`)?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          block: 'nearest',
          inline: 'nearest'
        });
      }
      if (this.stepLayout) this.updateSteps();
    }

    updateSteps() {
      const slots = this.slots();
      if (!slots.length) {
        this.querySelector('[data-step-progress]').hidden = true;
        this.querySelector('[data-step-selection]').hidden = true;
        this.querySelector('[data-next-step-button]').hidden = true;
        this.button.hidden = false;
        return;
      }
      const index = this.stepIndex || 0;
      const percent = Math.round((index + 1) / slots.length * 100);
      this.querySelector('[data-step-label]').textContent = this.dataset.stepOf
        .replace('__STEP__', String(index + 1)).replace('__TOTAL__', String(slots.length));
      this.querySelector('[data-step-meter]').setAttribute('aria-valuenow', String(percent));
      this.querySelector('[data-step-meter-fill]').style.width = `${percent}%`;
      this.querySelectorAll('[data-tab]').forEach((tab, tabIndex) => {
        const complete = this.selected(slots[tabIndex]).length >= Number(slots[tabIndex].dataset.min);
        tab.classList.toggle('is-complete', complete);
        tab.setAttribute('aria-disabled', String(tabIndex !== index && !this.canEnterStep(tabIndex)));
      });
      const selection = this.querySelector('[data-step-selection]');
      selection.hidden = false;
      selection.replaceChildren();
      const card = this.selected(slots[index])[0];
      if (card) {
        const image = card.querySelector('.product-carousel-card__gallery-slide.is-active img, .product-carousel-card__media-link img');
        if (image) {
          const thumbnail = document.createElement('img');
          thumbnail.src = image.currentSrc || image.src;
          thumbnail.alt = '';
          thumbnail.loading = 'lazy';
          selection.append(thumbnail);
        }
      }
      const copy = document.createElement('span');
      copy.textContent = card
        ? `${this.dataset.selected}: ${card.dataset.title} (${this.money(this.variant(card)?.price || 0)})`
        : this.dataset.addSlot.replace('__SLOT__', slots[index].dataset.title);
      selection.append(copy);
      const next = this.querySelector('[data-next-step-button]');
      const last = index === slots.length - 1;
      next.hidden = last;
      this.button.hidden = !last;
      if (!last) {
        next.disabled = this.busy || !this.canEnterStep(index + 1);
        this.querySelector('[data-next-step-label]').textContent = this.dataset.nextStep.replace('__SLOT__', slots[index + 1].dataset.title);
      }
    }

    renderQueue(slots) {
      const queue = this.querySelector('[data-queue]');
      queue.replaceChildren();
      slots.forEach((slot, slotIndex) => {
        if (slotIndex) {
          const plus = document.createElement('span');
          plus.className = 'psb__queue-plus';
          plus.setAttribute('aria-hidden', 'true');
          plus.textContent = '+';
          queue.append(plus);
        }
        const group = document.createElement('div');
        group.className = 'psb__queue-group';
        const label = document.createElement('span');
        label.className = 'psb__queue-label';
        label.textContent = slot.dataset.title;
        group.append(label);
        const items = document.createElement('div');
        items.className = 'psb__queue-items';
        const selected = this.selected(slot);
        for (let position = 0; position < Number(slot.dataset.max); position += 1) {
          const card = selected[position];
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'psb__queue-item';
          button.dataset.queueTarget = String(slotIndex);
          button.setAttribute('aria-label', this.dataset.queueItem
            .replace('__SLOT__', slot.dataset.title)
            .replace('__POSITION__', String(position + 1))
            .replace('__PRODUCT__', card?.dataset.title || this.dataset.queueEmpty));
          if (card) {
            button.classList.add('is-filled');
            const image = card.querySelector('.product-carousel-card__gallery-slide.is-active img, .product-carousel-card__media-link img');
            if (image) {
              const thumbnail = document.createElement('img');
              thumbnail.src = image.currentSrc || image.src;
              thumbnail.alt = '';
              thumbnail.loading = 'lazy';
              button.append(thumbnail);
            }
            const name = document.createElement('span');
            const price = this.variant(card)?.price;
            name.textContent = this.splitLayout && price !== undefined
              ? `${slot.dataset.title}: ${card.dataset.title} (${this.money(price)})`
              : this.stepLayout ? `${String(slotIndex + 1).padStart(2, '0')} ${slot.dataset.title}: ${card.dataset.title}`
              : card.dataset.title;
            button.append(name);
          } else {
            button.textContent = this.splitLayout
              ? `+ ${this.dataset.addSlot.replace('__SLOT__', slot.dataset.title)}`
              : this.stepLayout ? `+ ${String(slotIndex + 1).padStart(2, '0')} ${slot.dataset.title}` : '−−';
          }
          if (card) {
            const wrapper = document.createElement('div');
            wrapper.className = 'psb__queue-filled';
            wrapper.append(button);
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'psb__queue-remove';
            remove.dataset.queueRemove = '';
            remove.dataset.slotIndex = String(slotIndex);
            remove.dataset.position = String(position);
            remove.setAttribute('aria-label', `${this.dataset.removeFromSet}: ${card.dataset.title}`);
            remove.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>';
            wrapper.append(remove);
            items.append(wrapper);
          } else {
            items.append(button);
          }
        }
        group.append(items);
        queue.append(group);
      });
    }

    selected(slot) { return [...slot.querySelectorAll('[data-card].is-selected')]; }

    optionValue(option, position) { return option?.getAttribute(`data-option-${position}`) || ''; }

    openOptions(button) {
      if (this.busy || button.disabled || this.dialog.open) return;
      const card = button.closest('[data-card]');
      const field = card.querySelector('select[data-variant]');
      this.modalCard = card;
      this.modalTrigger = button;
      this.modalSelect.replaceChildren(...[...field.options].map((option) => option.cloneNode(true)));
      const previewOption = [...field.options].find((option) => option.value === card.dataset.previewVariant && !option.disabled);
      this.modalSelect.value = previewOption?.value || field.value;
      this.querySelector('[data-modal-title]').textContent = card.dataset.title;
      this.querySelector('[data-modal-details]').href = card.dataset.productUrl;
      const description = this.querySelector('[data-modal-description]');
      description.textContent = card.dataset.description || '';
      description.hidden = !description.textContent;
      this.querySelector('[data-modal-remove]').hidden = !card.classList.contains('is-selected');
      this.querySelector('[data-modal-error]').hidden = true;
      this.buildModalOptions();
      this.buildModalGallery();
      this.updateModal();
      document.documentElement.classList.add('psb-modal-open');
      this.dialog.showModal();
      (this.dialog.querySelector('[data-modal-option]:checked') || this.querySelector('[data-modal-add]')).focus();
    }

    buildModalOptions() {
      const container = this.querySelector('[data-modal-options]');
      container.replaceChildren();
      const current = this.modalSelect.selectedOptions[0];
      for (let position = 1; position <= 3; position += 1) {
        const name = this.modalCard.getAttribute(`data-option-name-${position}`);
        if (!name) continue;
        const values = [...new Set([...this.modalSelect.options].map((option) => this.optionValue(option, position)).filter(Boolean))];
        const color = /color|colour|màu|couleur|farbe|colore|色/i.test(name);
        const group = document.createElement('div');
        group.className = `quick-view__option quick-view__option--${color ? 'color' : 'standard'}`;
        group.dataset.modalOptionGroup = String(position);
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', name);
        const heading = document.createElement('div');
        heading.className = 'quick-view__option-heading';
        const legend = document.createElement('div');
        legend.className = 'quick-view__option-legend';
        legend.textContent = `${name}: `;
        const selected = document.createElement('span');
        selected.className = 'quick-view__option-selected';
        selected.dataset.modalSelected = '';
        selected.textContent = this.optionValue(current, position);
        legend.append(selected);
        heading.append(legend);
        group.append(heading);
        const choices = document.createElement('div');
        choices.className = 'quick-view__option-values';
        values.forEach((value, index) => {
          const id = `PsbOption-${this.dataset.sectionId}-${position}-${index}`;
          const input = document.createElement('input');
          input.type = 'radio';
          input.className = 'quick-view__option-input';
          input.id = id;
          input.name = `psb-option-${this.dataset.sectionId}-${position}`;
          input.value = value;
          input.dataset.modalOption = String(position);
          input.checked = value === this.optionValue(current, position);
          const available = [...this.modalSelect.options].some((option) => !option.disabled && this.optionValue(option, position) === value);
          input.disabled = !available;
          const label = document.createElement('label');
          label.htmlFor = id;
          label.className = `quick-view__option-label quick-view__option-label--${color ? 'color' : 'chip'}`;
          if (color) {
            label.title = value;
            const swatch = document.createElement('span');
            swatch.className = 'quick-view__swatch';
            const source = [...this.modalCard.querySelectorAll('.product-carousel-card__swatch-link')]
              .find((item) => item.dataset.colorName?.toLowerCase() === value.toLowerCase())?.querySelector('.product-carousel-card__swatch');
            if (source) {
              swatch.style.backgroundColor = getComputedStyle(source).backgroundColor;
              swatch.style.backgroundImage = getComputedStyle(source).backgroundImage;
            }
            label.append(swatch);
            input.setAttribute('aria-label', value);
          } else {
            label.textContent = value;
          }
          choices.append(input, label);
        });
        group.append(choices);
        container.append(group);
      }
    }

    selectModalOption(changed) {
      const groups = [...this.dialog.querySelectorAll('[data-modal-option-group]')];
      const values = new Map(groups.map((group) => [group.dataset.modalOptionGroup, group.querySelector('[data-modal-option]:checked')?.value]));
      const options = [...this.modalSelect.options].filter((option) => !option.disabled);
      const exact = options.find((option) => [...values].every(([position, value]) => this.optionValue(option, position) === value));
      const match = exact || options.find((option) => this.optionValue(option, changed.dataset.modalOption) === changed.value);
      if (match) {
        this.modalSelect.value = match.value;
        groups.forEach((group) => {
          const value = this.optionValue(match, group.dataset.modalOptionGroup);
          const input = [...group.querySelectorAll('[data-modal-option]')].find((item) => item.value === value);
          if (input) input.checked = true;
          group.querySelector('[data-modal-selected]').textContent = value || '';
        });
      } else {
        this.modalSelect.selectedIndex = -1;
      }
      this.updateModal();
    }

    buildModalGallery() {
      const sourceImages = [...this.modalCard.querySelectorAll('.product-carousel-card__gallery-slide img, .product-carousel-card__media-link img')];
      this.modalImages = sourceImages.map((image) => ({ src: image.src, alt: image.alt }));
      const thumbs = this.querySelector('[data-modal-thumbs]');
      thumbs.replaceChildren();
      this.modalImages.forEach((image, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'quick-view__thumb';
        button.dataset.modalThumb = String(index);
        button.setAttribute('aria-label', `${index + 1} / ${this.modalImages.length}`);
        const thumbnail = document.createElement('img');
        thumbnail.className = 'quick-view__thumb-image';
        thumbnail.src = image.src;
        thumbnail.alt = '';
        thumbnail.width = 68;
        thumbnail.height = 84;
        thumbnail.loading = 'lazy';
        button.append(thumbnail);
        thumbs.append(button);
      });
      thumbs.hidden = this.modalImages.length < 2;
      this.querySelector('[data-modal-gallery-controls]').hidden = this.modalImages.length < 2;
      this.setModalImage(0);
    }

    setModalImage(index) {
      if (!this.modalImages?.length) return;
      this.modalImageIndex = Math.max(0, Math.min(this.modalImages.length - 1, index));
      const image = this.modalImages[this.modalImageIndex];
      const stage = this.querySelector('[data-modal-image]');
      stage.src = image.src;
      stage.alt = image.alt || this.modalCard?.dataset.title || '';
      stage.hidden = false;
      this.querySelectorAll('[data-modal-thumb]').forEach((thumb) => {
        const active = Number(thumb.dataset.modalThumb) === this.modalImageIndex;
        thumb.classList.toggle('is-active', active);
        thumb.setAttribute('aria-pressed', String(active));
      });
      this.querySelector('[data-modal-prev]').disabled = this.modalImageIndex === 0;
      this.querySelector('[data-modal-next]').disabled = this.modalImageIndex === this.modalImages.length - 1;
    }

    updateModal() {
      const option = this.modalSelect.selectedOptions[0];
      const valid = Boolean(option && !option.disabled && option.value);
      this.querySelector('[data-modal-add]').disabled = !valid;
      const price = valid ? Number(option.dataset.price || 0) : 0;
      this.querySelector('[data-modal-price]').textContent = valid ? this.money(price) : '';
      this.querySelector('[data-modal-button-price]').textContent = valid ? ` — ${this.money(price)}` : '';
      const compare = this.querySelector('[data-modal-compare]');
      compare.hidden = !valid || Number(option.dataset.compare || 0) <= price;
      compare.textContent = compare.hidden ? '' : this.money(Number(option.dataset.compare));
      const status = this.querySelector('[data-modal-status]');
      status.querySelector('[data-modal-status-text]').textContent = valid ? this.dataset.inStock : this.dataset.unavailable;
      status.classList.toggle('quick-view__inventory-status--in-stock', valid);
      status.classList.toggle('quick-view__inventory-status--unavailable', !valid);
      const image = this.querySelector('[data-modal-image]');
      const source = option?.dataset.image || this.modalImages?.[this.modalImageIndex]?.src;
      image.hidden = !source;
      if (source) {
        const matchingIndex = this.modalImages.findIndex((item) => {
          try { return new URL(item.src).pathname === new URL(source).pathname; } catch (_) { return item.src === source; }
        });
        if (matchingIndex >= 0) this.setModalImage(matchingIndex);
        else image.src = source;
      }
      image.alt = option?.dataset.imageAlt || this.modalCard?.dataset.title || '';
    }

    addModalChoice() {
      if (!this.modalCard || this.querySelector('[data-modal-add]').disabled) return;
      const field = this.modalCard.querySelector('select[data-variant]');
      field.value = this.modalSelect.value;
      this.updateVariant(field);
      if (!this.modalCard.classList.contains('is-selected')) {
        this.toggle(this.modalCard.querySelector('[data-open-options]'));
      }
      if (this.modalCard.classList.contains('is-selected')) {
        this.dialog.close();
      } else {
        const error = this.querySelector('[data-modal-error]');
        error.textContent = this.error.textContent;
        error.hidden = !error.textContent;
      }
    }

    removeModalChoice() {
      if (!this.modalCard?.classList.contains('is-selected')) return;
      this.toggle(this.modalCard.querySelector('[data-open-options]'));
      this.dialog.close();
    }

    variant(card) {
      const field = card.querySelector('[data-variant]');
      if (!field || field.disabled) return null;
      const option = field.tagName === 'SELECT' ? field.selectedOptions[0] : field;
      if (!option || option.disabled || !option.value) return null;
      return { id: Number(option.value), price: Number(option.dataset.price || 0), compare: Number(option.dataset.compare || 0), unitPrice: option.dataset.unitPrice || '' };
    }

    money(cents) {
      try {
        return new Intl.NumberFormat(document.documentElement.lang || 'en', {
          style: 'currency', currency: this.dataset.currency,
        }).format(cents / 100);
      } catch (_) {
        return `${(cents / 100).toFixed(2)} ${this.dataset.currency}`;
      }
    }

    message(value) {
      this.error.textContent = value;
      this.error.hidden = !value;
    }

    updateVariant(field) {
      const card = field.closest('[data-card]');
      const choice = this.variant(card);
      const button = card.querySelector('[data-choose], [data-open-options]');
      button.disabled = !choice;
      if (!choice) {
        card.classList.remove('is-selected');
        button.setAttribute('aria-pressed', 'false');
      } else {
        const option = field.tagName === 'SELECT' ? field.selectedOptions[0] : field;
        const color = option.dataset.color;
        const productCard = card.querySelector('product-carousel-card');
        const swatch = color && [...card.querySelectorAll('.product-carousel-card__swatch-link')]
          .find((item) => item.dataset.colorName?.toLowerCase() === color.toLowerCase() && !item.disabled);
        if (swatch && !swatch.classList.contains('is-selected')) {
          const gallery = productCard.querySelector('card-media-carousel');
          if (gallery && swatch.dataset.targetIndex !== undefined) gallery.goTo(Number(swatch.dataset.targetIndex));
          productCard.selectSwatch(swatch);
        }
        const variantUrl = new URL(card.dataset.productUrl, window.location.origin);
        variantUrl.searchParams.set('variant', String(choice.id));
        card.querySelectorAll('.product-carousel-card__title-link, .product-carousel-card__media-link, .product-carousel-card__gallery-slide').forEach((link) => {
          link.href = variantUrl.href;
        });
        card.querySelector('[data-price]').textContent = this.money(choice.price);
        const compare = card.querySelector('[data-compare-price]');
        if (compare) {
          compare.hidden = choice.compare <= choice.price;
          compare.textContent = compare.hidden ? '' : this.money(choice.compare);
        }
        const sale = card.querySelector('[data-set-sale]');
        if (sale) {
          sale.hidden = choice.compare <= choice.price;
          const percent = sale.querySelector('[data-set-sale-percent]');
          percent.textContent = sale.hidden ? '' : `-${Math.round((choice.compare - choice.price) * 100 / choice.compare)}%`;
        }
        card.querySelector('.product-carousel-card__price')?.classList.toggle(
          'product-carousel-card__price--offer',
          choice.compare > choice.price || Boolean(card.querySelector('.product-carousel-card__offer')),
        );
        const unit = card.querySelector('[data-unit-price]');
        if (unit) {
          unit.hidden = !choice.unitPrice;
          unit.textContent = choice.unitPrice;
        }
      }
      this.message('');
      this.render();
    }

    toggle(button) {
      if (this.busy || button.disabled) return;
      const card = button.closest('[data-card]');
      const slot = card.closest('[data-slot]');
      const wasSelected = card.classList.contains('is-selected');
      const selected = this.selected(slot);
      if (!wasSelected && Number(slot.dataset.max) === 1) {
        selected.forEach((item) => {
          item.classList.remove('is-selected');
          item.querySelector('[data-choose], [data-open-options]').setAttribute('aria-pressed', 'false');
        });
      } else if (!wasSelected && selected.length >= Number(slot.dataset.max)) {
        this.message(this.dataset.limit.replace('__COUNT__', slot.dataset.max));
        return;
      }
      card.classList.toggle('is-selected', !wasSelected);
      button.setAttribute('aria-pressed', String(!wasSelected));
      this.message('');
      this.render();
    }

    picks() {
      return this.slots().flatMap((slot) => this.selected(slot).map((card) => ({
        slot: slot.dataset.title,
        slotId: slot.dataset.slotId,
        title: card.dataset.title,
        variant: this.variant(card),
      })));
    }

    render() {
      const slots = this.slots();
      const noSlots = this.querySelector('[data-no-slots]');
      noSlots.hidden = slots.length > 0;
      let missing = 0;
      slots.forEach((slot) => {
        const count = this.selected(slot).length;
        missing += Math.max(0, Number(slot.dataset.min) - count);
        slot.querySelectorAll('[data-card]').forEach((card) => {
          const direct = card.querySelector('[data-choose]');
          const options = card.querySelector('[data-open-options]');
          const control = direct || options;
          if (!control || control.disabled) return;
          const selected = card.classList.contains('is-selected');
          const label = selected ? this.dataset.selected : direct ? this.dataset.addToSet : this.dataset.chooseOptions;
          (control.querySelector('[data-button-label]') || control).textContent = label;
          control.setAttribute('aria-label', `${label}: ${card.dataset.title}`);
        });
      });
      this.renderQueue(slots);
      const picks = this.picks();
      this.querySelector('[data-total]').textContent = this.money(picks.reduce((sum, pick) => sum + (pick.variant?.price || 0), 0));
      this.querySelector('[data-progress]').textContent = this.splitLayout
        ? this.dataset.selectedCount.replace('__COUNT__', String(picks.length)).replace('__MAX__', String(slots.reduce((sum, slot) => sum + Number(slot.dataset.max), 0)))
        : missing ? this.dataset.missing.replace('__COUNT__', String(missing))
          : slots.length && picks.length ? this.dataset.ready : '';
      this.button.disabled = this.busy || !slots.length || !picks.length || missing > 0 || picks.some((pick) => !pick.variant);
      if (this.stepLayout) this.updateSteps();
    }

    setSubmitLabel(value) {
      (this.button.querySelector('[data-button-label]') || this.button).textContent = value;
    }

    async addToCart() {
      if (this.busy) return;
      this.render();
      if (this.button.disabled) return;
      this.busy = true;
      this.setSubmitLabel(this.dataset.adding);
      this.message('');
      this.render();
      const setId = `set-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
      const items = this.picks().map((pick) => ({
        id: pick.variant.id, quantity: 1,
        properties: { _set_id: setId, _set_name: this.dataset.setName, _set_slot: pick.slot, _set_slot_id: pick.slotId },
      }));
      try {
        const response = await fetch(this.dataset.addUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ items }),
        });
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          throw new Error(typeof result.description === 'string' ? result.description : this.dataset.error);
        }
        if (this.dataset.cartAction === 'drawer' && document.getElementById('cartDrawerShell')) {
          document.dispatchEvent(new CustomEvent('cart:refresh', { detail: { skipDrawer: true } }));
          document.dispatchEvent(new CustomEvent('cart:open', { detail: { trigger: this.button } }));
        } else {
          window.location.assign(this.dataset.cartUrl);
        }
      } catch (error) {
        this.message(error.message || this.dataset.error);
      } finally {
        this.busy = false;
        this.setSubmitLabel(this.dataset.add);
        this.render();
      }
    }
  });
}
