# UI contract: Edit a posted recurring transaction

The personal transaction list and the household transaction list use the same edit dialog.

## When Edit is shown

- Income and expense: Edit is shown, same as today.
- Transfer with `fromRecurring: true`: Edit is shown.
- Transfer with `fromRecurring: false`: Edit stays hidden.
- Settlement: Edit stays hidden.

## Notice

When `fromRecurring` is true, the dialog shows this sentence before the fields, and before the user can save:

This save changes only this transaction. The recurring rule and other months stay the same.

The sentence is in the dialog labeled “Edit transaction”. It is plain text associated with that dialog, not only a tooltip.

## Income and expense fields

Same fields as today’s edit dialog: title, description, amount, account, category, date, and the household tag checkbox when the posting is or was tagged to a household. No new split control. Save still sends the existing PATCH body. Delete stays the existing delete action.

## Recurring transfer fields

Title, description, amount, source account, destination account, and date. No category field. No household checkbox. Save sends `transferToAccountId` and does not send a category. Delete stays the existing delete action, which voids the transfer.

## After save

The dialog closes. The list that opened it shows the saved title and amount. Personal and household dashboards refresh the totals they already refresh after an edit.
