const fs = require('fs').promises
const { compileTemplate } = require('vue/compiler-sfc')
const { optimize: optimizeSvg } = require('svgo')
const _debug = require('debug')

const debug = _debug('vite-svg-loader')

// Node types in the AST of @vue/compiler-core
const ROOT = 0
const ELEMENT = 1
const TEXT = 2
const COMPONENT = 1
const ATTRIBUTE = 6

const xmlName = /^[\p{L}_][\p{L}\p{N}_:.-]*$/u

// Attribute names that Vue doesn't render as an attribute
const vueProp = /^(key|ref|innerHTML|textContent|on[^a-z].*)$/

// Vue only removes a lowercase <script>, so also catch <SCRIPT> and <svg:script>
const scriptTag = /(^|:)script$/i

// Keeps only plain elements, attributes and text
function plain (nodes, keepWhitespace) {
  return nodes.filter(node => {
    if (node.type === TEXT) {
      return keepWhitespace || node.content.trim()
    }

    if (node.type !== ELEMENT || !xmlName.test(node.tag) || scriptTag.test(node.tag)) {
      return false
    }

    node.props = node.props.filter(({ type, name }) => type === ATTRIBUTE && xmlName.test(name) && !vueProp.test(name))
    node.children = plain(node.children, keepWhitespace || ['text', 'style', 'foreignObject'].includes(node.tag))

    // Vue removes <style>, but keeps <component is="style"> (put first, so an is="..." in the file doesn't win)
    if (node.tag === 'style') {
      Object.assign(node, { tag: 'component', tagType: COMPONENT })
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
          // Remove the wrapper, and anything that ended up outside of it
          nodeTransforms: [node => { if (node.type === ROOT) node.children = plain(node.children[0].children) }]
        }
      })

      return `${code}\nexport default { render: render }`
    }
  }
}

module.exports.default = module.exports
