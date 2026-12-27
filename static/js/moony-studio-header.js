(() => {
  const tag = 'moony-studio-header';
  if (!window.customElements || !HTMLElement.prototype.attachShadow || customElements.get(tag)) return;

  // The markup and CSS are rendered from the homepage includes at build time.
  const markup = "<header class=\"home-header\">\n  <div class=\"home-header__inner\">\n    <a class=\"home-header__brand\" href=\"/\" target=\"_self\" lang=\"ko\"\n       aria-label=\"Moony01 홈\" data-label-en=\"Moony01 home\">\n      <img src=\"/static/img/moony-symbol.svg\" alt=\"\" width=\"28\" height=\"28\">\n      <span>Moony01</span>\n    </a>\n    <moony-account data-moony-auth></moony-account>\n  </div>\n</header>\n";
  const styles = ":host {\n  display: block;\n}\n\n.home-header {\n  all: initial;\n  display: block;\n  direction: ltr;\n  background: #fff;\n  border-bottom: 1px solid #e7e4dd;\n  color: #171b22;\n  font: 400 17px/1.7 'Moony Studio Header', -apple-system, BlinkMacSystemFont, sans-serif;\n}\n\n.home-header__inner {\n  display: grid;\n  grid-template-columns: 1fr auto 1fr;\n  align-items: center;\n  box-sizing: border-box;\n  max-width: 1240px;\n  min-height: 68px;\n  margin: 0 auto;\n  padding: 0 clamp(20px, 3vw, 40px);\n}\n\n.home-header__brand {\n  display: inline-flex;\n  grid-column: 2;\n  align-items: center;\n  gap: 9px;\n  min-height: 44px;\n  color: #171b22 !important;\n  font-size: 17px;\n  font-weight: 700;\n  text-decoration: none !important;\n  white-space: nowrap;\n}\n\n.home-header__brand img {\n  display: block;\n  width: 28px;\n  height: 28px;\n  border: 0;\n  border-radius: 6px;\n}\n\n.home-header__brand:focus-visible {\n  outline: 3px solid #087b71;\n  outline-offset: 3px;\n}\n\n@media (max-width: 768px) {\n  .home-header__inner {\n    min-height: 64px;\n    padding-inline: clamp(20px, 4vw, 24px);\n  }\n\n  .home-header__brand { font-size: 16px; }\n  .home-header__brand img { width: 26px; height: 26px; }\n}\n\n@media (max-width: 480px) {\n  .home-header__inner { padding-inline: 20px; }\n}\n\n.home-header__inner > moony-account {\n  grid-column: 3;\n  justify-self: end;\n}\n\n@media (max-width: 390px) {\n  .home-header__inner { grid-template-columns: minmax(0, 1fr) auto; }\n  .home-header__brand { grid-column: 1; }\n  .home-header__inner > moony-account { grid-column: 2; }\n}\n";
  const fontUrl = new URL("/static/css/moony-studio-header-font.css", location.origin).href;
  let fontStylesheet;

  customElements.define(tag, class extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;

      const template = document.createElement('template');
      template.innerHTML = markup;
      const account = template.content.querySelector("moony-account");
      if (this.dataset.moonyAuth) account.dataset.moonyAuth = this.dataset.moonyAuth;
      const brand = template.content.querySelector('.home-header__brand');
      const logo = brand.querySelector('img');
      brand.href = new URL(brand.getAttribute('href'), location.origin).href;
      logo.src = new URL(logo.getAttribute('src'), location.origin).href;

      const pageLang = document.documentElement.lang;
      if (pageLang && !/^ko(?:-|$)/i.test(pageLang)) {
        brand.lang = 'en';
        brand.setAttribute('aria-label', brand.dataset.labelEn);
      }

      if (!fontStylesheet) {
        // Register the header's private font family at document level for shadow content.
        fontStylesheet = document.createElement('link');
        fontStylesheet.rel = 'stylesheet';
        fontStylesheet.href = fontUrl;
        document.head.append(fontStylesheet);
      }

      const style = document.createElement('style');
      style.textContent = styles;

      const hadFocus = this.contains(document.activeElement);
      // With no slot, the light DOM fallback leaves the rendered and accessibility trees.
      this.attachShadow({ mode: 'open' }).append(style, template.content);
      if (hadFocus) brand.focus({ preventScroll: true });
    }
  });
})();
