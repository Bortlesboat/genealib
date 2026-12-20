// The Markdown readings are also usable without JavaScript.
(() => {
  const guide = document.querySelector('.family-guide');
  if (!guide) return;

  // The archive hosts the original. Read the selected copy in memory.
  const locator = guide.querySelector('img[src$="/cadiz-location.svg"]');
  if (locator) {
    const [choose, help, error] = {
      en: ['Choose the Cádiz PDF', 'Save the linked PDF and select it here to see the handwriting beside the text. It stays on your device.', 'Choose the original DM0617.pdf from the archive.'],
      es: ['Elegir el PDF de Cádiz', 'Descarga el PDF del enlace y elígelo aquí para ver la letra junto al texto. El archivo se queda en tu dispositivo.', 'Elige el PDF original de Cádiz (DM0617.pdf).'],
      ca: ['Tria el PDF de Cadis', 'Descarrega el PDF de l’enllaç i tria’l aquí per veure la lletra al costat del text. El fitxer es queda al teu dispositiu.', 'Tria el fitxer DM0617.pdf original de l’arxiu de Cadis.'],
      ru: ['Выбрать PDF из Кадиса', 'Скачайте PDF по ссылке и выберите его здесь, чтобы увидеть рукопись рядом с текстом. Файл останется на вашем устройстве.', 'Выберите исходный файл DM0617.pdf из архива Кадиса.'],
      el: ['Επιλογή PDF από το Κάδιθ', 'Κατεβάστε το PDF από τον σύνδεσμο και επιλέξτε το εδώ για να δείτε το χειρόγραφο δίπλα στο κείμενο. Το αρχείο μένει στη συσκευή σας.', 'Επιλέξτε το αρχικό αρχείο DM0617.pdf από το αρχείο του Κάδιθ.']
    }[guide.lang];
    const table = locator.closest('table');
    table.classList.add('cadiz');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.hidden = true;
    const prompt = document.createElement('button');
    prompt.type = 'button';
    prompt.className = 'open-manuscript';
    prompt.textContent = choose;
    prompt.onclick = () => input.click();
    const status = document.createElement('p');
    status.setAttribute('role','status');
    status.textContent = help;
    locator.closest('td').append(input, prompt, status);
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      prompt.disabled = true;
      try {
        // DM0617.pdf (June 2017), image object 22. Decode only the known
        // cover JPEG so a different document cannot be mislabeled.
        const jpeg = file.slice(99634, 99634 + 558283, 'image/jpeg');
        const digest = await crypto.subtle.digest('SHA-256', await jpeg.arrayBuffer());
        const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
        if (hash !== '93bfc182ab5fdc821287c23124afc5d8c7b1b3707e895d41b927458a720fc3e3') {
          throw new Error('Different cover');
        }
        const note = await createImageBitmap(jpeg, 28, 537, 330, 322);
        const canvas = document.createElement('canvas');
        canvas.width = note.width;
        canvas.height = note.height;
        canvas.getContext('2d').drawImage(note, 0, 0);
        note.close();
        const image = new Image();
        image.alt = locator.alt;
        image.src = URL.createObjectURL(await new Promise(resolve => canvas.toBlob(resolve)));
        await image.decode();
        locator.replaceWith(image);
        prompt.remove();
        input.remove();
        status.remove();
        const centers = [10.3,15.2,21,26.6,33,39.6,46.2,53.8,62,69.6,75.8,82,88.3];
        reading(table, [image], centers.map(center => [0,center,0]), 9);
      } catch {
        input.value = '';
        prompt.disabled = false;
        status.textContent = error;
      }
    };
  }

  const table = document.querySelector('.family-guide img[src$="/72849897-161.webp"]')?.closest('table');
  if (!table) return;
  const images = [...table.rows[1].cells[0].querySelectorAll('img')];
  // Image index, vertical center (% of crop height) and baseline angle in degrees.
  const positions = [
    [0, 17.7, .45], [0, 27.8, .2], [0, 38.4, 0], [0, 48.6, -.1],
    [0, 58.4, -.45], [0, 68.3, -.4], [0, 78.2, -.5], [0, 88.1, -.5],
    [1, 39, -.5], [1, 59.5, .25]
  ];
  if (images.length === 2) reading(table, images, positions, 4);

  function reading(table, images, positions, initial) {
    const copy = table.rows[1].cells[1].querySelector('p');
    const lines = [...copy.childNodes].filter(node => node.nodeType === Node.TEXT_NODE);
    if (lines.length !== positions.length) return;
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
        // Center the oval on phones. For the register, bring the names into view.
        const focus = images.length === 1 ? .5 : i === 4 ? .58 : i === 3 || i === 7 ? 1 : 0;
        zoom.scrollLeft = focus * (zoom.scrollWidth - zoom.clientWidth);
      };
      copy.append(button);
      return button;
    });
    buttons[initial].click();
  }
})();
