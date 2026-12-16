/* The note: what you type lands on the wall display while you write it. */
import { $, calm } from './dom';
import { refreshNote } from './room/room';
import { note } from './room/screens';

export function startNote() {
  const form = $<HTMLFormElement>('.note');
  const text = $<HTMLTextAreaElement>('#note-text');
  const name = $<HTMLInputElement>('#note-name');
  const email = document.querySelector<HTMLInputElement>('#note-email');
  const done = $('.note__done');
  const [message, copyOf, linkedin] = [$('p', done), $('pre', done), $('a', done)];
  const { endpoint } = form.dataset;

  let wait = 0;
  const write = () => {
    note.name = name.value.trim().slice(0, 24);
    note.text = text.value.slice(0, 140);
    $('#note-left').textContent = String(140 - text.value.length);
    clearTimeout(wait);
    wait = window.setTimeout(refreshNote, 60);
  };

  type Field = HTMLInputElement | HTMLTextAreaElement;
  const checks: [Field, (v: string) => boolean, string][] = [
    [text, (v) => v.length > 3, 'Write a few words first.'],
    [name, (v) => v.length > 0, 'Add your name so I know who wrote.'],
  ];
  if (email)
    checks.push([
      email,
      (v) => /^\S+@\S+\.\S+$/.test(v),
      'Add an email address, like name@example.com, so I can reply.',
    ]);
  const flag = (field: Field, problem: string) => {
    $(`#${field.id}-error`).textContent = problem;
    field.setAttribute('aria-invalid', String(!!problem));
  };
  /** Returns the first field that needs attention. */
  const check = () => {
    let bad: Field | null = null;
    for (const [field, ok, problem] of checks) {
      const fine = ok(field.value.trim());
      flag(field, fine ? '' : problem);
      if (!fine) bad ??= field;
    }
    return bad;
  };
  for (const [field, ok] of checks)
    field.addEventListener('input', () => {
      write();
      if (field.getAttribute('aria-invalid') === 'true' && ok(field.value.trim())) flag(field, '');
    });

  const about = () => new FormData(form).get('about') as string;
  const letter = () => {
    const subject = {
      'A job': ' I’m writing about a job.',
      'An app or site': ' I’m writing about an app or site.',
    }[about()];
    return `Hi Nishit, it’s ${name.value.trim()}.${subject ?? ''}\n\n${text.value.trim()}`;
  };
  const report = (words: string, show: { copy?: boolean; link?: boolean } = {}) => {
    done.hidden = false;
    message.textContent = words;
    copyOf.hidden = !show.copy;
    copyOf.textContent = letter();
    linkedin.hidden = !show.link;
    // the dock floats over the end of the card: scroll the answer clear of it
    done.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'instant' : 'smooth' });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(letter());
      return true;
    } catch {
      return false;
    }
  };

  // no form service set up: copy the note and open LinkedIn
  form.querySelector('[data-copy]')?.addEventListener('click', async (e) => {
    const bad = check();
    if (bad) {
      e.preventDefault();
      return bad.focus();
    }
    if (await copy()) report('Copied. Paste it into a LinkedIn message to me.');
    else
      report('Your browser kept the clipboard shut. Copy this and paste it into a LinkedIn message to me.', {
        copy: true,
      });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bad = check();
    if (bad) return bad.focus();
    if (!endpoint) return;
    const button = $<HTMLButtonElement>('button[type=submit]', form);
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Sending';
    try {
      const reply = await fetch(endpoint, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      if (!reply.ok) throw new Error(String(reply.status));
      report('Sent. It’s on my wall, and in my inbox.');
      // the field is free for another note; this one stays up on the display
      text.value = '';
      $('#note-left').textContent = '140';
    } catch {
      const copied = await copy();
      report(
        copied
          ? 'That didn’t send, so I copied your note. Paste it into a LinkedIn message to me.'
          : 'That didn’t send. Copy your note and paste it into a LinkedIn message to me.',
        { copy: !copied, link: true },
      );
    } finally {
      button.removeAttribute('aria-busy');
      button.textContent = 'Send the note';
    }
  });
}
