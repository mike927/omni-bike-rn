/* Typeface trial for the Training mockups.
 *
 * The app ships the iOS system font (SF Pro); these mockups compare a few softer
 * Google Fonts against it. Manrope was chosen on 2026-12-19 and is the default.
 * The choice comes from ?font=<key>, else the one picked
 * on the overview page (localStorage, shared by every frame on this origin).
 */
(function () {
  const FONTS = {
    manrope: { name: 'Manrope', css: 'Manrope:wght@400;500;600;700;800' },
    jakarta: { name: 'Plus Jakarta Sans', css: 'Plus+Jakarta+Sans:wght@400;500;600;700;800' },
    outfit: { name: 'Outfit', css: 'Outfit:wght@400;500;600;700;800' },
    sora: { name: 'Sora', css: 'Sora:wght@400;500;600;700;800' },
    hanken: { name: 'Hanken Grotesk', css: 'Hanken+Grotesk:wght@400;500;600;700;800' },
  };
  const DEFAULT = 'manrope';
  const STORE = 'omniMockupFont';

  function apply(doc, key) {
    const font = FONTS[key] || FONTS[DEFAULT];
    let link = doc.getElementById('mockup-font-link');
    if (!link) {
      link = doc.createElement('link');
      link.id = 'mockup-font-link';
      link.rel = 'stylesheet';
      doc.head.append(link);
    }
    link.href = `https://fonts.googleapis.com/css2?family=${font.css}&display=swap`;
    let style = doc.getElementById('mockup-font-style');
    if (!style) {
      style = doc.createElement('style');
      style.id = 'mockup-font-style';
      doc.head.append(style);
    }
    style.textContent = `body, button { font-family: "${font.name}", "Hanken Grotesk", sans-serif; }`;
  }

  function current() {
    const key = new URLSearchParams(location.search).get('font') || localStorage.getItem(STORE);
    return key in FONTS ? key : DEFAULT;
  }

  window.MockupFont = { FONTS, DEFAULT, STORE, apply, current };
  apply(document, current());
})();
