import { h, mml, setDomReporter } from '../../engine/src/core/dom.js';
import { createPanZoom } from '../../engine/src/core/panzoom.js';
import { applyTheme, colors } from '../../engine/src/core/theme.js';

function mount() {
  const refused = [];
  setDomReporter(name => refused.push(name));
  const paragraph = h('p', null, '<img src=x onerror=alert(1)>');
  const button = h('button', { onclick: 'alert(1)' });
  const formula = mml({
    tag: 'math', children: [
      { tag: 'mi', children: [{ text: 'x' }] },
      { tag: 'merror', children: [{ text: 'drop' }] }
    ]
  });

  const content = h('div', {
    dir: 'ltr', dataset: { vxContent: '' },
    style: {
      position: 'absolute', insetInlineStart: '0', insetBlockStart: '0',
      width: '720px', height: '440px', transformOrigin: '0 0'
    }
  });
  const stage = h('div', {
    tabindex: 0, dataset: { vxStage: '' },
    style: { position: 'relative', width: '400px', height: '300px', overflow: 'hidden' }
  }, content);
  document.body.append(stage, h('div', { dataset: { vxExamples: '' } }, paragraph, button, formula));
  const controller = createPanZoom(stage, {
    onChange({ x, y, k }) {
      content.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    }
  });

  globalThis.fixture = {
    refused, applyTheme, colors,
    fit() {
      controller.fit({ x: 0, y: 0, width: content.offsetWidth, height: content.offsetHeight }, 20);
    }
  };
}

mount();
