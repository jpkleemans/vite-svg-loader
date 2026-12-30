<script setup lang="ts">
import { defineAsyncComponent } from 'vue'

import Test from './assets/test.svg'
import TestSkipSvgo from './assets/test.svg?skipsvgo' // skipsvgo because svgo with some params will inline styles
import StyleTagTest from './assets/style.svg?skipsvgo'
import TextTest from './assets/text.svg'
import TextSkipSvgoTest from './assets/text.svg?skipsvgo'
// Not in ./assets, because the dynamic import below would also load it with svgo, which rejects it
import MalformedTest from './malformed.svg?skipsvgo'
import testUrl from './assets/test.svg?url'
import testRaw from './assets/test.svg?raw'

const name = 'circle'
const Async = defineAsyncComponent(() => import(`./assets/${name}.svg`))
</script>

<template>
  <div id="component">
    <Test class="test-svg" data-animal="bird" aria-hidden="true" />
  </div>

  <div id="image">
    <img src="./assets/test.svg?url">
  </div>

  <div id="async">
    <Async />
  </div>

  <div id="skipsvgo">
    <TestSkipSvgo />
  </div>

  <div id="style-tag">
    <StyleTagTest />
  </div>

  <div id="text">
    <TextTest />
  </div>

  <div id="text-skipsvgo">
    <TextSkipSvgoTest />
  </div>

  <div id="malformed">
    <MalformedTest />
  </div>

  <div id="url">
    {{ testUrl }}
  </div>

  <div id="raw">
    {{ testRaw }}
  </div>

  <div id="root">
    <img src="/root.svg" />
  </div>
</template>
