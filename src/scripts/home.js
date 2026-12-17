// Without JavaScript the page lists all the guides and examples in order.
document.querySelectorAll('[data-tabs]').forEach(group => {
  const list = group.querySelector('[role=tablist]');
  const tabs = Array.from(list.querySelectorAll('[role=tab]'));
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const kind = group.dataset.tabs;

  function select(index) {
    if (tabs[index].getAttribute('aria-selected') === 'true') return;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (group.hasAttribute('data-ready')) {
      window.plausible?.(kind === 'runtime' ? 'Runtime Selected' : 'Example Selected', {
        props: { [kind]: tabs[index].dataset.value },
      });
    }
  }

  tabs.forEach((tab, i) => {
    panels[i].setAttribute('role', 'tabpanel');
    panels[i].setAttribute('aria-labelledby', tab.id);
    panels[i].tabIndex = 0;
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', event => {
      const next = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      tabs[next].focus();
    });
  });
  select(0);
  list.hidden = false;
  group.setAttribute('data-ready', '');
});
