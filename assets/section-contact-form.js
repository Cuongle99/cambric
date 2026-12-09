/**
 * Contact Form Section Controller
 * Progressive-enhancement validation, accessible error/status focus management,
 * and preservation of custom contact fields if Shopify returns server-side form errors.
 */
if (!customElements.get('contact-form-section')) {
  class ContactFormSection extends HTMLElement {
    connectedCallback() {
      if (this.initialized) return;
      this.initialized = true;

      this.events = new AbortController();
      const { signal } = this.events;

      this.form = this.querySelector('form');
      this.errorSummary = this.querySelector('[data-contact-errors]');
      this.errorList = this.querySelector('[data-contact-error-list]');
      this.statusBanner = this.querySelector('[data-contact-status]');
      this.storageKey = `nexora_contact_draft_${this.dataset.sectionId || 'default'}`;

      if (this.form) {
        this.form.setAttribute('novalidate', 'novalidate');
        this.handleServerFeedbackState();
        this.bindValidation(signal);
        this.initMessageCounter(signal);
      }

      this.initFaqJump(signal);
      this.bindEditorLifecycle(signal);
    }

    disconnectedCallback() {
      this.events?.abort();
      this.initialized = false;
    }

    handleServerFeedbackState() {
      if (this.statusBanner) {
        this.clearDraft();
        this.statusBanner.focus({ preventScroll: false });
        return;
      }

      if (this.errorSummary && !this.errorSummary.hidden) {
        this.restoreDraft();
        this.errorSummary.focus({ preventScroll: false });
      }
    }

    bindValidation(signal) {
      this.form.addEventListener(
        'submit',
        (event) => {
          const errors = this.validateAll();
          if (errors.length > 0) {
            event.preventDefault();
            this.renderClientErrors(errors);
            return;
          }

          this.saveDraft();
        },
        { signal }
      );

      this.form.querySelectorAll('[data-validate-field]').forEach((field) => {
        const eventName = field.tagName === 'SELECT' ? 'change' : 'input';
        field.addEventListener(
          eventName,
          () => {
            if (!field.classList.contains('is-invalid')) return;
            const message = this.getFieldError(field);
            if (!message) {
              this.setFieldValid(field);
            } else {
              this.setFieldInvalid(field, message);
            }
          },
          { signal }
        );
      });
    }

    validateAll() {
      const errors = [];
      this.form.querySelectorAll('[data-validate-field]').forEach((field) => {
        const message = this.getFieldError(field);
        if (message) {
          this.setFieldInvalid(field, message);
          errors.push({ id: field.id, message });
        } else {
          this.setFieldValid(field);
        }
      });
      return errors;
    }

    getFieldError(field) {
      const type = field.dataset.validateField;
      const value = field.value.trim();

      if (type === 'email') {
        if (!value) {
          return this.dataset.errorEmailRequired || 'Please enter your email address.';
        }
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
        if (!emailPattern.test(value)) {
          return this.dataset.errorEmailInvalid || 'Please enter a valid email address.';
        }
      }

      if (type === 'topic' && !value) {
        return this.dataset.errorTopicRequired || 'Please select a topic.';
      }

      if (type === 'body' && !value) {
        return this.dataset.errorMessageRequired || 'Please enter a message.';
      }

      return '';
    }

    setFieldInvalid(field, message) {
      const key = field.dataset.validateField;
      const errorEl = this.form.querySelector(`[data-field-error="${key}"]`);
      field.classList.add('is-invalid');
      field.setAttribute('aria-invalid', 'true');
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
        field.setAttribute('aria-describedby', errorEl.id);
      }
    }

    setFieldValid(field) {
      const key = field.dataset.validateField;
      const errorEl = this.form.querySelector(`[data-field-error="${key}"]`);
      field.classList.remove('is-invalid');
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
      if (errorEl) {
        errorEl.textContent = '';
        errorEl.hidden = true;
      }
    }

    renderClientErrors(errors) {
      if (!this.errorSummary || !this.errorList) return;

      this.errorList.innerHTML = '';
      errors.forEach(({ id, message }) => {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = `#${id}`;
        link.textContent = message;
        link.addEventListener('click', (event) => {
          const target = document.getElementById(id);
          if (target) {
            event.preventDefault();
            target.focus();
          }
        });
        li.appendChild(link);
        this.errorList.appendChild(li);
      });

      this.errorSummary.hidden = false;
      this.errorSummary.classList.remove('is-hidden');
      this.errorSummary.focus({ preventScroll: false });
    }

    saveDraft() {
      try {
        const topicEl = this.form.querySelector('[name="contact[topic]"]');
        const orderEl = this.form.querySelector('[name="contact[order_number]"]');
        const payload = {
          topic: topicEl ? topicEl.value : '',
          order_number: orderEl ? orderEl.value : ''
        };
        sessionStorage.setItem(this.storageKey, JSON.stringify(payload));
      } catch (_) {
        // Ignore storage restrictions in private browsing
      }
    }

    restoreDraft() {
      try {
        const raw = sessionStorage.getItem(this.storageKey);
        if (!raw) return;
        const payload = JSON.parse(raw);
        const topicEl = this.form.querySelector('[name="contact[topic]"]');
        const orderEl = this.form.querySelector('[name="contact[order_number]"]');
        if (topicEl && payload.topic) {
          topicEl.value = payload.topic;
        }
        if (orderEl && payload.order_number) {
          orderEl.value = payload.order_number;
        }
      } catch (_) {
        // Ignore storage/parse errors
      }
    }

    clearDraft() {
      try {
        sessionStorage.removeItem(this.storageKey);
      } catch (_) {
        // Ignore storage errors
      }
    }

    initMessageCounter(signal) {
      const textarea = this.form.querySelector('[data-message-input]');
      const counter = this.form.querySelector('[data-char-count]');
      if (!textarea || !counter) return;

      const maxLength = Number.parseInt(textarea.getAttribute('maxlength') || '2000', 10) || 2000;
      const update = () => {
        counter.textContent = `${textarea.value.length} / ${maxLength}`;
      };

      update();
      textarea.addEventListener('input', update, { signal });
    }

    initFaqJump(signal) {
      const jumpLink = this.querySelector('[data-faq-jump]');
      if (!jumpLink) return;

      const findFaqSection = () => document.querySelector('[data-faq-section], .section-faq');
      const isDesignMode = Boolean(window.Shopify && window.Shopify.designMode);

      if (!findFaqSection() && !isDesignMode) {
        jumpLink.hidden = true;
        return;
      }

      jumpLink.addEventListener(
        'click',
        (event) => {
          const target = findFaqSection();
          if (!target) return;
          event.preventDefault();
          const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        },
        { signal }
      );
    }

    bindEditorLifecycle(signal) {
      document.addEventListener(
        'shopify:section:select',
        (event) => {
          if (event.target && event.target.contains(this)) {
            this.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
          }
        },
        { signal }
      );
    }
  }

  customElements.define('contact-form-section', ContactFormSection);
}
