// SEKAR Arena: karakter avatar, digambar sebagai SVG sehingga tidak perlu berkas gambar.

const eyes = (y = 36, gap = 9, r = 2.8) => `<g class="ch-eyes"><g fill="#14273a"><circle cx="${32 - gap}" cy="${y}" r="${r}"/><circle cx="${32 + gap}" cy="${y}" r="${r}"/></g><g fill="#fff"><circle cx="${33 - gap}" cy="${y - 1}" r=".9"/><circle cx="${33 + gap}" cy="${y - 1}" r=".9"/></g></g>`;
const smile = (y = 42, w = 4) => `<path d="M${32 - w} ${y}q${w} ${w + 1} ${w * 2} 0" fill="none" stroke="#14273a" stroke-width="2" stroke-linecap="round"/>`;
const cheeks = (y = 42, gap = 15) => `<g fill="#f08a8a" opacity=".55"><circle cx="${32 - gap}" cy="${y}" r="3"/><circle cx="${32 + gap}" cy="${y}" r="3"/></g>`;
const face = (y = 36, gap = 9) => eyes(y, gap) + smile(y + 6) + cheeks(y + 6, gap + 6);
const nose = (y = 40, fill = '#14273a') => `<path d="M29.5 ${y}h5l-2.5 3z" fill="${fill}"/>`;

