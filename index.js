const fs = require('fs').promises
const { compileTemplate } = require('vue/compiler-sfc')
const { optimize: optimizeSvg } = require('svgo')
const _debug = require('debug')

const debug = _debug('vite-svg-loader')

// Node types in the AST of @vue/compiler-core
const ROOT = 0
const ELEMENT = 1
const TEXT = 2
const COMMENT = 3
const COMPONENT = 1
const ATTRIBUTE = 6

const xmlName = /^[\p{L}_][\p{L}\p{N}_:.-]*$/u

// Attribute names that Vue doesn't render as an attribute
const vueProp = /^(key|ref|innerHTML|textContent|on[^a-z].*)$/

// Turns the parsed SVG into plain elements, attributes and text
function plainSvg (node) {
  if (node.type !== ROOT) {
    return
  }

  // Remove the wrapper, and anything that ended up outside of it
  node.children = node.children[0].children

  cleanChildren(node, false)
}

function cleanChildren (parent, keepWhitespace) {
  parent.children = parent.children.filter(node => {
    if (node.type === TEXT) {
      return keepWhitespace || /[^\t\r\n\f ]/.test(node.content)
    }

    if (node.type !== ELEMENT || !xmlName.test(node.tag)) {
      return node.type === COMMENT
    }

    node.props = node.props.filter(({ type, name }) => type === ATTRIBUTE && xmlName.test(name) && !vueProp.test(name))

    cleanChildren(node, keepWhitespace || ['text', 'style', 'foreignObject'].includes(node.tag))

    // To prevent compileTemplate from removing the style tag
    if (node.tag === 'style') {
      node.tag = 'component'
      node.tagType = COMPONENT
      node.props.unshift({ type: ATTRIBUTE, name: 'is', value: { type: TEXT, content: 'style', loc: node.loc }, loc: node.loc })
    }

    return true
  })
}

module.exports = function svgLoader (options = {}) {
  const { svgoConfig, svgo, defaultImport } = options

  const svgRegex = /\.svg(\?(raw|component|skipsvgo))?$/

  return {
    name: 'svg-loader',
    enforce: 'pre',

    async load (id) {
      if (!id.match(svgRegex)) {
        return
      }

      const [path, query] = id.split('?', 2)

      const importType = query || defaultImport

      if (importType === 'url') {
        return // Use default svg loader
      }

      let svg

      try {
        svg = await fs.readFile(path, 'utf-8')
      } catch (ex) {
        debug('\n', `${id} couldn't be loaded by vite-svg-loader, fallback to default loader`)

        return
      }

      if (importType === 'raw') {
        return `export default ${JSON.stringify(svg)}`
      }

      if (svgo !== false && query !== 'skipsvgo') {
        svg = optimizeSvg(svg, {
          ...svgoConfig,
          path
        }).data
      }

      const { code } = compileTemplate({
        id: JSON.stringify(id),
        // The wrapper makes Vue keep whitespace (pre) and ignore template syntax (v-pre)
        source: `<pre v-pre>${svg}</pre>`,
        filename: path,
        transformAssetUrls: false,
        compilerOptions: {
          nodeTransforms: [plainSvg]
        }
      })

      return `${code}\nexport default { render: render }`
    }
  }
}

module.exports.default = module.exports
