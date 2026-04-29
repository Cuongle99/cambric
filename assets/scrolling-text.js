class ScrollingText extends HTMLElement {
  constructor() {
    super();
    this.wrapper = this.querySelector('.scrolling-text__wrapper');
  }

  connectedCallback() {
    if (!this.wrapper) return;
    
    // We wait slightly to ensure fonts have loaded before measuring width
    requestAnimationFrame(() => {
      this.init();
    });
    
    this.resizeHandler = this.debounce(this.init.bind(this), 250);
    window.addEventListener('resize', this.resizeHandler);
  }

  disconnectedCallback() {
    window.removeEventListener('resize', this.resizeHandler);
  }

  init() {
    // Xóa các bản sao (clones) cũ nếu có sự thay đổi kích thước
    const clones = this.querySelectorAll('.scrolling-text__clone');
    clones.forEach(clone => clone.remove());

    const content = this.querySelector('.scrolling-text__content');
    if (!content) return;

    // Khôi phục chiều rộng ban đầu để đo chính xác
    this.wrapper.style.width = 'auto';

    const componentWidth = this.offsetWidth;
    const contentWidth = content.getBoundingClientRect().width;
    
    if (contentWidth === 0) return; // Tránh lỗi chia cho 0 nếu element bị ẩn

    // Số lượng bản sao cần thiết để lấp đầy màn hình + 1 để cuộn mượt mà
    const copiesNeeded = Math.ceil(componentWidth / contentWidth) + 1;

    for (let i = 0; i < copiesNeeded; i++) {
      const clone = content.cloneNode(true);
      clone.classList.replace('scrolling-text__content', 'scrolling-text__clone');
      clone.setAttribute('aria-hidden', 'true');
      this.wrapper.appendChild(clone);
    }

    // Tốc độ: pixel / giây (speed là số px một giây)
    const speed = parseInt(this.dataset.speed) || 50; 
    
    // Thời gian để cuộn qua hết 1 đoạn content gốc = Khoảng cách / Tốc độ
    const duration = contentWidth / speed;
    
    const totalItems = copiesNeeded + 1;
    this.style.setProperty('--scroll-duration', `${duration * totalItems}s`);
    this.style.setProperty('--scroll-clones-total', totalItems);
    
    // Khởi động Animation
    const direction = this.dataset.direction === 'right' ? 'scroll-right' : 'scroll-left';
    this.wrapper.style.animationName = direction;
  }

  debounce(func, wait) {
    let timeout;
    return (...args) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => func(...args), wait);
    };
  }
}

if (!customElements.get('ap-scrolling-text')) {
  customElements.define('ap-scrolling-text', ScrollingText);
}
