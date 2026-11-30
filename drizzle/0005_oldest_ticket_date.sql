UPDATE `tickets`
SET `accounting_date` = (
	SELECT MIN(`accounting_date`) FROM `ticket_intervals` WHERE `ticket_id` = `tickets`.`id`
)
WHERE EXISTS (
	SELECT 1 FROM `ticket_intervals` WHERE `ticket_id` = `tickets`.`id`
);
