import { lanternState } from './lanterns.js';
import { load, save } from './persistence.js';
export const AVATARS = [
  { color: 0xE63946, hex: '#E63946', name: 'Red'    },
  { color: 0x457B9D, hex: '#457B9D', name: 'Blue'   },
  { color: 0xE9C46A, hex: '#E9C46A', name: 'Gold'   },
  { color: 0x2A9D8F, hex: '#2A9D8F', name: 'Teal'   },
  { color: 0xF4A261, hex: '#F4A261', name: 'Orange' },
  { color: 0x6A4C93, hex: '#6A4C93', name: 'Purple' },
  { color: 0x43AA8B, hex: '#43AA8B', name: 'Green'  },
  { color: 0xF8961E, hex: '#F8961E', name: 'Amber'  },
];

export function showAvatarPicker(overlay, onConfirm) {
  const exploreHTML = overlay.innerHTML;
  const cardsHTML = AVATARS.map(a => `
    <button type="button" class="av-card" data-color="${a.color}" aria-label="${a.name} avatar"
            title="${a.name}" aria-pressed="false" style="--swatch:${a.hex}"></button>`).join('');

  const remaining = 3 - lanternState().size;
  const intro = ["Your lanterns still light the island trails.","One last lantern waits on the island.","Two lanterns remain. Your journal holds the next clue.","Light three lanterns along the forest trails."][remaining];
  overlay.innerHTML = `
    <div class="menu-card entry-card">
      <div class="island-mark" aria-hidden="true">
        <svg viewBox="0 0 66 54" width="64" height="52" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
          <path d="M8 41 27 10l12 19 6-10 14 22H8Zm8 0 11-18 6 10 4-6M4 46h58M16 51h34M27 1v4M14 6l4 4M40 6l-4 4"/>
          <path d="m46 5 1.9 5 5.1 2-5.1 1.9-1.9 5-1.9-5L39 12l5.1-2Z" fill="currentColor" stroke="none"/>
        </svg>
        <span>New Build</span>
      </div>
      <h1 id="av-title">Warden’s<br><em>Island</em></h1>
      <p id="av-sub">${intro}</p>
      <label class="entry-label" for="av-name-input">Explorer name <span>Optional</span></label>
      <input id="av-name-input" type="text" maxlength="16" aria-label="Your name (optional)"
        placeholder="Enter a name" autocomplete="off" spellcheck="false">
      <div class="entry-label" id="colour-label">Outfit colour <span id="av-colour" aria-live="polite"></span></div>
      <div id="av-grid" role="group" aria-labelledby="colour-label">${cardsHTML}</div>
      <button id="av-enter">Enter world
        <svg width="27" height="18" viewBox="0 0 27 18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 9h24m-8-8 8 8-8 8"/></svg>
      </button>
    </div>`;

  const previous = load('avatar', {});
  let selectedColor;
  const nameInput = overlay.querySelector('#av-name-input');
  nameInput.value = typeof previous.name === 'string' ? previous.name.slice(0,16) : '';
  const cards = overlay.querySelectorAll('.av-card');
  function select(avatar) {
    selectedColor = avatar.color;
    overlay.querySelector('#av-colour').textContent = avatar.name;
    cards.forEach(card => card.setAttribute('aria-pressed',String(Number(card.dataset.color) === selectedColor)));
  }
  cards.forEach((card,i) => card.addEventListener('click', () => select(AVATARS[i])));
  select(AVATARS.find(a => a.color === previous.color) ?? AVATARS[3]);
  function confirm() {
    const name = nameInput.value.trim();
    save('avatar', {color:selectedColor, name});
    overlay.innerHTML = exploreHTML;
    onConfirm(selectedColor,name);
  }
  nameInput.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.isComposing) confirm();
  });
  overlay.querySelector('#av-enter').addEventListener('click', e => {
    e.stopPropagation();
    confirm();
  });
}
