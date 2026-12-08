import { controls } from './twombly-controls.js'

const fonts = {
  'Fenul Compressed': '"Fenul Compressed", "TWK Lausanne", system-ui, sans-serif',
  'Roboto Flex': '"Roboto Flex", system-ui, sans-serif',
  'TWK Lausanne': '"TWK Lausanne", system-ui, sans-serif',
  'GT America': null,
  'System Sans': 'system-ui, sans-serif',
  Serif: 'Georgia, serif',
  Monospace: 'ui-monospace, monospace',
}

function typography(size, weight, leading, tracking, color, family = 'TWK Lausanne') {
  return {
    _collapsed: true,
    fontFamily: { type: 'select', options: Object.keys(fonts), default: family },
    ...(size == null ? {} : { fontSize: [size, 9, Math.max(size * 2, 36), 1] }),
    fontWeight: [weight, 300, 800, 50],
    lineHeight: [leading, 0.9, 2.3, 0.01],
    letterSpacing: [tracking, -0.1, 0.2, 0.005],
    ...(color ? { color } : {}),
  }
}

function portfolioTypography() {
  return {
    ...typography(16, 320, 13 / 16, 0, '#ffffff'),
    fontFamily: { type: 'select', options: Object.keys(fonts), default: 'Roboto Flex' },
    fontWeight: [320, 100, 900, 10],
    lineHeight: [13 / 16, 0.65, 2.3, 0.0025],
  }
}

const titlePanel = controls('Case study title', {
  titleSize: [48, 9, 96, 1],
})

const panel = controls('Case study typography', {
  projectLabel: typography(18, 350, 1.35, 0),
  title: typography(null, 400, 1.05, 0, '#f3f4f6', 'Fenul Compressed'),
  sectionLabel: typography(18, 350, 1.58, 0),
  sectionHeading: typography(48, 400, 1.05, 0, '#f3f4f6', 'Fenul Compressed'),
  body: typography(18, 350, 1.62, 0, '#d6d9df'),
  secondaryText: typography(18, 350, 1.62, 0, '#afb4bc'),
  navigation: typography(14, 350, 1.2, 0, '#c6cad0'),
  activeNavigation: typography(14, 350, 1.2, 0, '#afb4bc'),
  portfolioNavigation: portfolioTypography(),
  activePortfolioNavigation: portfolioTypography(),
  layout: { textColumnWidth: [600, 340, 900, 1] },
  inlineColors: {
    linkHover: '#ffe0d3',
  },
  surfaces: {
    _collapsed: true,
    page: '#000000',
    cover: '#000000',
    panels: '#23262a',
    navigation: '#25282c',
  },
})

const colorsPanel = controls('Case study colors', {
  subtitle: '#afb4bc',
  sectionLabels: '#ff4d4d',
  inlineAccents: '#afb4bc',
})

function isAccent(text) {
  const original = text.getAttribute('style') || ''
  return /eb6585fe|248,\s*63,\s*1/.test(original)
    || getComputedStyle(text).color === 'rgb(248, 63, 1)'
}

function roleFor(text) {
  if (text.closest('[data-framer-name$="_Link"], .framer-B2riv')) {
    return isAccent(text) ? 'activeNavigation' : 'navigation'
  }
  const style = getComputedStyle(text)
  const size = parseFloat(style.fontSize)
  if (text.tagName === 'H1' && size >= 22) return 'title'
  if (text.closest('[data-framer-name="Title"]') && text.tagName === 'P') return 'projectLabel'
  if (text.tagName === 'H2' && size < 20) return 'sectionLabel'
  if (size >= 19 || /^H[2-6]$/.test(text.tagName)) return 'sectionHeading'
  if (/70275206|148,\s*148,\s*148/.test(text.getAttribute('style') || '')) return 'secondaryText'
  return 'body'
}

const textBlocks = [...document.querySelectorAll('#main :is(h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,button).framer-text')]
  .filter(text => text.textContent.trim())
  .map(text => {
    const role = roleFor(text)
    const accent = isAccent(text)
    for (const span of text.querySelectorAll('span.framer-text')) {
      if (isAccent(span)) span.dataset.caseAccent = ''
    }
    if (role !== 'navigation' && role !== 'activeNavigation'
      && text.closest('[data-framer-name="Main Content"]')
      && !text.closest('[data-framer-name="Four Colums"]')) {
      const wrapper = text.closest('[data-framer-component-type="RichTextContainer"]')
      const row = wrapper?.parentElement
      if (row && row.children.length > 1 && getComputedStyle(row).flexDirection === 'row') {
        row.classList.add('case-reading-width')
        wrapper.classList.add('case-reading-row-text')
      } else {
        wrapper?.classList.add('case-reading-width')
      }
    }
    text.dataset.caseType = role
    return { text, role, accent }
  })

