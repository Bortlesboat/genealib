// The Markdown table stays readable on GitHub, in print and without JavaScript.
(() => {
  const table = document.querySelector('.family-guide img[src$="/72849897-161.webp"]')?.closest('table');
  if (!table) return;
  const images = [...table.rows[1].cells[0].querySelectorAll('img')];
  const copy = table.rows[1].cells[1].querySelector('p');
  const lines = [...copy.childNodes].filter(node => node.nodeType === Node.TEXT_NODE);
  // Image index, vertical center (% of crop height) and baseline angle in degrees.
  const positions = [
    [0, 17.7, .45], [0, 27.8, .2], [0, 38.4, 0], [0, 48.6, -.1],
    [0, 58.4, -.45], [0, 68.3, -.4], [0, 78.2, -.5], [0, 88.1, -.5],
    [1, 39, -.5], [1, 59.5, .25]
  ];
  if (images.length !== 2 || lines.length !== positions.length) return;

  const guide = table.closest('.family-guide');
  const hint = document.createElement('p');
  hint.textContent = {
    es: 'Selecciona un renglón para verlo ampliado en el manuscrito.',
    en: 'Select a line to enlarge it in the manuscript.',
    ca: 'Selecciona una línia per veure-la ampliada al manuscrit.',
    ru: 'Выберите строку, чтобы рассмотреть её в рукописи крупнее.',
    el: 'Επιλέξτε μια γραμμή για να τη δείτε σε μεγέθυνση στο χειρόγραφο.'
  }[guide.lang];
  const plates = images.map(image => {
    const plate = document.createElement('a');
    plate.href = image.src;
    plate.className = 'manuscript';
    image.replaceWith(plate);
    plate.append(image);
    return plate;
  });
  plates[0].parentElement.after(hint);

  const narrow = window.matchMedia('(max-width: 40rem)');
  const zoom = document.createElement('span');
  zoom.className = 'reading-zoom';
  const crop = document.createElement('span');
  const detail = new Image();
  detail.alt = '';
  crop.append(detail);
  zoom.append(crop);
  const strip = table.createTFoot().insertRow().insertCell();
  strip.colSpan = 2;
  // Keep the enlarged line within reach when the two columns are stacked.
  function placeZoom(button) {
    if (narrow.matches) button.after(zoom);
    else strip.append(zoom);
  }
  narrow.addEventListener('change', () => placeZoom(copy.querySelector('[aria-pressed="true"]')));

  table.classList.add('reading');
  copy.lang = 'es';
  copy.replaceChildren();
  const buttons = lines.map((line, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = line.textContent;
    button.dataset.line = i + 1;
    button.onclick = () => {
      buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
      const [page, center, slope] = positions[i];
      plates.forEach((plate, j) => plate.classList.toggle('active', j === page));
      detail.src = images[page].src;
      table.classList.toggle('continuation', page === 1);
      table.style.setProperty('--line', center + '%');
      table.style.setProperty('--slope', slope + 'deg');
      placeZoom(button);
      // On phones, bring the child's name, his mother's name or the page break into view.
      const focus = i === 4 ? .58 : i === 3 || i === 7 ? 1 : 0;
      zoom.scrollLeft = focus * (zoom.scrollWidth - zoom.clientWidth);
    };
    copy.append(button);
    return button;
  });
  buttons[4].click();
})();