const DRAWINGS = {
  kucing: ['Kucing', '#ffe9c7', `<path d="M13 30 14 10l13 9zM51 30 50 10l-13 9z" fill="#f2a03d"/><path d="m17 23 .6-7 5 4zM47 23l-.6-7-5 4z" fill="#ffd9d0"/><ellipse cx="32" cy="36" rx="21" ry="19" fill="#f2a03d"/><path d="M32 17v7M26 18l1 5M38 18l-1 5" stroke="#c97716" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="32" cy="44" rx="9" ry="6.5" fill="#fff3e0"/>${eyes(34)}${nose(39, '#c4514f')}${smile(44, 3)}<path d="M8 40h9M8 45l9-1M56 40h-9M56 45l-9-1" stroke="#c97716" stroke-width="1.4" stroke-linecap="round"/>`],
  kelinci: ['Kelinci', '#e3f0fb', `<g fill="#fff" stroke="#c9d8e6" stroke-width="1.2"><ellipse cx="23" cy="17" rx="6" ry="15" transform="rotate(-8 23 17)"/><ellipse cx="41" cy="17" rx="6" ry="15" transform="rotate(8 41 17)"/><ellipse cx="32" cy="40" rx="19" ry="17"/></g><g fill="#f7c1c8"><ellipse cx="23" cy="18" rx="2.6" ry="10" transform="rotate(-8 23 18)"/><ellipse cx="41" cy="18" rx="2.6" ry="10" transform="rotate(8 41 18)"/></g>${eyes(38)}${nose(42, '#e0808d')}<path d="M29.5 47h5v4.500h-5z" fill="#fff" stroke="#c9d8e6"/>${cheeks(45, 14)}`],
  harimau: ['Harimau', '#fff0d9', `<g fill="#ef8a2b"><circle cx="15" cy="19" r="7"/><circle cx="49" cy="19" r="7"/><circle cx="32" cy="36" r="21"/></g><g fill="#fff"><circle cx="15" cy="19" r="3"/><circle cx="49" cy="19" r="3"/><ellipse cx="32" cy="45" rx="11" ry="8"/></g><path d="M32 15v8M25 17l2 6M39 17l-2 6M11 34h7M12 41l6-1M53 34h-7M52 41l-6-1" stroke="#14273a" stroke-width="2.6" stroke-linecap="round"/>${eyes(35)}${nose(41)}${smile(46, 3)}`],
  gajah: ['Gajah', '#e6eef6', `<g fill="#8fa9c2"><ellipse cx="11" cy="33" rx="10" ry="14"/><ellipse cx="53" cy="33" rx="10" ry="14"/></g><g fill="#c3d2e0"><ellipse cx="12" cy="33" rx="5.5" ry="9"/><ellipse cx="52" cy="33" rx="5.5" ry="9"/></g><circle cx="32" cy="31" r="19" fill="#a4bbd0"/><path d="M27 37h10v14q0 6 7 5v4q-14 3-15-9z" fill="#a4bbd0" stroke="#8fa9c2" stroke-width="1.4"/>${eyes(29, 10)}${cheeks(36, 14)}`],
  'burung-hantu': ['Burung hantu', '#efe7dd', `<path d="M13 12l11 5h16l11-5-2 14v14c0 12-8 18-17 18s-17-6-17-18V26z" fill="#8d6748"/><ellipse cx="32" cy="48" rx="10" ry="9" fill="#d9bd9d"/><g fill="#fff"><circle cx="23" cy="31" r="9.5"/><circle cx="41" cy="31" r="9.5"/></g>${eyes(31, 9, 4.2)}<path d="M28.5 36h7L32 42z" fill="#f2a03d"/><path d="M28 48l2 2 2-2 2 2 2-2" fill="none" stroke="#8d6748" stroke-width="1.6"/>`],
  katak: ['Katak', '#e4f5e1', `<g fill="#5fb05b"><circle cx="18" cy="20" r="9"/><circle cx="46" cy="20" r="9"/><ellipse cx="32" cy="38" rx="24" ry="18"/></g><g fill="#fff"><circle cx="18" cy="19" r="6"/><circle cx="46" cy="19" r="6"/></g>${eyes(19, 14, 3.3)}<path d="M18 39q14 12 28 0" fill="none" stroke="#14273a" stroke-width="2.4" stroke-linecap="round"/>${cheeks(37, 19)}`],
  ayam: ['Ayam', '#fdf0cf', `<path d="M23 17q0-8 5-6 1-7 6-4 5-3 5 4 5 0 2 7z" fill="#d9483b"/><circle cx="32" cy="37" r="21" fill="#fff" stroke="#e2dccb" stroke-width="1.2"/>${eyes(33, 10)}<path d="M25.5 38h13L32 46z" fill="#f2a03d"/><path d="M30 46q-2 8 2 8t2-8z" fill="#d9483b"/>${cheeks(42, 16)}`],
  kopi: ['Cangkir kopi', '#f1e6dc', `<path d="M24 14q-4-4 0-8M33 14q-4-4 0-8M42 14q-4-4 0-8" fill="none" stroke="#b79c84" stroke-width="2.4" stroke-linecap="round"/><path d="M47 27h5a7 7 0 0 1 0 15h-6" fill="none" stroke="#0a4f8a" stroke-width="4"/><path d="M11 20h38v21q0 15-15 15h-8q-15 0-15-15z" fill="#2a6fb0"/><ellipse cx="30" cy="20" rx="19" ry="4.5" fill="#5b3a24"/><g transform="translate(-2 1)">${face(35, 8)}</g>`],
  edamame: ['Edamame', '#e9f4d6', `<path d="M7 45C6 28 20 9 42 8c9-1 15 4 15 11 0 20-18 37-37 37-8 0-13-4-13-11z" fill="#74ad3b"/><g fill="#9ccc5f"><circle cx="45" cy="19" r="8"/><circle cx="18" cy="45" r="8"/></g><circle cx="32" cy="32" r="13" fill="#b4dc7c"/>${eyes(31, 5.5, 2.3)}${smile(35, 3)}<path d="M50 9q3-5 8-5" fill="none" stroke="#4f7f22" stroke-width="3" stroke-linecap="round"/>`],
  koin: ['Koin', '#fff5cf', `<circle cx="32" cy="33" r="25" fill="#e0a92b"/><circle cx="32" cy="32" r="21" fill="#f7cf5a"/><circle cx="32" cy="32" r="21" fill="none" stroke="#c98f16" stroke-width="1.6" stroke-dasharray="2 3"/>${face(30, 8)}<path d="M18 21q4-6 10-7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`],
  padi: ['Padi', '#fbf3d5', `<path d="M32 60V34" stroke="#5f9a3c" stroke-width="4" stroke-linecap="round"/><path d="M32 54q-13 0-15-11 13-1 15 11zM32 54q13 0 15-11-13-1-15 11z" fill="#78b552"/><g fill="#e8b93e"><ellipse cx="32" cy="9" rx="5" ry="7"/><ellipse cx="19" cy="17" rx="5" ry="8" transform="rotate(-38 19 17)"/><ellipse cx="45" cy="17" rx="5" ry="8" transform="rotate(38 45 17)"/></g><circle cx="32" cy="29" r="15" fill="#f4cf63"/>${eyes(28, 6, 2.5)}${smile(33, 3)}${cheeks(33, 10.5)}`],
  sekar: ['Bunga sekar', '#e2eefb', `<g fill="#4f90cc">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="32" cy="14" rx="10.5" ry="13" transform="rotate(${a} 32 33)"/>`).join('')}</g><circle cx="32" cy="33" r="13.5" fill="#ffe08a"/>${eyes(32, 5.5, 2.4)}${smile(36, 3)}${cheeks(36, 9.5)}`],
};

export const AVATARS = Object.entries(DRAWINGS).map(([id, [name]]) => ({ id, name }));
export const randomAvatar = () => AVATARS[Math.floor(Math.random() * AVATARS.length)].id;

/** Markup SVG satu avatar. Id tak dikenal memakai avatar pertama, jadi aman untuk innerHTML. */
export function avatarSvg(id, size = 40) {
  const [, background, body] = Object.hasOwn(DRAWINGS, id) ? DRAWINGS[id] : DRAWINGS.kucing;
  return `<svg class="avatar" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="${background}"/><g transform="translate(5.8 5.8) scale(.82)">${body}</g></svg>`;
}

// Warna baju tiap karakter, dipilih agar kontras dengan kepalanya.
const SHIRTS = { kucing: '#0a4f8a', kelinci: '#8b2635', harimau: '#0b6a5c', gajah: '#f2b61f', 'burung-hantu': '#4f90cc', katak: '#8b2635', ayam: '#0a4f8a', kopi: '#f2b61f', edamame: '#51408f', koin: '#8b2635', padi: '#0b6a5c', sekar: '#f2b61f' };
const LIMBS = { kucing: '#f2a03d', kelinci: '#ffffff', harimau: '#ef8a2b', gajah: '#a4bbd0', 'burung-hantu': '#8d6748', katak: '#5fb05b', ayam: '#ffffff', kopi: '#2a6fb0', edamame: '#74ad3b', koin: '#e0a92b', padi: '#f4cf63', sekar: '#4f90cc' };

/**
 * Karakter utuh dengan badan, tangan, dan kaki. pose: idle, wave, atau cheer.
 * `index` hanya menggeser waktu gerak supaya kerumunan tidak bergerak serempak.
 */
export function characterSvg(id, { pose = 'idle', index = 0 } = {}) {
  const key = Object.hasOwn(DRAWINGS, id) ? id : 'kucing';
  const limb = LIMBS[key];
  const arm = (side) => {
    const x = side === 'l' ? 31 : 69;
    const d = side === 'l' ? -1 : 1;
    return `<g class="ch-arm ch-arm-${side}"><path d="M${x} 77l${d * 15} 19" stroke="#14273a" stroke-opacity=".25" stroke-width="11.5"/><path d="M${x} 77l${d * 15} 19" stroke="${limb}" stroke-width="9.5"/><path d="M${x} 77l${d * 7} 9" stroke="${SHIRTS[key]}" stroke-width="10.5"/></g>`;
  };
  return `<svg class="ch ch-${pose}" style="--i:${index % 9}" viewBox="0 0 100 130" aria-hidden="true"><g class="ch-all"><g fill="${limb}" stroke="#14273a" stroke-opacity=".25"><rect x="36" y="100" width="11" height="22" rx="5"/><rect x="53" y="100" width="11" height="22" rx="5"/></g><g fill="#14273a"><ellipse cx="39.500" cy="122" rx="8.500" ry="5"/><ellipse cx="60.500" cy="122" rx="8.500" ry="5"/></g><path d="M36 66h28q10 14 9 38 0 5-6 5H33q-6 0-6-5-1-24 9-38z" fill="${SHIRTS[key]}"/><g fill="#fff" opacity=".45"><ellipse cx="50" cy="83" rx="3" ry="5"/><ellipse cx="50" cy="97" rx="3" ry="5"/><ellipse cx="43" cy="90" rx="5" ry="3"/><ellipse cx="57" cy="90" rx="5" ry="3"/></g>${arm('l')}${arm('r')}<g class="ch-head"><g transform="translate(18 5) scale(1)">${DRAWINGS[key][2]}</g></g></g></svg>`;
}
