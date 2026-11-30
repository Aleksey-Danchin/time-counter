/** Число тикетов с правильной русской формой: «1 тикет», «2 тикета», «5 тикетов». */
export function formatTicketCount(count: number): string {
	const mod10 = count % 10;
	const mod100 = count % 100;
	if (mod10 === 1 && mod100 !== 11) {
		return `${count} тикет`;
	}
	if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
		return `${count} тикета`;
	}
	return `${count} тикетов`;
}

/** Подпись строки тега: число тикетов и пометка об архиве. */
export function tagSubtitle(ticketCount: number, archived: boolean): string {
	const countText = formatTicketCount(ticketCount);
	return archived ? `${countText} · в архиве` : countText;
}
