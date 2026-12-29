// Coordinates in sheet.png. The two optional cutouts are relative to the crop.
window.flashCatalog = [
  { name: 'Японский дракон', x: 0,   y: 0,    w: 335, h: 437 },
  { name: 'Бабочка',         x: 335, y: 0,    w: 407, h: 350 },
  { name: 'Роза',            x: 742, y: 0,    w: 344, h: 363 },
  { name: 'Неотрайбл',       x: 0,   y: 437,  w: 403, h: 250 },
  { name: 'Змея',            x: 404, y: 350,  w: 286, h: 365, exclude: [124, 355, 28, 10] },
  { name: 'Солнце',          x: 694, y: 363,  w: 392, h: 337 },
  { name: 'Ласточка',        x: 0,   y: 687,  w: 386, h: 378 },
  { name: 'Кинжал',          x: 393, y: 705,  w: 296, h: 378, exclude: [165, 0, 28, 10] },
  { name: 'Карп кои',        x: 695, y: 700,  w: 391, h: 365 },
  { name: 'Оливковая ветвь', x: 0,   y: 1065, w: 328, h: 383 },
  { name: 'Тигр',            x: 328, y: 1083, w: 426, h: 365 },
  { name: 'Скорпион',        x: 754, y: 1065, w: 332, h: 383 }
].map(design => ({ ...design, src: 'assets/flash/sheet.png' }));
