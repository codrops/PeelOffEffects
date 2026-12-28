// The old wallpaper: each picture's item is a wall with several papers on it
// (.wall__sheet, the wall itself first, the newest paper last), each paper
// peeled off as a sheet of its own (js/filmGrid.js), the next one its turn
// once it's gone. Its caption says what's on the wall now (data-name,
// data-year on each sheet).
//
// Under the last paper, a drawing in crayon, one across all the walls. Once
// every wall is bare it moves (.is-awake, css/grid.css).

export const papers = (item) => [...item.querySelectorAll('.wall__sheet[data-paper]')].reverse();

// A paper's come off its wall: the sheet under it, its caption with it
export function uncover(sheet) {
	const item = sheet.closest('.grid__item');
	const under = sheet.previousElementSibling;
	const caption = item.closest('.grid__figure').querySelectorAll('.grid__caption span');
	caption[1].textContent = under.dataset.name;
	caption[2].textContent = under.dataset.year;
	under.removeAttribute('aria-hidden');
	if (under.dataset.paper) return;
	item.classList.add('is-bare');
	const walls = [...item.closest('.grid').querySelectorAll('.grid__item--wall')];
	if (walls.every((wall) => wall.classList.contains('is-bare'))) for (const wall of walls) wall.classList.add('is-awake');
}
