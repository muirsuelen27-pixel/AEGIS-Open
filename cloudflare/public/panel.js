const filter = document.querySelector('select');
const list = document.querySelector('ul');
const reviewed = new Set();

async function start() {
  const response = await fetch('api/state.json');
  if (!response.ok) throw Error('state');
  const {servers, alerts} = await response.json();
  document.querySelector('#hosts').textContent = servers.length;
  for (const host of servers) filter.add(new Option(host, host));
  const count = () => {
    document.querySelector('#pending').textContent = alerts.length - reviewed.size;
    document.querySelector('#done').textContent = reviewed.size;
  };
  function render() {
    list.replaceChildren();
    alerts.forEach(([host, level, message], id) => {
      if (filter.value && filter.value !== host) return;
      const row = document.createElement('li');
      const priority = document.createElement('em');
      priority.textContent = level;
      const description = document.createElement('span');
      description.textContent = host + ' · ' + message;
      const button = document.createElement('button');
      function sync() {
        button.textContent = reviewed.has(id) ? 'Revisada ✓' : 'Marcar revisada';
        button.setAttribute('aria-pressed', String(reviewed.has(id)));
      }
      button.onclick = () => {
        if (reviewed.has(id)) reviewed.delete(id);
        else reviewed.add(id);
        sync();
        count();
      };
      sync();
      row.append(priority, description, button);
      list.append(row);
    });
  }
  filter.onchange = render;
  filter.disabled = false;
  count();
  render();
}
start().catch(() => { list.textContent = 'No se pudo cargar la demo. Recargá la página.'; });
