# Clock in / out (tablet): "No, go back" at the clock-out question (owner, 9 Dec 2026). Nothing is recorded: the person
# stays clocked in and the form offers the three Team Ledger forms. They clock out afterwards from the tile again.
for r in records.sudo():
    if r.x_step == 'confirm':
        r.write({'x_step': 'ledger', 'x_message': '<div class="alert alert-info" role="alert"><h1 class="mb-2">You are still clocked in</h1><div class="fs-4">Add what is missing with one of the buttons below. When you are finished, open Clock in / out again to clock out.</div></div>'})
