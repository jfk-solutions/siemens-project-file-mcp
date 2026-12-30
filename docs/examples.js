const fields = ['question', 'answer', 'tools', 'result'].map(id => document.getElementById(id))
const examples = [
  fields.map(field => field.textContent),
  ['Welche Eingänge hat FB41?', 'Der Regler CONT_C hat unter anderem die booleschen Eingänge COM_RST und MAN_ON. Die Schnittstelle im Baustein zeigt auch die Startwerte.', 'search_objects  →  read_object',
    'FB41       CONT_C\n  IN\n    COM_RST   BOOL := False\n    MAN_ON    BOOL := True'],
  ['Wann wird die Freigabe aktiv?', 'Bei der nächsten beobachteten steigenden Flanke meldet der Server den alten und den neuen Wert. Kurze Impulse zwischen zwei Abfragen können unbemerkt bleiben.', 'wait_for_trigger  /  rising',
    'Signal      Motor.Ready\nIntervall   250 ms\n\nprevious    false\ncurrent     true']
]
const buttons = document.querySelectorAll('button')
buttons.forEach((button, index) => button.addEventListener('click', () => {
  buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)))
  fields.forEach((field, i) => { field.textContent = examples[index][i] })
}))
