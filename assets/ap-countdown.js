(() => {
  if (customElements.get('ap-countdown')) return;

  class APCountdown extends HTMLElement {
    connectedCallback() {
      if (this._initialized) return;
      this._initialized = true;

      this.timerEls = {
        days: this.querySelector('[data-countdown-value="days"]'),
        hours: this.querySelector('[data-countdown-value="hours"]'),
        minutes: this.querySelector('[data-countdown-value="minutes"]'),
        seconds: this.querySelector('[data-countdown-value="seconds"]'),
      };
      this.messageEl = this.querySelector('[data-countdown-message]');

      this.dueDate = this.parseDueDate(this.dataset.dueDate);
      this.expireAction = this.dataset.expireAction || 'hide';
      this.expireMessage = this.dataset.expireMessage || '';
      this.hideOnExpire = this.dataset.hideOnExpire === 'true';

      if (!this.dueDate) {
        this.handleExpired(true);
        return;
      }

      this.update();
      this.interval = window.setInterval(() => this.update(), 1000);
    }

    disconnectedCallback() {
      if (this.interval) {
        window.clearInterval(this.interval);
      }
    }

    parseDueDate(value) {
      if (!value) return null;
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    update() {
      const now = Date.now();
      const diff = this.dueDate.getTime() - now;

      if (diff <= 0) {
        this.handleExpired(false);
        return;
      }

      const totalSeconds = Math.floor(diff / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;

      this.setValue('days', days);
      this.setValue('hours', hours);
      this.setValue('minutes', minutes);
      this.setValue('seconds', seconds);
    }

    setValue(unit, value) {
      const el = this.timerEls[unit];
      if (!el) return;
      el.textContent = String(value).padStart(2, '0');
    }

    handleExpired(immediate = false) {
      if (this.interval) {
        window.clearInterval(this.interval);
        this.interval = null;
      }

      if (this.expireAction === 'message') {
        if (this.messageEl) {
          this.messageEl.hidden = false;
          this.messageEl.textContent = this.expireMessage;
        }
        if (this.hideOnExpire) {
          this.classList.add('is-hidden');
        }
        return;
      }

      this.classList.add('is-hidden');
      if (immediate && this.messageEl) {
        this.messageEl.hidden = true;
      }
    }
  }

  customElements.define('ap-countdown', APCountdown);
})();