/** Заголовок строки списка: title → «No name». */
export function displayTicketTitle(title: string | null): string {
	const trimmed = title?.trim();
	return trimmed && trimmed.length > 0 ? trimmed : 'No name';
}
