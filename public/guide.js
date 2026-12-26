// Standalone documentation only. Never request ads in the simulator, embeds,
// forks, local development, Docker or the packaged Mac game.
if (
  location.origin === 'https://strata.riverye.com' &&
  location.pathname === '/guide.html' &&
  window === window.top
) {
  const placement = document.querySelector('#display')
  const unit = placement.querySelector('ins')
  const consent = document.querySelector('#consent')
  window.googlefc = window.googlefc || {}
  window.googlefc.callbackQueue = window.googlefc.callbackQueue || []
  window.googlefc.callbackQueue.push({
    CONSENT_API_READY() {
      if (typeof window.googlefc.showRevocationMessage !== 'function') return
      consent.onclick = () => window.googlefc.showRevocationMessage()
      consent.hidden = false
    },
  })

  const script = document.createElement('script')
  script.async = true
  script.crossOrigin = 'anonymous'
  script.src =
    'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + unit.dataset.adClient
  script.onerror = () => {
    placement.hidden = true
  }
  placement.hidden = false
  document.head.append(script)
  window.adsbygoogle = window.adsbygoogle || []
  window.adsbygoogle.push({})
}
