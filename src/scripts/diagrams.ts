import mermaid from 'mermaid';

function configure() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(`--${name}`).trim();
  const ink = token('ink'), gold = token('accent'), panel = token('panel'), card = token('card');
  mermaid.initialize({
    startOnLoad: false, theme: 'base', securityLevel: 'strict',
    fontFamily: token('sans'),
    themeVariables: {
      darkMode: dark, background: card, primaryColor: panel, secondaryColor: dark ? '#303039' : '#f1e5ca',
      tertiaryColor: token('paper'), primaryTextColor: ink, secondaryTextColor: ink, tertiaryTextColor: ink,
      textColor: ink, nodeTextColor: ink, primaryBorderColor: gold, secondaryBorderColor: gold,
      lineColor: token('link'), edgeLabelBackground: card, clusterBkg: token('paper'), clusterBorder: gold,
      actorBkg: panel, actorBorder: gold, actorTextColor: ink, actorLineColor: token('faint'),
      signalColor: token('link'), signalTextColor: ink, labelTextColor: ink, loopTextColor: ink,
      noteBkgColor: panel, noteBorderColor: gold, noteTextColor: ink, fontSize: '16px',
    },
  });
}

export function setup(blocks: NodeListOf<HTMLElement>, open: (node: Element) => void, en: boolean) {
  configure();
  let revision = 0;
  const renderers = Array.from(blocks, (code, i) => {
    const pre = code.parentElement!;
    const figure = document.createElement('figure');
    figure.className = 'diagram';
    const frame = document.createElement('div');
    frame.className = 'diagram-scroll';
    const source = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = en ? 'View source' : '查看源码';
    pre.replaceWith(figure);
    const expand = document.createElement('button');
    expand.className = 'expand';
    expand.hidden = true;
    expand.onclick = () => button.click();
    figure.append(frame, expand, source);
    source.append(summary, pre);
    const button = document.createElement('button');
    button.setAttribute('aria-label', en ? 'Enlarge diagram' : '放大图表');
    frame.append(button);
    // Keep the current node per source, even while it lives in the viewer.
    let current: SVGSVGElement | null = null;
    button.onclick = () => { if (current) open(current); };
    const cue = () => {
      const wide = frame.scrollWidth > frame.clientWidth;
      expand.textContent = en ? (wide ? 'Scroll sideways · Expand ↗' : 'Expand ↗')
        : (wide ? '左右滚动 · 放大查看 ↗' : '放大查看 ↗');
    };
    new ResizeObserver(cue).observe(frame);
    return async () => {
      const version = revision;
      try {
        const { svg } = await mermaid.render(`diagram-${i}-${version}`, code.textContent);
        if (version !== revision) return;
        const template = document.createElement('template');
        template.innerHTML = svg;
        const graphic = template.content.querySelector('svg')!;
        if (current) current.replaceWith(graphic);
        else button.append(graphic);
        current = graphic;
        const width = graphic.viewBox.baseVal.width;
        graphic.style.setProperty('--native-width', `${width}px`);
        graphic.style.maxWidth = 'none';
        graphic.style.setProperty('--ratio', String(width / graphic.viewBox.baseVal.height));
        expand.hidden = false;
        cue();
      } catch (error) {
        console.warn('Diagram unavailable:', error);
        source.open = true;
      }
    };
  });
  async function render() {
    const current = ++revision;
    for (const draw of renderers) {
      if (current !== revision) return;
      await draw();
    }
  }
  document.addEventListener('themechange', () => { configure(); render(); });
  render();
}
