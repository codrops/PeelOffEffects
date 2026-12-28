// The page's Sound button: every sheet's sound on or off (switchSound() in
// js/filmCore.js)

import { switchSound } from './filmCore.js';

const button = document.querySelector('.frame__sound');
if (button) {
	button.addEventListener('click', () => {
		const on = button.getAttribute('aria-pressed') !== 'true';
		button.setAttribute('aria-pressed', String(on));
		button.textContent = on ? 'Sound on' : 'Sound off';
		switchSound(on);
	});
}
