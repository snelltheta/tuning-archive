// Sortable tables: click a header with data-sort to sort by that column.
document.querySelectorAll<HTMLTableElement>('table[data-sortable]').forEach((table) => {
  table.querySelectorAll<HTMLTableCellElement>('th').forEach((th, col) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sort-btn';
    btn.textContent = th.textContent;
    btn.setAttribute('aria-label', `Sort by ${th.textContent}`);
    th.textContent = '';
    th.appendChild(btn);
    let asc = true;
    btn.addEventListener('click', () => {
      const body = table.tBodies[0];
      const rows = [...body.rows];
      const val = (r: HTMLTableRowElement) => r.cells[col].dataset.v ?? r.cells[col].textContent ?? '';
      const num = rows.every((r) => !isNaN(parseFloat(val(r))) || val(r) === '');
      rows.sort((a, b) => (num ? parseFloat(val(a) || '1e9') - parseFloat(val(b) || '1e9') : val(a).localeCompare(val(b))) * (asc ? 1 : -1));
      asc = !asc;
      table.querySelectorAll('th').forEach((h) => h.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', asc ? 'descending' : 'ascending');
      rows.forEach((r) => body.appendChild(r));
    });
  });
});
