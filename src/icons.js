const paths = {
  cube:'<path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10m-4.5-17L16 10"/>',
  orbit:'<path d="M8 6.4c-4 .7-6.5 2.8-6.5 5.2 0 3 4.7 5.4 10.5 5.4s10.5-2.4 10.5-5.4c0-2.4-2.5-4.5-6.5-5.2M8 13l4 4-4 4"/><circle cx="12" cy="8" r="3"/>',
  focus:'<circle cx="12" cy="12" r="7.5"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1"/>',
  move:'<path d="M2 12h20m-20 0 3-3m-3 3 3 3m17-3-3-3m3 3-3 3M12 2v20m0-20 3 3m-3-3L9 5m3 17 3-3m-3 3-3-3"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M4 16q-1-1-1-2V6a3 3 0 0 1 3-3h8q2 0 2 1"/>',
  home:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/><circle cx="12" cy="12" r="3"/>',
  
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9a2.8 2.8 0 0 1 5.5.5c0 2.5-2.8 2.4-2.8 4M12 17h.01"/>',
  undo:'<path d="M9 5 4 10l5 5M4.5 10H14c4.2 0 6 2.4 6 5.5V19"/>',
  redo:'<path d="m15 5 5 5-5 5m4.5-5H10c-4.2 0-6 2.4-6 5.5V19"/>',
  eye:'<path d="M1.8 12s3.7-7 10.2-7 10.2 7 10.2 7-3.7 7-10.2 7S1.8 12 1.8 12Z"/><circle cx="12" cy="12" r="3"/>',
  hidden:'<path d="m3 3 18 18M9.4 5.4 12 5c6.5 0 10.2 7 10.2 7s-.9 1.8-2.8 3.6M6 7c-2.8 2.2-4.2 5-4.2 5s3.7 7 10.2 7c2.4 0 4.3-.9 5.8-1.6M10 10a3 3 0 0 0 4 4"/>',
  expand:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  shrink:'<path d="M9 4v5H4m16 0h-5V4M9 20v-5H4m16 0h-5v5"/>',
  left:'<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  right:'<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  male:'<circle cx="9.5" cy="14.5" r="6.5"/><path d="m14.2 9.8 6.3-6.3M14 3.5h6.5v6.4"/>',
  female:'<circle cx="12" cy="8.5" r="6.5"/><path d="M12 15v7m-3.3-3.3h6.6"/>',
  body:'<circle cx="12" cy="4.3" r="2.3"/><path d="m4 8 8 1.3L20 8M9 9l.5 5.5L8 22m7-13-.5 5.5L16 22"/>',
  minus:'<path d="M5 12h14"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  reset:'<path d="M3.5 4v5h5M4 9a8.6 8.6 0 1 1 .5 7"/>',
  turn:'<path d="M4.6 8a8.3 8.3 0 0 1 15-1l1 2M19.4 16a8.3 8.3 0 0 1-15 1l-1-2m.1 5v-5h5M20.5 4v5h-5"/>',
  trash:'<path d="M3.5 6h17M9 6V3h6v3m3.7 0-.9 13c-.1 1.5-1 2-2.2 2H8.4c-1.2 0-2.1-.5-2.2-2L5.3 6m5 4v7m3.4-7v7"/>',
  flip:'<path d="M12 3v2m0 3v2m0 3v2m0 3v3M8 5 2 18h6ZM16 5l6 13h-6Z"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  adjust:'<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  close:'<path d="M5 5l14 14M19 5 5 19"/>',
  check:'<path d="m5 12 4.5 4.5L19 7"/>'
};
export function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
}
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
