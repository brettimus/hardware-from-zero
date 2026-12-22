import meta from '../data/widgets.json';
import { h } from './lib.js';

const modules = import.meta.glob(['./*.js', '!./index.js', '!./lib.js']);

class HwWidget extends HTMLElement {
  connectedCallback() {
    if (this.started) return;
    this.started = true;
    const id = this.getAttribute('name');
    const info = meta.find((w) => w.id === id);
    const load = modules[`./${id}.js`];
    if (!load) { this.textContent = `Interactive "${id}" is not available.`; return; }
    const body = h('div', { class: 'w-body' });
    this.replaceChildren(h('header', {}, h('h3', {}, info?.title ?? id), h('p', {}, info?.teaches ?? '')), body);
    load().then((m) => m.default(body)).catch((err) => {
      console.error(err);
      body.textContent = 'This interactive did not load. Reload the page.';
    });
  }
}
customElements.define('hw-widget', HwWidget);
