// A clear plastic thing under a polarising film (js/filmGrid.js): without
// it, its caption has less to say (data-bare, on its second line), and it's
// a button: pressed, the film goes back on.

import { layAgain, showHint } from './again.js';

export function createPlastic(item) {
	const line = item.closest('.grid__figure').querySelector('[data-bare]');
	const through = line.textContent;
	return {
		// the film's off it
		off() {
			line.textContent = line.dataset.bare;
			showHint(item);
		},
		// and out of the window: layBack() puts it back on
		bare(layBack, focused) {
			layAgain(item, {
				label: 'Put the film back',
				focused,
				press() {
					line.textContent = through;
					layBack();
				},
			});
		},
	};
}
