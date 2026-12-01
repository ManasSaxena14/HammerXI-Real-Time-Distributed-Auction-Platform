import { useState } from 'react';
import type { z } from 'zod';
import { ApiError } from '../../lib/api';

// Validates with the same schema the server uses, then merges any server-side field errors
export function useFieldErrors() {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  function validate<T extends z.ZodType>(schema: T, input: unknown): z.output<T> | null {
    const result = schema.safeParse(input);
    if (result.success) {
      setFields({});
      setFormError(null);
      return result.data;
    }
    const next: Record<string, string> = {};
    for (const issue of result.error.issues) next[issue.path.join('.')] ??= issue.message;
    setFields(next);
    return null;
  }

  function fromError(error: unknown) {
    if (error instanceof ApiError) {
      setFields(error.fields);
      setFormError(Object.keys(error.fields).length > 0 ? null : error.message);
    } else {
      setFormError('Something went wrong. Please try again.');
    }
  }

  return { fields, formError, validate, fromError, setFormError };
}
