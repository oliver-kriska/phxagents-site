// Without JavaScript the page lists all the guides and examples in order.
document.querySelectorAll('[data-tabs]').forEach(group => {
  const list = group.querySelector('[role=tablist]');
  const tabs = Array.from(list.querySelectorAll('[role=tab]'));
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const kind = group.dataset.tabs;
  const linkRuntime = group.dataset.linkRuntime === 'true';

  function select(index, userAction = false) {
    if (tabs[index].getAttribute('aria-selected') === 'true') return;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (!userAction) return;
    const value = tabs[index].dataset.value;
    if (linkRuntime) {
      const url = new URL(location.href);
      url.hash = '';
      if (index === 0) url.searchParams.delete('runtime');
      else url.searchParams.set('runtime', value);
      history.replaceState(history.state, '', url);
    }
    window.plausible?.(kind === 'runtime' ? 'Runtime Selected' : 'Example Selected', {
      props: { [kind]: value },
    });
  }

  tabs.forEach((tab, i) => {
    panels[i].setAttribute('role', 'tabpanel');
    panels[i].setAttribute('aria-labelledby', tab.id);
    panels[i].tabIndex = 0;
    tab.addEventListener('click', () => select(i, true));
    tab.addEventListener('keydown', event => {
      const next = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next, true);
      tabs[next].focus();
    });
  });
  if (linkRuntime) {
    const fromLocation = () => {
      const runtime = location.hash === '#claude-code' ? 'claude-code' : new URLSearchParams(location.search).get('runtime');
      select(Math.max(0, tabs.findIndex(tab => tab.dataset.value === runtime)));
    };
    fromLocation();
    window.addEventListener('hashchange', fromLocation);
  } else select(0);
  list.hidden = false;
  group.setAttribute('data-ready', '');
});
