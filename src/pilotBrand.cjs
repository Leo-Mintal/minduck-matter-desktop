const PILOT_PRODUCT_NAME = 'Minduck Pilot'

const PILOT_BRAND_CSS = `
.scope-bar .scope-brand {
  width: auto !important;
  height: auto !important;
  aspect-ratio: auto !important;
  background: none !important;
  transform: none !important;
  font-size: 0 !important;
  line-height: 1.2 !important;
}
.scope-bar .scope-brand::before {
  content: "Minduck Pilot";
  display: block;
  color: var(--ink-strong);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -.02em;
}
`

const PILOT_BRAND_ACCESSIBILITY_SCRIPT = `(() => {
  const apply = () => document.querySelectorAll('.scope-bar .scope-brand').forEach(element => {
    if (element.getAttribute('role') === 'img') {
      if (element.getAttribute('aria-label') !== 'Minduck Pilot') element.setAttribute('aria-label', 'Minduck Pilot')
    } else if (element.textContent.trim() !== 'Minduck Pilot') {
      element.textContent = 'Minduck Pilot'
    }
  })
  apply()
  if (!window.__minduckPilotBrandObserver && document.documentElement) {
    window.__minduckPilotBrandObserver = new MutationObserver(apply)
    window.__minduckPilotBrandObserver.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] })
  }
})()`

function applyPilotBrand(webContents, productName) {
  if (productName !== PILOT_PRODUCT_NAME || webContents.isDestroyed()) return false
  void webContents.insertCSS(PILOT_BRAND_CSS).catch(error => console.error('Failed to apply Pilot brand:', error))
  void webContents.executeJavaScript(PILOT_BRAND_ACCESSIBILITY_SCRIPT)
    .catch(error => console.error('Failed to label Pilot brand:', error))
  return true
}

module.exports = { PILOT_PRODUCT_NAME, PILOT_BRAND_CSS, PILOT_BRAND_ACCESSIBILITY_SCRIPT, applyPilotBrand }
