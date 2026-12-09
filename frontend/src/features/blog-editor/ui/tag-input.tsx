'use client';

import { Plus, X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { Button } from '@/shared/ui/button';
import type { FormFieldControlProps } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { addTags, TAG_MAX } from '../model/editor';

/**
 * BLG-08: up to 5 tags of up to 30 characters. Type a tag and press Enter, a comma or "Add tag";
 * several can be pasted at once separated by commas. Tags are lowercased, as the API stores them,
 * and each one can be removed with its own button.
 */
export function TagInput({
  control,
  value,
  onChange,
  onProblem,
}: {
  /** The id and aria wiring from FormField, put on the text box. */
  control: FormFieldControlProps;
  value: string[];
  onChange: (tags: string[]) => void;
  /** Reports why a typed tag was not added (shown as the field's error), or null once it is fine. */
  onProblem: (message: string | null) => void;
}) {
  const [draft, setDraft] = useState('');

  function commit(): void {
    if (draft.trim() === '') return;
    const { tags, error } = addTags(value, draft);
    onProblem(error);
    if (error) return;
    onChange(tags);
    setDraft('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commit();
    }
  }

  return (
    <div className="grid gap-2">
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tags on this post">
          {value.map((tag) => (
            <li
              key={tag}
              className="inline-flex items-center gap-1 rounded-full bg-secondary py-0.5 pr-1 pl-2.5 text-sm text-secondary-foreground"
            >
              #{tag}
              <button
                type="button"
                className="inline-flex size-5 items-center justify-center rounded-full hover:bg-background/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label={`Remove tag ${tag}`}
                onClick={() => {
                  onProblem(null);
                  onChange(value.filter((t) => t !== tag));
                }}
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <Input
          {...control}
          value={draft}
          maxLength={TAG_MAX * 5 + 4}
          placeholder="e.g. egypt, food"
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={commit}
        />
        <Button
          type="button"
          variant="outline"
          onClick={commit}
          disabled={draft.trim() === ''}
        >
          <Plus aria-hidden="true" />
          Add tag
        </Button>
      </div>
    </div>
  );
}
