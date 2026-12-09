/**
 * Editorial Media Showcase Duo — Native <dialog> video lightbox controller.
 */
if (!customElements.get('editorial-video-card')) {
  class EditorialVideoCard extends HTMLElement {
    connectedCallback() {
      this.controller?.abort();
      this.controller = new AbortController();
      const { signal } = this.controller;

      this.trigger = this.querySelector('[data-media-duo-trigger]');
      this.dialog = this.querySelector('[data-media-duo-dialog]');
      this.body = this.querySelector('[data-media-duo-dialog-body]');
      this.template = this.querySelector('[data-media-duo-template]');
      this.closeBtn = this.querySelector('[data-media-duo-close]');

      if (!this.trigger || !this.dialog || !this.body || !this.template) return;

      this.trigger.addEventListener('click', () => this.openDialog(), { signal });

      if (this.closeBtn) {
        this.closeBtn.addEventListener('click', () => this.closeDialog(), { signal });
      }

      this.dialog.addEventListener(
        'click',
        (event) => {
          if (event.target === this.dialog) {
            this.closeDialog();
          }
        },
        { signal }
      );

      this.dialog.addEventListener(
        'close',
        () => {
          this.cleanupVideo();
          this.trigger?.focus({ preventScroll: true });
        },
        { signal }
      );
    }

    disconnectedCallback() {
      this.cleanupVideo();
      this.controller?.abort();
    }

    openDialog() {
      if (this.dialog.open) return;
      this.body.replaceChildren(this.template.content.cloneNode(true));
      this.dialog.showModal();
      const video = this.body.querySelector('video');
      if (video) {
        video.play().catch(() => {});
      }
      this.closeBtn?.focus({ preventScroll: true });
    }

    closeDialog() {
      if (this.dialog.open) {
        this.dialog.close();
      }
    }

    cleanupVideo() {
      if (!this.body) return;
      const video = this.body.querySelector('video');
      if (video) video.pause();
      this.body.replaceChildren();
    }
  }

  customElements.define('editorial-video-card', EditorialVideoCard);
}