const archivedNavigation = document.querySelector('#main .framer-B2riv')
if (archivedNavigation) {
  const nav = document.createElement('nav')
  nav.className = 'case-portfolio-nav'
  nav.setAttribute('aria-label', 'Portfolio')
  for (const [name, route] of [['Work', 'Work_Link'], ['About', 'About_Link'], ['Craft', 'Feed_Link']]) {
    const originalLink = archivedNavigation.querySelector('a[data-framer-name="' + route + '"]')
    const link = document.createElement('a')
    link.href = originalLink.href
    link.target = originalLink.target
    link.rel = originalLink.rel
    link.textContent = name
    link.dataset.caseType = name === 'Work' ? 'activePortfolioNavigation' : 'portfolioNavigation'
    if (name === 'Work') link.setAttribute('aria-current', 'true')
    nav.append(link)
    textBlocks.push({ text: link, role: link.dataset.caseType })
  }
  archivedNavigation.remove()
  document.body.append(nav)
}

for (const video of document.querySelectorAll('#main [data-framer-name="Main Content"] video')) {
  const player = video.parentElement
  let wrapper = player
  // A video can be wrapped in a Framer mask or a component container. Keep
  // the full player together and leave surrounding copy and cover art alone.
  while (wrapper.parentElement.children.length === 1
    && !wrapper.parentElement.matches('[data-framer-name="Main Content"]')) {
    wrapper = wrapper.parentElement
  }
  const frame = wrapper.getBoundingClientRect()
  const playerRatio = getComputedStyle(player).aspectRatio
  const aspect = playerRatio === 'auto'
    ? (frame.width && frame.height ? frame.width / frame.height : 16 / 9)
    : playerRatio
  wrapper.classList.add('case-reading-width', 'case-inline-video')
  wrapper.style.setProperty('--case-video-aspect', aspect)
}

const editorialImages = []
for (const img of document.querySelectorAll('#main [data-framer-name="Main Content"] img')) {
  // Linked portraits belong to the testimonial beside them.
  if (img.closest('a')) continue
  let wrapper = img.parentElement
  let radius = '0px'
  while (true) {
    const currentRadius = getComputedStyle(wrapper).borderTopLeftRadius
    if (parseFloat(currentRadius) > 0) radius = currentRadius
    const parent = wrapper.parentElement
    if (parent.children.length !== 1 || parent.matches('[data-framer-name="Main Content"]')) break
    wrapper = parent
  }

  const figure = document.createElement('figure')
  figure.className = 'case-reading-width case-inline-image'
  figure.style.borderRadius = radius
  wrapper.replaceWith(figure)
  figure.append(img)
  editorialImages.push(img)
}

function updateTheme() {
  const values = panel.get()
  const colors = colorsPanel.get()
  const { titleSize } = titlePanel.get()
  const root = document.documentElement.style
  const setRoot = (name, value) => root.setProperty('--case-' + name, value)
  const columnWidth = values.layout.textColumnWidth
  setRoot('column-width', columnWidth + 'px')
  for (const img of editorialImages) {
    img.sizes = '(max-width: ' + (columnWidth + 64) + 'px) calc(100vw - 64px), ' + columnWidth + 'px'
  }
  setRoot('background', values.surfaces.page)
  setRoot('cover', values.surfaces.cover)
  setRoot('panel', values.surfaces.panels)
  setRoot('navigation', values.surfaces.navigation)
  setRoot('accent', colors.inlineAccents)
  setRoot('link-hover', values.inlineColors.linkHover)

  const roleColors = { projectLabel: colors.subtitle, sectionLabel: colors.sectionLabels }
  for (const { text, role, accent } of textBlocks) {
    const type = values[role]
    const archiveFace = type.fontWeight >= 500 ? 'GT America Medium' : 'GT America Regular'
    const family = fonts[type.fontFamily] || '"' + archiveFace + '", system-ui, sans-serif'
    text.style.setProperty('--case-type-family', family)
    const fontSize = role === 'title' ? titleSize : type.fontSize
    text.style.setProperty('--case-type-size', fontSize + 'px')
    text.style.setProperty('--case-type-weight', type.fontWeight)
    text.style.setProperty('--case-type-leading', type.lineHeight)
    text.style.setProperty('--case-type-tracking', type.letterSpacing + 'em')
    text.style.setProperty('--case-type-color', roleColors[role] ?? (accent ? colors.inlineAccents : type.color))
  }
}

updateTheme()
panel.subscribe(updateTheme)
titlePanel.subscribe(updateTheme)
colorsPanel.subscribe(updateTheme)
