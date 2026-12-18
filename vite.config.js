import { defineConfig } from 'vite'
import { writeFileSync } from 'node:fs'

export default defineConfig({
  base: './',
  plugins: [{
    name: 'local-file-viewer',
    apply: 'build',
    writeBundle(options, bundle) {
      // Chrome blocks module fetches from file://. Also emit a classic script.
      const main = Object.values(bundle).find(item => item.facadeModuleId?.endsWith('/src/main.js'))
      if (!main || main.imports.length) throw Error('Expected self-contained viewer chunk')
      const source = main.code.replaceAll('import.meta.url', 'scriptUrl')
      writeFileSync(options.dir+'/viewer.js', '((scriptUrl)=>{"use strict";\n'+source+'\n})(document.currentScript.src)')
    }
  }]
})
