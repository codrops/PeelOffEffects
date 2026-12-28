// What's under a peeled sheet that can have it back: a button over the item
// that lays it down again (js/filmGrid.js, layBack()), and a hint after its
// row's title that it can be pressed.

// label, what the button does, for screen readers; press, called as it's
// pressed; focused, whether it was peeled off from the keyboard
export function layAgain(item, { label, press, focused }) {
	const button = document.createElement('button');
	button.type = 'button';
	button.className = 'again';
	button.setAttribute('aria-label', `${label}: ${item.closest('.grid__figure').querySelector('.grid__title').textContent}`);
	button.addEventListener('click', () => {
		button.remove();
		press();
	});
	item.append(button);
	if (focused) button.focus({ preventScroll: true });
}

export function showHint(item) {
	let row = item.closest('.grid__entry');
	while (row && !row.classList.contains('grid__row')) row = row.previousElementSibling;
	row?.querySelector('.grid__hint')?.classList.add('is-shown');
}
