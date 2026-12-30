const fs = require('fs').promises
const { compileTemplate } = require('vue/compiler-sfc')
const { optimize: optimizeSvg } = require('svgo')
const _debug = require('debug')

const debug = _debug('vite-svg-loader')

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

      // To prevent compileTemplate from removing the style tag
      svg = svg.replace(/<style/g, '<component is="style"').replace(/<\/style/g, '</component')

      const { code } = compileTemplate({
        id: JSON.stringify(id),
        source: `<svg-loader v-pre>${svg}</svg-loader>`, // v-pre makes Vue ignore template syntax in the SVG
        filename: path,
        transformAssetUrls: false,
        compilerOptions: {
          nodeTransforms: [(node, context) => {
            if (node.type === 0) node.children = node.children[0].children // Remove the <svg-loader> wrapper
            if (/["\\]/.test(node.tag)) context.removeNode() // Remove tags with " or \ in their name, they break the generated code
            if (node.loc.source.startsWith('<component is="style"')) node.tagType = 1 // Keep <style> working
          }]
        }
      })

      return `${code}\nexport default { render: render }`
    }
  }
}

module.exports.default = module.exports
